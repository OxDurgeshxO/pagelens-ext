# PRD — pagelens-ext
Chrome MV3 Side Panel extension + authenticated `127.0.0.1` Streamable HTTP MCP bridge extracting page palette, fonts, landmarks, and WCAG AA contrast findings.
- `FR-001`: Real PNG icons (`16x16`, `48x48`, `128x128`) and MV3 manifest with zero `<all_urls>` blanket access.
- `FR-002`: Active tab extraction on click computing color palette, font families, landmarks, headings, and WCAG AA contrast issues.
- `FR-003`: Loopback `127.0.0.1` MCP bridge enforcing Origin allowlist (`403`) and Bearer token (`401`).
- `FR-004`: Expose `send_page_data`, `pagelens_get_latest_snapshot`, `pagelens_list_snapshots`, and `pagelens://snapshot/latest`.
