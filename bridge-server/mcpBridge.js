import fs from 'node:fs';
import path from 'node:path';
import { spawn as cpSpawn } from 'node:child_process';

const CONFIG_PATH = path.resolve('mcp-servers.json');

export function loadMcpServersConfig() {
  if (!fs.existsSync(CONFIG_PATH)) return { servers: {} };
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
}

/**
 * Lightweight MCP stdio JSON-RPC 2.0 client.
 * Spawns the configured MCP server, performs `initialize`, and runs `tools/list` or `tools/call`.
 */
export async function callMcpStdio({ serverKey, method, params = {}, timeoutMs = 30000 }) {
  const config = loadMcpServersConfig();
  const srv = config.servers?.[serverKey];
  if (!srv) {
    throw new Error(`MCP server "${serverKey}" is not configured in bridge-server/mcp-servers.json`);
  }

  return new Promise((resolve, reject) => {
    const proc = cpSpawn(srv.command, srv.args || [], {
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: process.platform === 'win32'
    });

    let buffer = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill();
        reject(new Error(`MCP "${serverKey}" timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    const send = (obj) => {
      proc.stdin.write(JSON.stringify(obj) + '\n');
    };

    proc.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf-8');
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const msg = JSON.parse(trimmed);
          if (msg.id === 1) {
            // Initialized -> send initialized notification + target method
            send({ jsonrpc: '2.0', method: 'notifications/initialized' });
            send({ jsonrpc: '2.0', id: 2, method, params });
          } else if (msg.id === 2) {
            settled = true;
            clearTimeout(timer);
            proc.kill();
            if (msg.error) {
              reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            } else {
              resolve(msg.result);
            }
          }
        } catch {
          // ignore non-JSON log lines
        }
      }
    });

    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    proc.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`MCP "${serverKey}" exited early with code ${code}`));
      }
    });

    // Step 1: MCP initialize handshake
    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'ai-cinema-bridge', version: '3.0.0' }
      }
    });
  });
}
