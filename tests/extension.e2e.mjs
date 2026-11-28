/**
 * tests/extension.e2e.mjs
 * Live Playwright Chromium MV3 extension E2E test:
 * - Serves fixture HTML page on 127.0.0.1
 * - Starts PageLens Streamable HTTP MCP bridge on 127.0.0.1
 * - Launches Playwright Chromium with --load-extension=./
 * - Verifies MV3 service worker loads, PNG icons verify cleanly, sidepanel loads with 0 console/CSP errors,
 *   extracts tokens/WCAG issues from fixture tab, and sends to bridge!
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createBridgeApp } from '../bridge/server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_DIR = path.resolve(__dirname, '..');
const TOKEN = 'e2e-pagelens-token';

const FIXTURE_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>PageLens Fixture</title>
<style>
  body { background: #ffffff; color: #111827; font-family: system-ui, sans-serif; }
  .bad { color: #bbbbbb; background: #ffffff; font-size: 14px; }
</style>
</head>
<body>
  <header><h1>Design System Fixture</h1></header>
  <main><p class="bad">Low contrast sample text</p></main>
  <footer><span>Footer landmark</span></footer>
</body>
</html>`;

async function run() {
  // Verify PNG icon files exist and match declared manifest sizes
  for (const size of [16, 48, 128]) {
    const buf = await fs.readFile(path.join(EXT_DIR, 'icons', `icon${size}.png`));
    assert.equal(buf.readUInt32BE(16), size, `icon${size}.png width mismatch`);
    assert.equal(buf.readUInt32BE(20), size, `icon${size}.png height mismatch`);
  }

  // Start fixture web server + bridge server on ephemeral loopback ports
  const fixtureServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(FIXTURE_HTML);
  });
  await new Promise((r) => fixtureServer.listen(0, '127.0.0.1', r));
  const fixturePort = fixtureServer.address().port;

  const { httpServer: bridgeServer, store } = createBridgeApp({ token: TOKEN });
  await new Promise((r) => bridgeServer.listen(0, '127.0.0.1', r));
  const bridgePort = bridgeServer.address().port;

  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pagelens-e2e-'));
  let context;

  try {
    const executablePath = 'C:\\Users\\Durgesh\\AppData\\Local\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe';
    context = await chromium.launchPersistentContext(userDataDir, {
      executablePath,
      headless: false,
      args: [
        '--headless=new',
        `--disable-extensions-except=${EXT_DIR}`,
        `--load-extension=${EXT_DIR}`,
        '--no-sandbox'
      ]
    });

    // Open fixture page first so activeTab resolves to fixture URL
    const fixturePage = context.pages()[0] || (await context.newPage());
    await fixturePage.goto(`http://127.0.0.1:${fixturePort}/`, { waitUntil: 'domcontentloaded' });

    // Wait for MV3 service worker registration
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 8000 });
    const extId = new URL(sw.url()).host;
    assert.ok(extId.length > 10, 'Invalid MV3 extension ID');

    // Open sidepanel page directly and monitor console/pageerror events
    const sidepanel = await context.newPage();
    const errors = [];
    sidepanel.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    sidepanel.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
    });

    await sidepanel.goto(`chrome-extension://${extId}/src/sidepanel.html`, { waitUntil: 'domcontentloaded' });
    await sidepanel.fill('#bridge-port', String(bridgePort));
    await sidepanel.fill('#bridge-token', TOKEN);
    await sidepanel.locator('#bridge-port').dispatchEvent('change');

    // Bring fixture tab to front then trigger sidepanel extraction
    await fixturePage.bringToFront();
    await sidepanel.click('#btn-extract');
    await sidepanel.waitForFunction(
      () => document.getElementById('extract-output')?.textContent?.includes('Design System Fixture'),
      null,
      { timeout: 8000 }
    );

    const outputText = await sidepanel.locator('#extract-output').textContent();
    const extracted = JSON.parse(outputText);
    assert.ok(extracted.landmarks.includes('header'));
    assert.ok(extracted.contrastIssues.length >= 1, 'Expected contrast auditor to flag .bad low-contrast text');

    await sidepanel.click('#btn-send');
    await sidepanel.waitForFunction(
      () => document.getElementById('status')?.textContent?.includes('Snapshot sent'),
      null,
      { timeout: 5000 }
    );

    assert.equal(store.length, 1, 'Bridge should have stored 1 extracted snapshot');
    assert.equal(errors.length, 0, `Unexpected extension runtime/CSP errors: ${errors.join('; ')}`);

    console.log(`[e2e] PageLens MV3 OK (extId=${extId}, contrastIssues=${extracted.contrastIssues.length}, consoleErrors=0)`);
  } finally {
    await context?.close();
    await new Promise((r) => bridgeServer.close(r));
    await new Promise((r) => fixtureServer.close(r));
    await fs.rm(userDataDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('[e2e] FAILED:', err);
  process.exit(1);
});
