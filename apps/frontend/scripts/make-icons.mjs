// Generates the PWA / home-screen icons from one SVG. Run: node scripts/make-icons.mjs
// Output is committed, so the build never depends on this script.
// PNG sizes are rasterised from these SVGs in a browser canvas (the bundled @vercel/og fails on Windows paths).
import { writeFileSync } from 'node:fs';

const INK_BLUE = '#2645C7';
const HIGHLIGHT = '#FFD84D';
// lucide "message-circle-heart", 24x24 grid: the bubble (stroke) and the heart (filled highlighter yellow).
const BUBBLE = 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z';
const HEART = 'M15.8 9.2a2.5 2.5 0 0 0-3.5 0l-.3.4-.35-.3a2.42 2.42 0 1 0-3.2 3.6l3.6 3.5 3.6-3.5c1.2-1.2 1.1-2.7.2-3.7';

/** @param {{ size: number, radius: number, scale: number }} o  scale = share of the tile the glyph fills */
export function svg({ size, radius, scale }) {
  const s = (size * scale) / 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<rect width="${size}" height="${size}" rx="${radius}" fill="${INK_BLUE}"/>
<g transform="translate(${size / 2} ${size / 2}) scale(${s}) translate(-11.6 -12.4)" stroke-linecap="round" stroke-linejoin="round">
<path d="${HEART}Z" fill="${HIGHLIGHT}" stroke="${HIGHLIGHT}" stroke-width="1.4"/>
<path d="${BUBBLE}" fill="none" stroke="#FFFFFF" stroke-width="2"/>
</g></svg>`;
}

writeFileSync('public/icons/icon.svg', svg({ size: 512, radius: 112, scale: 0.62 }));
// Maskable: full-bleed tile, glyph inside the 80% safe circle.
writeFileSync('public/icons/maskable.svg', svg({ size: 512, radius: 0, scale: 0.46 }));
// iOS rounds the corners itself, so the apple icon tile is square.
writeFileSync('public/icons/apple.svg', svg({ size: 180, radius: 0, scale: 0.56 }));
writeFileSync('app/icon.svg', svg({ size: 64, radius: 14, scale: 0.66 }));
console.log('SVG sources written. PNGs (icon-192/512, maskable-192/512, app/apple-icon.png) are rasterised from them.');
