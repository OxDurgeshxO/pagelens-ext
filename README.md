# pagelens-ext

Chrome MV3 Side Panel extension + authenticated `127.0.0.1:4319` Streamable HTTP MCP bridge (`@modelcontextprotocol/sdk`).

## Quickstart

```bash
npm install
npm run icons      # generates 16/48/128 PNG icons via node:zlib
npm test           # bridge + WCAG contrast unit tests
npm run test:e2e   # live Playwright Chromium MV3 --load-extension E2E
```

## Load in Chrome
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `pagelens-ext/`.
3. Start the bridge: `PAGELENS_TOKEN=mysecret node bridge/server.mjs` and enter the token in the side panel.

## Docs
See `docs/`: [PRD](docs/PRD.md), [ARCHITECTURE](docs/ARCHITECTURE.md), [RULES](docs/RULES.md), [DESIGN](docs/DESIGN.md), [TASKS](docs/TASKS.md), [MEMORY](docs/MEMORY.md), [PRIVACY_POLICY](docs/PRIVACY_POLICY.md), [WEBSTORE_CHECKLIST](docs/WEBSTORE_CHECKLIST.md).
