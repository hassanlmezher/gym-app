// Renders the app icon set from the brand mark (brand/logo/strengthlog-mark.svg):
// a competition barbell sleeve loaded green 10 → yellow 15 → blue 20 → red 25, on rubber-floor black.
import sharp from "sharp";
import { readFileSync, mkdirSync } from "node:fs";

const mark = readFileSync("brand/logo/strengthlog-mark.svg", "utf8")
  .replace(/^<svg[^>]*>/, "")
  .replace(/<title>.*?<\/title>/, "")
  .replace(/<\/svg>\s*$/, "");

/** mark centred on a black tile; `scale` = share of the tile the 256-unit mark spans */
const tile = (size, scale, radius = 0) => {
  const s = (size * scale) / 256;
  const off = (size - 256 * s) / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
      `<rect width="${size}" height="${size}" rx="${radius}" fill="#0b0b0c"/>` +
      `<g transform="translate(${off} ${off}) scale(${s})">${mark}</g></svg>`,
  );
};

mkdirSync("public/icons", { recursive: true });
const out = [
  ["public/icons/icon-192.png", 192, 0.86],
  ["public/icons/icon-512.png", 512, 0.86],
  ["public/icons/maskable-192.png", 192, 0.66],
  ["public/icons/maskable-512.png", 512, 0.66],
  ["src/app/apple-icon.png", 180, 0.84],
  ["src/app/icon.png", 64, 1.0, 14],
];
for (const [file, size, scale, radius] of out) {
  await sharp(tile(size, scale, radius)).png().toFile(file);
  console.log("wrote", file);
}
// iOS launch screen for iPhone 15 (1179×2556 @3x)
const W = 1179, H = 2556, S = 520;
await sharp({ create: { width: W, height: H, channels: 4, background: "#0b0b0c" } })
  .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 256 256">${mark}</svg>`), left: Math.round((W - S) / 2), top: Math.round((H - S) / 2) - 80 }])
  .png()
  .toFile("public/icons/splash-iphone15.png");
console.log("wrote splash");
