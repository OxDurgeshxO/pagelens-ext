/**
 * tests/bridge.test.mjs
 * Tests for extractor WCAG contrast math + @modelcontextprotocol/sdk Streamable HTTP bridge.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createBridgeApp } from '../bridge/server.mjs';
import { parseCssColor, contrastRatio } from '../src/extractor.js';

const TOKEN = 'pagelens-test-secret';
let server;
let baseUrl;

before(async () => {
  const app = createBridgeApp({ token: TOKEN });
  server = app.httpServer;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function mcpPost(body, headers = {}) {
  return fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${TOKEN}`,
      Origin: 'chrome-extension://abcdefghijklmnop',
      ...headers
    },
    body: JSON.stringify(body)
  });
}

describe('extractor WCAG AA contrast math', () => {
  it('computes high contrast for black on white and flags low contrast gray', () => {
    const black = parseCssColor('rgb(0, 0, 0)');
    const white = parseCssColor('rgb(255, 255, 255)');
    const faint = parseCssColor('rgb(180, 180, 180)');
    assert.equal(contrastRatio(black, white), 21);
    assert.ok(contrastRatio(faint, white) < 4.5);
  });
});

describe('bridge security guards & health', () => {
  it('/health responds 200 ok', async () => {
    const r = await fetch(`${baseUrl}/health`);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).ok, true);
  });

  it('rejects missing/wrong Bearer token with 401', async () => {
    const r = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'chrome-extension://test' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
    });
    assert.equal(r.status, 401);
  });

  it('rejects untrusted external Origin with 403', async () => {
    const r = await mcpPost(
      { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
      { Origin: 'https://evil.example.com' }
    );
    assert.equal(r.status, 403);
  });
});

describe('bridge MCP Streamable HTTP protocol', () => {
  it('lists 3 tools including pagelens_get_latest_snapshot', async () => {
    const r = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
    assert.equal(r.status, 200);
    const json = await r.json();
    const names = json.result.tools.map((t) => t.name);
    assert.ok(names.includes('send_page_data'));
    assert.ok(names.includes('pagelens_get_latest_snapshot'));
    assert.ok(names.includes('pagelens_list_snapshots'));
  });

  it('stores extracted tokens via send_page_data and serves via pagelens://snapshot/latest resource', async () => {
    const sample = {
      url: 'http://127.0.0.1:4173/',
      title: 'Audit Demo',
      palette: { backgrounds: ['rgb(17, 24, 39)'], foregrounds: ['rgb(248, 250, 252)'] },
      fonts: ['Inter'],
      landmarks: ['header', 'main'],
      contrastIssues: [{ tag: 'p', sample: 'Muted hint', ratio: 2.1, required: 4.5 }]
    };

    const callRes = await mcpPost({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'send_page_data', arguments: { data: sample } }
    });
    assert.equal(callRes.status, 200);
    const callJson = await callRes.json();
    assert.equal(callJson.result.structuredContent.ok, true);

    const getRes = await mcpPost({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'pagelens_get_latest_snapshot', arguments: {} }
    });
    const latest = JSON.parse((await getRes.json()).result.content[0].text);
    assert.equal(latest.url, sample.url);
    assert.equal(latest.contrastIssues.length, 1);

    const resRead = await mcpPost({
      jsonrpc: '2.0',
      id: 4,
      method: 'resources/read',
      params: { uri: 'pagelens://snapshot/latest' }
    });
    const readJson = await resRead.json();
    const parsedUri = JSON.parse(readJson.result.contents[0].text);
    assert.equal(parsedUri.title, 'Audit Demo');
  });
});
