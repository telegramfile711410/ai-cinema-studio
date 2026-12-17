#!/usr/bin/env python3
"""
Automated Daily YouTube Trend & Outlier Research Engine.
Reads niches.json, fetches YouTube outliers in quota-safe batches (<=50 IDs),
generates fresh AI cinema concepts via Gemini, and writes frontend/public/data/daily_trends.json.
"""

import json
import os
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NICHES_PATH = ROOT / "niches.json"
OUT_PATH = ROOT / "frontend" / "public" / "data" / "daily_trends.json"

YOUTUBE_API_KEY = os.environ.get("YOUTUBE_API_KEY", "").strip()
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL_ID = os.environ.get("GEMINI_MODEL_ID", "gemini-3.5-flash-lite").strip()
N8N_WEBHOOK_URL = os.environ.get("N8N_WEBHOOK_URL", "").strip()


def http_get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_post_json(url: str, payload: dict) -> dict:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_outliers_for_niche(niche: dict, published_days: int, max_results: int) -> list:
    published_after = (
        datetime.now(timezone.utc) - timedelta(days=published_days)
    ).strftime("%Y-%m-%dT%H:%M:%SZ")

    query = niche["keywords"][0]
    params = urllib.parse.urlencode(
        {
            "part": "snippet",
            "type": "video",
            "q": query,
            "order": "viewCount",
            "maxResults": str(min(25, max_results)),
            "publishedAfter": published_after,
            "regionCode": niche.get("regionCode", "US"),
            "key": YOUTUBE_API_KEY,
        }
    )
    search_data = http_get_json(f"https://www.googleapis.com/youtube/v3/search?{params}")
    video_ids = [
        item["id"]["videoId"]
        for item in search_data.get("items", [])
        if item.get("id", {}).get("videoId")
    ]
    if not video_ids:
        return []

    # Batch up to 50 video IDs
    v_params = urllib.parse.urlencode(
        {"part": "snippet,statistics", "id": ",".join(video_ids[:50]), "key": YOUTUBE_API_KEY}
    )
    v_data = http_get_json(f"https://www.googleapis.com/youtube/v3/videos?{v_params}")
    videos = v_data.get("items", [])

    # Batch up to 50 unique channel IDs
    channel_ids = list({v["snippet"]["channelId"] for v in videos if v.get("snippet", {}).get("channelId")})
    subs_map = {}
    if channel_ids:
        c_params = urllib.parse.urlencode(
            {"part": "statistics", "id": ",".join(channel_ids[:50]), "key": YOUTUBE_API_KEY}
        )
        c_data = http_get_json(f"https://www.googleapis.com/youtube/v3/channels?{c_params}")
        for ch in c_data.get("items", []):
            subs_map[ch["id"]] = max(1, int(ch.get("statistics", {}).get("subscriberCount", 1000)))

    outliers = []
    for v in videos:
        views = int(v.get("statistics", {}).get("viewCount", 0))
        ch_id = v.get("snippet", {}).get("channelId", "")
        subs = subs_map.get(ch_id, 1000)
        score = round(views / subs, 2)
        outliers.append(
            {
                "videoId": v["id"],
                "sourceTitle": v["snippet"]["title"],
                "channelTitle": v["snippet"]["channelTitle"],
                "views": views,
                "subscribers": subs,
                "outlierScore": score,
                "genre": niche.get("suggestedGenre", "Hollywood Sci-Fi"),
                "suggestedDurationMin": niche.get("defaultDurationMin", 10),
            }
        )
    outliers.sort(key=lambda x: x["outlierScore"], reverse=True)
    return outliers


def enrich_with_gemini(top_outliers: list) -> list:
    if not GEMINI_API_KEY or not top_outliers:
        return top_outliers

    prompt = (
        "For each YouTube outlier below, generate a fresh, original AI Cinema movie concept title "
        "and a 1-sentence viral hook. Return strict JSON array of objects with keys: "
        "videoId, movieConceptTitle, viralHook.\n\n"
        + json.dumps(top_outliers, ensure_ascii=False)
    )
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{urllib.parse.quote(GEMINI_MODEL_ID)}:generateContent?key={urllib.parse.quote(GEMINI_API_KEY)}"
    )
    res = http_post_json(
        url,
        {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json"},
        },
    )
    raw = res["candidates"][0]["content"]["parts"][0]["text"]
    concepts = json.loads(raw)
    concept_map = {c["videoId"]: c for c in concepts if isinstance(c, dict) and "videoId" in c}
    for item in top_outliers:
        c = concept_map.get(item["videoId"], {})
        item["movieConceptTitle"] = c.get("movieConceptTitle", item["sourceTitle"])
        item["viralHook"] = c.get("viralHook", f"High-outlier concept ({item['outlierScore']}x views/subs).")
    return top_outliers


def main():
    if not YOUTUBE_API_KEY:
        raise RuntimeError("YOUTUBE_API_KEY environment variable is required.")

    config = json.loads(NICHES_PATH.read_text(encoding="utf-8"))
    all_outliers = []
    for niche in config.get("niches", []):
        items = fetch_outliers_for_niche(
            niche,
            published_days=config.get("publishedWithinDays", 14),
            max_results=config.get("maxResultsPerNiche", 15),
        )
        if items:
            all_outliers.extend(items[:2])

    all_outliers.sort(key=lambda x: x["outlierScore"], reverse=True)
    top_topics = enrich_with_gemini(all_outliers[:10])

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    output = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "topics": top_topics,
    }
    OUT_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(top_topics)} daily trend topics to {OUT_PATH}")

    if N8N_WEBHOOK_URL:
        try:
            http_post_json(N8N_WEBHOOK_URL, output)
            print("Notified n8n webhook.")
        except Exception as exc:
            print(f"n8n webhook warning: {exc}")


if __name__ == "__main__":
    main()
