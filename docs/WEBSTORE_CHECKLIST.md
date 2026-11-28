# Chrome Web Store Permission Justifications — PageLens

| Permission / Host | Justification |
|---|---|
| `sidePanel` | Displays the PageLens inspector panel alongside the active webpage. |
| `scripting` | Injects the on-demand design token & WCAG contrast extractor into the active tab only on user click. |
| `tabs` | Reads `tab.url` and `tab.title` of the active tab to display context in the side panel and check per-origin consent. |
| `activeTab` | Grants temporary active-tab access on direct user gesture (action icon click). |
| `storage` | Saves local bridge port and Bearer token locally in `chrome.storage.local`. |
| `host_permissions` (`http://127.0.0.1/*`) | Communicates with the local PageLens MCP bridge running on `127.0.0.1` and inspects local preview pages. |
| `optional_host_permissions` (`http://*/*`, `https://*/*`) | Requests explicit user approval before inspecting non-loopback websites from the side panel. |

Single Purpose Description: Extract page CSS design tokens, landmarks, and WCAG AA contrast metrics on user click and inspect them via a local MCP bridge.
