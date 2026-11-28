/**
 * bridge/server.mjs
 * Authenticated loopback (127.0.0.1) Streamable HTTP MCP Server for PageLens.
 * Implements @modelcontextprotocol/sdk McpServer + StreamableHTTPServerTransport
 * with strict Origin (403) and Bearer token (401) enforcement.
 */
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

const HOST = '127.0.0.1';
const DEFAULT_PORT = Number(process.env.PAGELENS_PORT || 4319);
const MAX_STORE = 50;

export function isAllowedOrigin(origin) {
  if (!origin) return true; // Non-browser local MCP stdio/HTTP clients send no Origin header
  return (
    origin.startsWith('chrome-extension://') ||
    origin.startsWith('http://127.0.0.1') ||
    origin.startsWith('http://localhost')
  );
}

export function createBridgeApp({ token = process.env.PAGELENS_TOKEN || randomUUID() } = {}) {
  const store = [];

  function buildMcpServer() {
    const server = new McpServer({
      name: 'pagelens-bridge',
      version: '0.2.0'
    });

    server.registerResource(
      'Latest PageLens Snapshot',
      'pagelens://snapshot/latest',
      {
        description: 'Latest page design tokens and WCAG AA contrast snapshot extracted by PageLens.',
        mimeType: 'application/json'
      },
      async () => ({
        contents: [
          {
            uri: 'pagelens://snapshot/latest',
            mimeType: 'application/json',
            text: JSON.stringify(store[0] ?? null, null, 2)
          }
        ]
      })
    );

    server.registerTool(
      'send_page_data',
      {
        title: 'Store Extracted Page Snapshot',
        description: 'Receive page design tokens, landmarks, and contrast findings from PageLens extension.',
        inputSchema: z.object({
          data: z.object({
            url: z.string(),
            title: z.string().optional(),
            palette: z.object({
              backgrounds: z.array(z.string()).optional(),
              foregrounds: z.array(z.string()).optional()
            }).optional(),
            fonts: z.array(z.string()).optional(),
            landmarks: z.array(z.string()).optional(),
            headings: z.array(z.any()).optional(),
            contrastIssues: z.array(z.any()).optional()
          }).passthrough()
        })
      },
      async ({ data }) => {
        const entry = { id: randomUUID(), receivedAt: new Date().toISOString(), ...data };
        store.unshift(entry);
        if (store.length > MAX_STORE) store.pop();
        return {
          content: [{ type: 'text', text: JSON.stringify({ ok: true, id: entry.id }) }],
          structuredContent: { ok: true, id: entry.id }
        };
      }
    );

    server.registerTool(
      'pagelens_get_latest_snapshot',
      {
        title: 'Get Latest PageLens Snapshot',
        description: 'Retrieve the most recently stored page extraction.',
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true }
      },
      async () => ({
        content: [{ type: 'text', text: JSON.stringify(store[0] ?? null, null, 2) }]
      })
    );

    server.registerTool(
      'pagelens_list_snapshots',
      {
        title: 'List PageLens Snapshots',
        description: 'List session-scoped page extractions (max 50).',
        inputSchema: z.object({
          limit: z.number().int().min(1).max(50).optional()
        }),
        annotations: { readOnlyHint: true }
      },
      async ({ limit }) => ({
        content: [{ type: 'text', text: JSON.stringify(store.slice(0, limit ?? 10), null, 2) }]
      })
    );

    return server;
  }

  function sendJson(res, status, payload, origin = '') {
    const headers = { 'Content-Type': 'application/json' };
    if (origin && isAllowedOrigin(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
    }
    res.writeHead(status, headers);
    res.end(JSON.stringify(payload));
  }

  const httpServer = http.createServer(async (req, res) => {
    const origin = req.headers.origin ?? '';

    if (req.url === '/health') {
      sendJson(res, 200, { ok: true, stored: store.length }, origin);
      return;
    }

    if (req.url !== '/mcp') {
      sendJson(res, 404, { error: 'Not found' }, origin);
      return;
    }

    if (!isAllowedOrigin(origin)) {
      sendJson(res, 403, { error: { code: 403, message: 'Forbidden: unauthorized Origin' } });
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': origin || 'http://127.0.0.1',
        'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Accept'
      });
      res.end();
      return;
    }

    const auth = req.headers.authorization ?? '';
    if (!auth.startsWith('Bearer ') || auth.slice(7) !== token) {
      sendJson(res, 401, { error: { code: 401, message: 'Unauthorized: invalid Bearer token' } }, origin);
      return;
    }

    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);

    let parsedBody;
    if (req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      try {
        parsedBody = JSON.parse(raw);
      } catch {
        sendJson(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, origin);
        return;
      }
    }

    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    const mcpServer = buildMcpServer();
    res.on('close', () => {
      void transport.close();
      void mcpServer.close();
    });
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, parsedBody);
  });

  return { httpServer, token, store };
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntrypoint) {
  const { httpServer, token } = createBridgeApp();
  if (!process.env.PAGELENS_TOKEN) {
    process.stderr.write(`[pagelens-bridge] Ephemeral Bearer token generated for session (set PAGELENS_TOKEN env to override; token=${token})\n`);
  }
  httpServer.listen(DEFAULT_PORT, HOST, () => {
    process.stderr.write(`[pagelens-bridge] Listening on http://${HOST}:${DEFAULT_PORT}/mcp\n`);
  });
}
