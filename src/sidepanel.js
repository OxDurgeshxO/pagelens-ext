/**
 * src/sidepanel.js
 * MV3 Side Panel controller: extracts computed tokens/WCAG AA contrast via active tab
 * and sends authenticated JSON-RPC calls over Streamable HTTP (/mcp) to 127.0.0.1.
 */
import { extractPageSnapshotInDom } from './extractor.js';

let lastSnapshot = null;

function el(id) { return document.getElementById(id); }
function setStatus(msg) { el('status').textContent = msg; }

function setBridgeStatus(online) {
  const node = el('bridge-status');
  node.textContent = online ? 'Online' : 'Offline';
  node.className = `badge ${online ? 'online' : 'offline'}`;
}

function getBridgeConfig() {
  const port = (el('bridge-port').value || '4319').trim();
  const token = (el('bridge-token').value || '').trim();
  return { base: `http://127.0.0.1:${port}`, token };
}

async function loadSavedConfig() {
  const saved = await chrome.storage.local.get(['bridgePort', 'bridgeToken']);
  if (saved.bridgePort) el('bridge-port').value = saved.bridgePort;
  if (saved.bridgeToken) el('bridge-token').value = saved.bridgeToken;
}

async function saveConfig() {
  await chrome.storage.local.set({
    bridgePort: el('bridge-port').value.trim() || '4319',
    bridgeToken: el('bridge-token').value.trim()
  });
}

async function checkBridge() {
  const { base } = getBridgeConfig();
  try {
    const r = await fetch(`${base}/health`, { signal: AbortSignal.timeout(2000) });
    setBridgeStatus(r.ok);
    return r.ok;
  } catch {
    setBridgeStatus(false);
    return false;
  }
}

async function ensureHostPermission(url) {
  try {
    const u = new URL(url);
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return true;
    const origin = `${u.protocol}//${u.hostname}/*`;
    const already = await chrome.permissions.contains({ origins: [origin] });
    if (already) return true;
    return chrome.permissions.request({ origins: [origin] });
  } catch {
    return false;
  }
}

function renderReport(snapshot) {
  el('summary-section').style.display = '';
  const swatches = el('swatches');
  swatches.replaceChildren();

  const colors = [...(snapshot.palette?.backgrounds || []), ...(snapshot.palette?.foregrounds || [])].slice(0, 12);
  for (const color of colors) {
    const chip = document.createElement('span');
    chip.title = color;
    chip.style.width = '18px';
    chip.style.height = '18px';
    chip.style.borderRadius = '4px';
    chip.style.border = '1px solid #334155';
    chip.style.backgroundColor = color;
    swatches.appendChild(chip);
  }
  el('extract-output').textContent = JSON.stringify(snapshot, null, 2);
}

async function sendToMcpBridge(snapshot) {
  const { base, token } = getBridgeConfig();
  if (!token) throw new Error('Enter PAGELENS_TOKEN first');

  const body = {
    jsonrpc: '2.0',
    id: crypto.randomUUID(),
    method: 'tools/call',
    params: { name: 'send_page_data', arguments: { data: snapshot } }
  };

  const res = await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status}: ${errText}`);
  }
  return res.json();
}

el('btn-extract').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) {
    setStatus('No active inspectable tab');
    return;
  }
  el('current-url').textContent = tab.url;
  el('current-title').textContent = tab.title || '';

  const allowed = await ensureHostPermission(tab.url);
  if (!allowed) {
    setStatus('Host permission declined for active tab');
    return;
  }

  try {
    setStatus('Extracting design tokens & WCAG contrast…');
    const [execRes] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageSnapshotInDom
    });
    lastSnapshot = execRes?.result;
    if (!lastSnapshot) throw new Error('Empty extraction payload');
    renderReport(lastSnapshot);
    el('btn-send').disabled = false;
    setStatus(`Extracted ${lastSnapshot.contrastIssues.length} contrast findings`);
  } catch (err) {
    setStatus(`Extract failed: ${err.message}`);
  }
});

el('btn-send').addEventListener('click', async () => {
  if (!lastSnapshot) return;
  await saveConfig();
  const online = await checkBridge();
  if (!online) {
    setStatus('Bridge offline — start: node bridge/server.mjs');
    return;
  }
  try {
    setStatus('Sending snapshot via authenticated /mcp…');
    await sendToMcpBridge(lastSnapshot);
    setStatus('Snapshot sent to MCP bridge');
  } catch (err) {
    setStatus(`Send failed: ${err.message}`);
  }
});

el('bridge-port').addEventListener('change', () => { void saveConfig(); void checkBridge(); });
el('bridge-token').addEventListener('change', () => { void saveConfig(); void checkBridge(); });
el('bridge-status').addEventListener('click', () => { void checkBridge(); });

async function init() {
  await loadSavedConfig();
  const saved = await chrome.storage.local.get(['bridgeToken']);
  if (saved.bridgeToken) await checkBridge();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) {
    el('current-url').textContent = tab.url;
    el('current-title').textContent = tab.title || '';
  }
}

void init();
