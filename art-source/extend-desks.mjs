/**
 * Extends the full-screen desk paintings past their edges, so windows that are not 16:9 show more desk
 * instead of a flat band or another picture. Objects cut by the frame sink into shadow, bare wood takes
 * over, and the outer margin fades to DESK_EDGE.
 * Usage: node art-source/extend-desks.mjs
 */
import sharp from "sharp";

const DESK_EDGE = [29, 18, 11]; // --desk-edge in src/index.css
const SHADE_IN = 110; // px inside the frame where the shadow starts
const DISSOLVE = 34; // px outside the frame until only wood is left
const WOOD_LIGHT = 0.62;

/** Margins are repeated in the ::before rule of each screen's CSS */
const DESKS = [
  { from: "art-source/title-desk.png", to: "public/title-art/title-desk.jpg", margin: 400 },
  { from: "art-source/register.jpg", to: "public/menu-art/register.jpg", margin: 400 },
  { from: "art-source/lobby-desk.jpg", to: "public/lobby-art/lobby-desk.jpg", margin: 330 },
];

const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

// Bare part of the in-game desk, mirrored so that it tiles without seams
const WOOD = { left: 200, top: 300, width: 1150, height: 600 };
const wood = await sharp("public/arena-art/match-desk.jpg").extract(WOOD).raw().toBuffer();
const fold = (v, size) => {
  const m = v % (2 * size);
  return m < size ? m : 2 * size - 1 - m;
};

for (const { from, to, margin } of DESKS) {
  const { data, info } = await sharp(
    await sharp(from)
      .removeAlpha()
      .extend({ top: margin, bottom: margin, left: margin, right: margin, extendWith: "mirror" })
      .png()
      .toBuffer(),
  )
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  for (let y = 0; y < height; y++) {
    const dy = Math.max(margin - y, y - (height - 1 - margin)); // > 0 outside the frame
    for (let x = 0; x < width; x++) {
      const dx = Math.max(margin - x, x - (width - 1 - margin));
      const d = dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
      if (d <= -SHADE_IN) continue;
      const shade = 1 - 0.55 * smooth((d + SHADE_IN) / (SHADE_IN + DISSOLVE));
      const toWood = smooth(d / DISSOLVE);
      const toEdge = smooth((d - DISSOLVE / 2) / (margin * 0.8 - DISSOLVE / 2));
      const i = (y * width + x) * 3;
      const w = (fold(y, WOOD.height) * WOOD.width + fold(x, WOOD.width)) * 3;
      for (let c = 0; c < 3; c++) {
        const desk = data[i + c] * shade * (1 - toWood) + wood[w + c] * WOOD_LIGHT * toWood;
        data[i + c] = Math.round(desk * (1 - toEdge) + DESK_EDGE[c] * toEdge);
      }
    }
  }
  const out = await sharp(data, { raw: { width, height, channels: 3 } }).jpeg({ quality: 86, mozjpeg: true }).toFile(to);
  console.log(to, `${width}x${height}`, out.size);
}
