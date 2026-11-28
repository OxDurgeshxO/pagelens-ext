/**
 * src/extractor.js
 * Pure DOM token & WCAG AA contrast extraction + testable math helpers.
 * Safe DOM APIs only (textContent, getComputedStyle — never innerHTML).
 */

export function parseCssColor(cssColor) {
  if (typeof cssColor !== 'string') return null;
  const m = cssColor.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i);
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] === undefined ? 1 : Number(m[4])
  };
}

export function relativeLuminance({ r, g, b }) {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return Number(((bright + 0.05) / (dark + 0.05)).toFixed(2));
}

/**
 * Self-contained DOM extractor executed in tab context via chrome.scripting.executeScript.
 * Cannot close over external imports when serialized by Chrome, so luminance math stays inline here too.
 */
export function extractPageSnapshotInDom() {
  const clean = (s, max = 160) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const parseRgba = (str) => {
    const m = typeof str === 'string' && str.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
  };
  const lum = (c) => {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const l1 = lum(a);
    const l2 = lum(b);
    return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
  };

  const bgPalette = new Set();
  const fgPalette = new Set();
  const fonts = new Set();
  const contrastIssues = [];

  const nodes = Array.from(document.querySelectorAll('body, header, nav, main, footer, h1, h2, h3, p, a, button')).slice(0, 120);
  const bodyBg = parseRgba(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
  if (bodyBg.a > 0) bgPalette.add(getComputedStyle(document.body).backgroundColor);

  for (const el of nodes) {
    const cs = getComputedStyle(el);
    if (cs.fontFamily) fonts.add(cs.fontFamily.split(',')[0].trim().replace(/['"]/g, ''));
    const fg = parseRgba(cs.color);
    if (fg && fg.a > 0) fgPalette.add(cs.color);
    const ownBg = parseRgba(cs.backgroundColor);
    const effectiveBg = ownBg && ownBg.a > 0.2 ? ownBg : bodyBg;
    if (ownBg && ownBg.a > 0) bgPalette.add(cs.backgroundColor);

    const text = clean(el.textContent, 80);
    if (fg && effectiveBg && text.length > 0 && el.children.length === 0) {
      const cr = ratio(fg, effectiveBg);
      const fontSize = parseFloat(cs.fontSize || '16');
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && Number(cs.fontWeight) >= 700);
      const minRequired = isLarge ? 3.0 : 4.5;
      if (cr < minRequired && contrastIssues.length < 20) {
        contrastIssues.push({
          tag: el.tagName.toLowerCase(),
          sample: text.slice(0, 40),
          ratio: cr,
          required: minRequired,
          fg: cs.color,
          bg: ownBg && ownBg.a > 0.2 ? cs.backgroundColor : getComputedStyle(document.body).backgroundColor
        });
      }
    }
  }

  const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4')).slice(0, 30).map((h) => ({
    level: h.tagName.toLowerCase(),
    text: clean(h.textContent, 100)
  }));

  const landmarks = ['header', 'nav', 'main', 'aside', 'footer'].filter((tag) => document.querySelector(tag) !== null);

  return {
    url: location.href,
    title: clean(document.title, 140),
    extractedAt: new Date().toISOString(),
    palette: {
      backgrounds: Array.from(bgPalette).slice(0, 12),
      foregrounds: Array.from(fgPalette).slice(0, 12)
    },
    fonts: Array.from(fonts).slice(0, 10),
    landmarks,
    headings,
    contrastIssues
  };
}
