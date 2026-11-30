// Renders the app icon set from one SVG: a 25 kg competition plate, seen face-on, on rubber-floor black.
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";

const plate = (s, pad) => {
  const c = s / 2;
  const R = (s / 2) * (1 - pad);
  return `
  <defs>
    <radialGradient id="g" cx="42%" cy="36%" r="75%">
      <stop offset="0" stop-color="#f03a3f"/>
      <stop offset="0.7" stop-color="#d7262e"/>
      <stop offset="1" stop-color="#a5161d"/>
    </radialGradient>
  </defs>
  <circle cx="${c}" cy="${c}" r="${R}" fill="url(#g)"/>
  <circle cx="${c}" cy="${c}" r="${R * 0.94}" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="${R * 0.025}"/>
  <circle cx="${c}" cy="${c}" r="${R * 0.62}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="${R * 0.05}"/>
  <circle cx="${c}" cy="${c}" r="${R * 0.62}" fill="none" stroke="#fff" stroke-opacity=".10" stroke-width="${R * 0.012}" transform="translate(0 ${-R * 0.03})"/>
  <circle cx="${c}" cy="${c}" r="${R * 0.27}" fill="#f1ebdf"/>
  <circle cx="${c}" cy="${c}" r="${R * 0.27}" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="${R * 0.03}"/>
  <circle cx="${c}" cy="${c}" r="${R * 0.15}" fill="#0b0b0c"/>`;
};

const svg = (s, { pad = 0.16, radius = 0 } = {}) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${radius}" fill="#0b0b0c"/>${plate(s, pad)}</svg>`);

mkdirSync("public/icons", { recursive: true });
const out = [
  ["public/icons/icon-192.png", 192, { pad: 0.14 }],
  ["public/icons/icon-512.png", 512, { pad: 0.14 }],
  ["public/icons/maskable-512.png", 512, { pad: 0.3 }],
  ["public/icons/maskable-192.png", 192, { pad: 0.3 }],
  ["src/app/apple-icon.png", 180, { pad: 0.16 }],
  ["src/app/icon.png", 64, { pad: 0.04, radius: 14 }],
];
for (const [file, size, opts] of out) {
  await sharp(svg(size, opts)).png().toFile(file);
  console.log("wrote", file);
}
writeFileSync("public/icons/icon.svg", svg(512, { pad: 0.14 }));
// iOS splash: plate centered on black, iPhone 15 (1179x2556 @3x)
const W = 1179, H = 2556, S = 360;
await sharp({ create: { width: W, height: H, channels: 4, background: "#0b0b0c" } })
  .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${plate(S, 0)}</svg>`), left: Math.round((W - S) / 2), top: Math.round((H - S) / 2) - 80 }])
  .png()
  .toFile("public/icons/splash-iphone15.png");
console.log("wrote splash");
