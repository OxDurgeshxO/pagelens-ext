/**
 * scripts/generate-icons.mjs
 * Pure Node.js (node:zlib) RGBA PNG encoder creating real 16x16, 48x48, 128x128 icons.
 * Zero third-party deps (chrome-extensions Mandatory Rule #1 compliance).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ICONS_DIR = path.join(__dirname, '..', 'icons');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderLensIcon(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.44;
  const ringInner = size * 0.23;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const dx = Math.abs(x + 0.5 - cx);
      const dy = Math.abs(y + 0.5 - cy);
      const cornerR = size * 0.22;
      const boxLimit = size / 2 - 1;
      const inBox =
        dx <= boxLimit &&
        dy <= boxLimit &&
        (dx <= boxLimit - cornerR || dy <= boxLimit - cornerR || Math.hypot(dx - (boxLimit - cornerR), dy - (boxLimit - cornerR)) <= cornerR);

      if (!inBox) {
        raw[px] = 0; raw[px + 1] = 0; raw[px + 2] = 0; raw[px + 3] = 0;
        continue;
      }

      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= ringInner) {
        // Bright cyan core lens
        raw[px] = 56; raw[px + 1] = 189; raw[px + 2] = 248; raw[px + 3] = 255;
      } else if (d <= radius) {
        // Accent ring (#e94560 / sky blend)
        raw[px] = 233; raw[px + 1] = 69; raw[px + 2] = 96; raw[px + 3] = 255;
      } else {
        // Deep obsidian slate (#0f172a)
        raw[px] = 15; raw[px + 1] = 23; raw[px + 2] = 42; raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

await fs.mkdir(ICONS_DIR, { recursive: true });
for (const size of [16, 48, 128]) {
  const buf = renderLensIcon(size);
  await fs.writeFile(path.join(ICONS_DIR, `icon${size}.png`), buf);
}
process.stdout.write('[icons] Generated icon16.png, icon48.png, icon128.png\n');
