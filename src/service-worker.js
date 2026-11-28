/**
 * src/service-worker.js
 * MV3 event-driven service worker (chrome-extensions Mandatory Rules #2 & #7).
 */
chrome.runtime.onInstalled.addListener(async () => {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((err) => {
  console.error('[pagelens-sw] setPanelBehavior failed:', err);
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'PING') {
    sendResponse({ type: 'PONG', version: chrome.runtime.getManifest().version });
    return true;
  }
  return false;
});
