FROM node:22-slim

# Install FFmpeg & FFprobe for audio-first scanning, color grading & video assembly
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY . .

# Hugging Face Spaces default port is 7860 (Render/Koyeb override PORT automatically)
ENV PORT=7860
EXPOSE 7860

CMD ["node", "server.js"]
