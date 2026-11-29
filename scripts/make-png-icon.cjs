const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function createPng(width, height) {
  // RGBA buffer with filter byte 0 at start of each scanline
  const rowSize = width * 4 + 1;
  const rawData = Buffer.alloc(rowSize * height);

  const cx = width / 2;
  const cy = height / 2;
  const rOuter = width * 0.45;
  const rGear = width * 0.35;
  const rInner = width * 0.22;
  const rHole = width * 0.08;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0; // Filter None

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);

      // Default dark background (obsidian rounded card)
      // Rounded corner card calculation
      const cornerR = 48;
      const rx = Math.max(0, Math.abs(dx) - (cx - cornerR));
      const ry = Math.max(0, Math.abs(dy) - (cy - cornerR));
      const cornerDist = Math.sqrt(rx * rx + ry * ry);

      if (cornerDist > cornerR) {
        // Transparent outside card
        rawData[pxOffset] = 0;
        rawData[pxOffset + 1] = 0;
        rawData[pxOffset + 2] = 0;
        rawData[pxOffset + 3] = 0;
        continue;
      }

      // Inside Card: Dark Zinc #09090b
      let r = 9, g = 9, b = 11, a = 255;

      // Outer Rotor Gear Teeth (8 teeth)
      const tooth = Math.cos(angle * 8);
      const gearRadius = rGear + (tooth > 0 ? tooth * 12 : 0);

      // Outer caliper ring
      if (dist >= rGear - 6 && dist <= gearRadius + 4) {
        // Cyan / Electric Blue highlight #0284c7 to #38bdf8
        r = 56;
        g = 189;
        b = 248;
      } else if (dist >= rInner && dist <= rGear - 6) {
        // Rotor disc surface (medium zinc #27272a with subtle radial vent holes)
        r = 39;
        g = 39;
        b = 42;

        // Radial vent notches
        const ventAngle = Math.cos(angle * 12);
        if (Math.abs(ventAngle) > 0.85 && dist > rInner + 8 && dist < rGear - 14) {
          r = 9;
          g = 9;
          b = 11;
        }
      } else if (dist >= rHole && dist < rInner) {
        // Center hub (slate blue #0284c7)
        r = 2;
        g = 132;
        b = 199;
      } else if (dist < rHole) {
        // Center white axle pin
        r = 255;
        g = 255;
        b = 255;
      }

      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
      rawData[pxOffset + 3] = a;
    }
  }

  // Deflate image data
  const compressed = zlib.deflateSync(rawData);

  // PNG Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR Chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData.writeUInt8(8, 8); // 8-bit depth
  ihdrData.writeUInt8(6, 9); // RGBA
  ihdrData.writeUInt8(0, 10); // Compression
  ihdrData.writeUInt8(0, 11); // Filter
  ihdrData.writeUInt8(0, 12); // Interlace
  const ihdrChunk = makeChunk('IHDR', ihdrData);

  // IDAT Chunk
  const idatChunk = makeChunk('IDAT', compressed);

  // IEND Chunk
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function makeChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuf = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuf, data]);
  const crc = crc32(crcData);

  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc >>> 0, 0);

  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

// CRC-32 implementation
function crc32(buf) {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return crc ^ -1;
}

const assetsDir = path.join(__dirname, '..', 'assets');
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

const png = createPng(256, 256);
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png);
console.log('Generated valid 256x256 icon.png:', png.length, 'bytes');

// Create ICO wrapping the 256x256 PNG
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0); // Reserved
icoHeader.writeUInt16LE(1, 2); // Type 1 = ICO
icoHeader.writeUInt16LE(1, 4); // 1 Image

const icoEntry = Buffer.alloc(16);
icoEntry.writeUInt8(0, 0);   // Width 0 = 256
icoEntry.writeUInt8(0, 1);   // Height 0 = 256
icoEntry.writeUInt8(0, 2);   // Colors
icoEntry.writeUInt8(0, 3);   // Reserved
icoEntry.writeUInt16LE(1, 4); // Color planes
icoEntry.writeUInt16LE(32, 6); // Bits per pixel
icoEntry.writeUInt32LE(png.length, 8); // Size
icoEntry.writeUInt32LE(22, 12); // Offset (6+16=22)

const ico = Buffer.concat([icoHeader, icoEntry, png]);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), ico);
console.log('Generated valid Windows icon.ico:', ico.length, 'bytes');
