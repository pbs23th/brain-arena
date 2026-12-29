/**
 * Extends the full-screen desk paintings past their edges using seamless walnut wood (never mirroring
 * cropped props like the coffee cup). Painted labels are erased first so the game renders real text in
 * the player's language.
 * Usage: node art-source/extend-desks.mjs [title|lobby|register ...]
 */
import sharp from "sharp";

const DESK_EDGE = [29, 18, 11]; // --desk-edge in src/index.css
const SHADE_IN = 110; // px inside the frame where the shadow starts
const INNER_WOOD = 26; // px inside the frame that dissolve smoothly into walnut wood
const WOOD_LIGHT = 0.62;

/**
 * Margins are repeated in the ::before rule of each screen's CSS.
 * erase: { box: [left, top, right, bottom], mode?: "h" | "v" | "wax", sample?: [lOrTop, rOrBot] }
 */
const DESKS = [
  {
    key: "title",
    from: "art-source/title-desk.png",
    to: "public/title-art/title-desk.jpg",
    margin: 400,
    erase: [
      { box: [686, 456, 982, 526], mode: "h", sample: [656, 984] }, // 멀티플레이
      { box: [688, 594, 986, 662], mode: "h", sample: [656, 988] }, // 싱글플레이
      { box: [668, 744, 770, 783], mode: "h", sample: [652, 772], strip: 8 }, // 닉네임
    ],
  },
  {
    key: "register",
    from: "art-source/register.jpg",
    to: "public/menu-art/register.jpg",
    margin: 400,
  },
  {
    key: "lobby",
    from: "art-source/lobby-desk.jpg",
    to: "public/lobby-art/lobby-desk.jpg",
    margin: 330,
    erase: [
      { box: [184, 136, 282, 164], mode: "h", sample: [176, 283], strip: 6 }, // LOBBY
      { box: [492, 486, 552, 509], mode: "v", sample: [480, 510], strip: 4 }, // RACE
      { box: [640, 486, 732, 509], mode: "v", sample: [480, 510], strip: 4 }, // BUZZER
      { box: [792, 486, 906, 509], mode: "v", sample: [480, 510], strip: 4 }, // 5 ROUNDS
      { box: [634, 636, 740, 686], mode: "wax" }, // START embossed seal
      { box: [1114, 294, 1274, 319], mode: "v", sample: [285, 319], strip: 4 }, // NOTES & CHAT
      { box: [1082, 667, 1209, 694], mode: "h", sample: [1212, 1212], strip: 8 }, // [Type message...]
    ],
  },
];

const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Fills painted label boxes from clean surrounding enamel, paper, or wax without blotchy streaks */
async function eraseLabels(file, items) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x, y, c) => (Math.min(info.height - 1, Math.max(0, y)) * info.width + Math.min(info.width - 1, Math.max(0, x))) * 3 + c;

  const medH = (x0, w, y, c) => {
    const vals = [];
    for (let dy = -2; dy <= 2; dy++) for (let x = x0; x < x0 + w; x++) vals.push(data[at(x, y + dy, c)]);
    return median(vals);
  };
  const medV = (x, y0, h, c) => {
    const vals = [];
    for (let dx = -2; dx <= 2; dx++) for (let y = y0; y < y0 + h; y++) vals.push(data[at(x + dx, y, c)]);
    return median(vals);
  };

  for (const { box: [left, top, right, bottom], mode = "h", sample = [], strip = 10 } of items) {
    const w = right - left;
    const h = bottom - top;
    const out = Buffer.alloc(w * h * 3);
    if (mode === "wax") {
      // Sample the smooth interior red wax right above/below the embossed letters
      const sampleChannel = (c) => {
        const vals = [];
        for (let y = top - 6; y < top; y++) for (let x = left + 24; x < right - 24; x++) vals.push(data[at(x, y, c)]);
        return median(vals);
      };
      const base = [sampleChannel(0), sampleChannel(1), sampleChannel(2)];
      const cx = (left + right - 1) / 2;
      const cy = (top + bottom - 1) / 2;
      const rx = w / 2;
      const ry = h / 2;
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const dist = Math.hypot((x - cx) / rx, (y - cy) / ry);
          if (dist >= 1) continue;
          const mix = smooth((1 - dist) / 0.14);
          const shade = 1.04 - 0.1 * ((y - top) / Math.max(1, h - 1));
          const i = at(x, y, 0);
          for (let c = 0; c < 3; c++) {
            data[i + c] = Math.round(data[i + c] * (1 - mix) + Math.min(255, Math.max(0, base[c] * shade)) * mix);
          }
        }
      }
      continue;
    }

    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const edge = Math.min(x - left, right - 1 - x, y - top, bottom - 1 - y);
        const mix = smooth((edge + 1) / 3);
        const o = ((y - top) * w + (x - left)) * 3;
        for (let c = 0; c < 3; c++) {
          let bg;
          if (mode === "v") {
            const [yT, yB] = sample;
            const a = medV(x, yT, strip, c);
            const b = medV(x, yB, strip, c);
            bg = a + ((b - a) * (y - top)) / Math.max(1, h - 1);
          } else {
            const [pL, pR] = sample;
            const a = medH(pL, strip, y, c);
            const b = medH(pR, strip, y, c);
            const grain = data[at(pL + fold(x, strip), y, c)] - a;
            bg = a + ((b - a) * (x - left)) / Math.max(1, w - 1) + grain * 0.25;
          }
          const orig = data[at(x, y, c)];
          out[o + c] = Math.round(orig * (1 - mix) + Math.min(255, Math.max(0, bg)) * mix);
        }
      }
    }
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const o = ((y - top) * w + (x - left)) * 3;
        const i = at(x, y, 0);
        data[i] = out[o];
        data[i + 1] = out[o + 1];
        data[i + 2] = out[o + 2];
      }
    }
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

// Bare part of the in-game desk, mirrored so that it tiles without seams
const WOOD = { left: 200, top: 300, width: 1150, height: 600 };
const wood = await sharp("public/arena-art/match-desk.jpg").extract(WOOD).raw().toBuffer();
const fold = (v, size) => {
  const m = v % (2 * size);
  return m < size ? m : 2 * size - 1 - m;
};

const targets = new Set(process.argv.slice(2));
const selected = targets.size ? DESKS.filter((d) => targets.has(d.key)) : DESKS;

for (const { from, to, margin, erase = [] } of selected) {
  const { data, info } = await sharp(
    await sharp(await eraseLabels(from, erase))
      .extend({ top: margin, bottom: margin, left: margin, right: margin, extendWith: "copy" })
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
      const shade = 1 - 0.55 * smooth((d + SHADE_IN) / (SHADE_IN + 34));
      // Dissolve cleanly into bare walnut wood before leaving the original frame: zero mirrored props
      const toWood = smooth((d + INNER_WOOD) / INNER_WOOD);
      const toEdge = smooth((d - 17) / (margin * 0.8 - 17));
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
