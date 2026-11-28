# RULES — pagelens-ext
1. **Least Privilege Manifest**: Never request `<all_urls>` in `host_permissions`. Require explicit per-origin optional permissions outside loopback.
2. **CSP & XSS Safety**: Never use `innerHTML`, `eval()`, or `new Function()` in extension pages; render extracted content strictly with `textContent`.
3. **Loopback Isolation**: Bind bridge strictly to `127.0.0.1`, enforce `Origin` (`chrome-extension://` or loopback) with `403`, and enforce `Authorization: Bearer` with `401`.
4. **Zero Vite (ADR-001)**: Native ESM + direct MV3 assets with real RGBA PNG icons.
