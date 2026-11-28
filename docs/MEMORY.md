# MEMORY — pagelens-ext
## Session Snapshot (2026-11-28)
- Fixed missing `icons/*.png` blocker using built-in `node:zlib` RGBA PNG generator.
- Fixed sidepanel `401 Unauthorized` bug by wiring Bearer token input + `chrome.storage.local` + `Accept: application/json, text/event-stream` for MCP Streamable HTTP.
- Added `tabs` and `scripting` permissions + `optional_host_permissions` per `chrome-extensions` MV3 guidance (`activeTab` alone fails from side panel button clicks).
- Upgraded `bridge/server.mjs` to official `@modelcontextprotocol/sdk` `StreamableHTTPServerTransport` on `127.0.0.1:4319`.
