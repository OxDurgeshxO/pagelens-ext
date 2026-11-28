# ARCHITECTURE — pagelens-ext
Zero-build MV3 Native ESM + `@modelcontextprotocol/sdk` Streamable HTTP bridge.
- `src/service-worker.js`: `sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`, stateless event listener.
- `src/extractor.js`: Pure color luminance/contrast math + self-contained tab DOM extraction.
- `src/sidepanel.{html,css,js}`: Side Panel UI storing Bearer token + port in `chrome.storage.local` and calling `/mcp`.
- `bridge/server.mjs`: `127.0.0.1:4319` HTTP server wrapping `McpServer` + `StreamableHTTPServerTransport`.
