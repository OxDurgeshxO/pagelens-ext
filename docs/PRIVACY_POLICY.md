# Privacy Policy — PageLens Extension

PageLens processes page design tokens, headings, landmarks, and contrast ratios **locally in memory** only when explicitly initiated by the user clicking **Extract Tokens** and **Send to MCP**.

- **No remote telemetry**: Zero analytics, tracking scripts, or third-party external network transmissions.
- **Localhost only**: Extracted page snapshots are transmitted solely to `http://127.0.0.1` over an authenticated local Bearer session when the user clicks **Send to MCP**.
- **Storage**: Only the user-configured local bridge port and session token are stored in `chrome.storage.local`.
