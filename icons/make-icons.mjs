import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function drawIcon(size) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // Color type 6: RGBA

  const rowSize = 1 + size * 4;
  const raw = Buffer.alloc(size * rowSize);

  // Helper to set pixel at (x,y) with alpha blending
  function setPixel(x, y, r, g, b, a = 255) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const offset = y * rowSize + 1 + x * 4;
    const srcA = a / 255;
    const dstA = raw[offset + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;

    raw[offset] = Math.min(255, Math.round((r * srcA + raw[offset] * dstA * (1 - srcA)) / outA));
    raw[offset + 1] = Math.min(255, Math.round((g * srcA + raw[offset + 1] * dstA * (1 - srcA)) / outA));
    raw[offset + 2] = Math.min(255, Math.round((b * srcA + raw[offset + 2] * dstA * (1 - srcA)) / outA));
    raw[offset + 3] = Math.min(255, Math.round(outA * 255));
  }

  // Draw background squircle
  const radius = size * 0.22;
  const margin = size * 0.05;
  const innerSize = size - margin * 2;

  for (let y = 0; y < size; y++) {
    raw[y * rowSize] = 0; // Filter byte 0 (None)
    for (let x = 0; x < size; x++) {
      const nx = (x - size / 2) / (size / 2);
      const ny = (y - size / 2) / (size / 2);
      const dist = Math.pow(Math.abs(nx), 3.2) + Math.pow(Math.abs(ny), 3.2);

      if (dist <= 1.0) {
        // Gradient from Deep Indigo (#0f172a) -> Purple (#4f46e5) -> Violet (#9333ea)
        const t = (nx + ny + 2) / 4;
        const r = Math.round(15 + t * (79 - 15) + (1 - t) * 30);
        const g = Math.round(23 + t * (70 - 23) + (1 - t) * 20);
        const b = Math.round(42 + t * (229 - 42) + (1 - t) * 100);

        // Rim glow
        const isBorder = dist > 0.85;
        if (isBorder) {
          const borderT = (dist - 0.85) / 0.15;
          setPixel(x, y, Math.round(r + borderT * 50), Math.round(g + borderT * 100), Math.round(b + borderT * 26), 255);
        } else {
          setPixel(x, y, r, g, b, 255);
        }
      }
    }
  }

  // Draw Command Bracket '>'
  const centerY = size * 0.5;
  const startX = size * 0.28;
  const midX = size * 0.52;
  const stroke = Math.max(1.5, size * 0.08);

  for (let t = 0; t <= 1; t += 0.01) {
    // Upper leg
    const x1 = startX + t * (midX - startX);
    const y1 = size * 0.33 + t * (centerY - size * 0.33);
    for (let dx = -stroke; dx <= stroke; dx += 0.5) {
      for (let dy = -stroke; dy <= stroke; dy += 0.5) {
        if (dx * dx + dy * dy <= stroke * stroke) {
          setPixel(x1 + dx, y1 + dy, 255, 255, 255, 255);
        }
      }
    }
    // Lower leg
    const x2 = midX + t * (startX - midX);
    const y2 = centerY + t * (size * 0.67 - centerY);
    for (let dx = -stroke; dx <= stroke; dx += 0.5) {
      for (let dy = -stroke; dy <= stroke; dy += 0.5) {
        if (dx * dx + dy * dy <= stroke * stroke) {
          setPixel(x2 + dx, y2 + dy, 255, 255, 255, 255);
        }
      }
    }
  }

  // Draw Cursor '_'
  const curX1 = size * 0.56;
  const curX2 = size * 0.72;
  const curY = size * 0.67;
  for (let x = curX1; x <= curX2; x += 0.5) {
    for (let dy = -stroke / 2; dy <= stroke / 2; dy += 0.5) {
      setPixel(x, curY + dy, 129, 140, 248, 255);
    }
  }

  // Draw AI Sparkle Star (top right)
  const starCX = size * 0.72;
  const starCY = size * 0.28;
  const starR = size * 0.16;

  for (let y = starCY - starR; y <= starCY + starR; y++) {
    for (let x = starCX - starR; x <= starCX + starR; x++) {
      const dx = Math.abs(x - starCX) / starR;
      const dy = Math.abs(y - starCY) / starR;
      const starDist = Math.pow(dx, 0.5) + Math.pow(dy, 0.5);
      if (starDist <= 1.0) {
        const intensity = 1.0 - starDist;
        setPixel(x, y, 56, 189, 248, Math.round(intensity * 255));
      }
    }
  }

  const idat = deflateSync(raw);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const s of [16, 48, 128]) {
  writeFileSync(`icons/icon${s}.png`, drawIcon(s));
}
console.log("Custom icons successfully generated.");
