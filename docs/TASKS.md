# TASKS & MEMORY — pagelens-ext

## Stage 3 Checklist
- [x] Generate real 16/48/128 PNG icons via `scripts/generate-icons.mjs` (`node:zlib`)
- [x] Fix MV3 permissions (`tabs`, `scripting`, `activeTab`, `sidePanel`, `storage`; no `<all_urls>`)
- [x] Create `src/extractor.js` with palette, fonts, landmarks, and WCAG AA contrast checking
- [x] Fix Bearer token + port pairing in `src/sidepanel.js` & `src/sidepanel.html`
- [x] Upgrade `bridge/server.mjs` to `@modelcontextprotocol/sdk` (`StreamableHTTPServerTransport`) + `pagelens://snapshot/latest`
- [x] Pass unit + bridge protocol tests (`node --test tests/bridge.test.mjs`)
- [x] Pass live Playwright Chromium `--load-extension` E2E (`node tests/extension.e2e.mjs`)
