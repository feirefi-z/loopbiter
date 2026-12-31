// Draws the app icon (a serpent biting its tail) and writes it as PNG, using
// nothing but Node's zlib. Run with `npm run icons`.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const BONE = [0xf2, 0xe6, 0xcf];
const INK = [0x15, 0x12, 0x0f];
const TEAL = [0x1f, 0x8a, 0x83];
const VERMILION = [0xe8, 0x43, 0x2b];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};

function icon(size) {
  const grid = 32;
  const cell = size / grid;
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cell) + 0.5 - grid / 2;
      const gy = Math.floor(y / cell) + 0.5 - grid / 2;
      const r = Math.hypot(gx, gy);
      const a = Math.atan2(gy, gx);
      const ring = (dx, dy) => Math.abs(Math.hypot(gx - dx, gy - dy) - 8.5) < 2.2;
      const gap = a > -0.55 && a < 0.1;
      let c = BONE;
      if (ring(1, 1) && !gap) c = TEAL;
      if (ring(0, 0) && !gap) c = INK;
      if (Math.hypot(gx - 8.3, gy + 4.6) < 3.4) c = INK; // head
      if (Math.hypot(gx - 8.6, gy + 5.4) < 1) c = BONE; // eye
      if (r < 2.6) c = VERMILION; // the prey inside the loop
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = c[0];
      raw[o + 1] = c[1];
      raw[o + 2] = c[2];
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), icon(size));
