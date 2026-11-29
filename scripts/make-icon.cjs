const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

app.whenReady().then(() => {
  const assetsDir = path.join(__dirname, '..', 'assets');
  if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#09090b"/>
        <stop offset="100%" stop-color="#18181b"/>
      </linearGradient>
      <linearGradient id="rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#0284c7"/>
      </linearGradient>
    </defs>
    <rect width="256" height="256" rx="56" fill="url(#bg)"/>
    <circle cx="128" cy="128" r="88" stroke="url(#rim)" stroke-width="12" fill="none" stroke-dasharray="18 10"/>
    <circle cx="128" cy="128" r="54" fill="#18181b" stroke="#38bdf8" stroke-width="6"/>
    <path d="M128 44 v26 M128 186 v26 M44 128 h26 M186 128 h26" stroke="#38bdf8" stroke-width="8" stroke-linecap="round"/>
    <circle cx="128" cy="128" r="22" fill="#ffffff"/>
    <path d="M124 112 L136 124 L126 127 L132 144 L122 132 L128 127 Z" fill="#0284c7"/>
  </svg>`;

  const buffer = Buffer.from(svg);
  const dataUri = 'data:image/svg+xml;base64,' + buffer.toString('base64');
  const img = nativeImage.createFromDataURL(dataUri);
  const png = img.toPNG();
  const pngPath = path.join(assetsDir, 'icon.png');
  fs.writeFileSync(pngPath, png);
  console.log('Successfully generated icon.png:', png.length, 'bytes');

  // Also write SVG for web and high-res scaling
  fs.writeFileSync(path.join(assetsDir, 'icon.svg'), svg, 'utf8');

  // Also write a basic ICO container using the PNG image data
  // Standard ICO header: 6 bytes + 16 bytes directory entry + PNG data
  const icoHeader = Buffer.alloc(6);
  icoHeader.writeUInt16LE(0, 0); // Reserved
  icoHeader.writeUInt16LE(1, 2); // Type 1 = ICO
  icoHeader.writeUInt16LE(1, 4); // 1 Image

  const icoEntry = Buffer.alloc(16);
  icoEntry.writeUInt8(0, 0);   // Width: 0 means 256
  icoEntry.writeUInt8(0, 1);   // Height: 0 means 256
  icoEntry.writeUInt8(0, 2);   // Colors: 0 means no palette
  icoEntry.writeUInt8(0, 3);   // Reserved
  icoEntry.writeUInt16LE(1, 4); // Color planes
  icoEntry.writeUInt16LE(32, 6); // Bits per pixel
  icoEntry.writeUInt32LE(png.length, 8); // Size of image data
  icoEntry.writeUInt32LE(22, 12); // Offset (6 header + 16 entry = 22)

  const ico = Buffer.concat([icoHeader, icoEntry, png]);
  fs.writeFileSync(path.join(assetsDir, 'icon.ico'), ico);
  console.log('Successfully generated icon.ico:', ico.length, 'bytes');

  app.quit();
});
