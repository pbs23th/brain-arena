import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  DiceCubeChoice,
  DiceNetCell,
  DiceNetData,
  Difficulty,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

// All 11 canonical valid cube nets as [r, c] coordinates
const CUBE_NETS: Array<Array<[number, number]>> = [
  [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0]],
  [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]],
  [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2]],
  [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 3]],
  [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]],
  [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2]],
  [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 1]],
  [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 2]],
  [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 3]],
  [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2], [2, 3]],
  [[0, 0], [0, 1], [0, 2], [1, 2], [1, 3], [1, 4]],
];

type Vec3 = [number, number, number];

function neg(v: Vec3): Vec3 {
  return [-v[0], -v[1], -v[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vecKey(v: Vec3): string {
  return `${v[0]},${v[1]},${v[2]}`;
}

/**
 * Exact 3D folding simulation: folds net INTO the screen (-Z interior, +Z outward normal for root face).
 * Returns outward normal for each face so right-handed triplets (top, front, right) satisfy:
 *   cross(front, right) === top  (Wait: standard isometric view: +X = right, +Y = top, +Z = front -> cross(right, top) = front -> cross(front, top) = -right -> cross(top, front) = right!)
 * Let's double check right-handed 3D cube axes:
 *   right = (1, 0, 0), top = (0, 1, 0), front = (0, 0, 1)
 *   cross(right, top) = (1,0,0) x (0,1,0) = (0,0,1) = front!
 *   Equivalently: cross(top, front) = (0,1,0) x (0,0,1) = (1,0,0) = right!
 *   And det([right, top, front]) = +1!
 */
function computeFaceNormals(coords: Array<[number, number]>): Vec3[] {
  const n = coords.length;
  const normals: Array<Vec3 | null> = Array(n).fill(null);

  interface Frame {
    idx: number;
    normal: Vec3; // outward normal of face
    up: Vec3;     // -row direction on net
    right: Vec3;  // +col direction on net
  }

  // Root face lies on front (+Z) with up=(+Y), right=(+X): cross(right, up) = +Z = normal (right-handed!)
  const queue: Frame[] = [{ idx: 0, normal: [0, 0, 1], up: [0, 1, 0], right: [1, 0, 0] }];
  normals[0] = [0, 0, 1];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const [cr, cc] = coords[cur.idx];

    for (let j = 0; j < n; j++) {
      if (normals[j] !== null) continue;
      const [nr, nc] = coords[j];
      const dr = nr - cr;
      const dc = nc - cc;
      if (Math.abs(dr) + Math.abs(dc) !== 1) continue;

      // Folding 90 deg AWAY from viewer (into the cube so printed faces remain on the OUTSIDE!)
      let nextNormal: Vec3;
      let nextUp: Vec3;
      let nextRight: Vec3;

      if (dc === 1) {
        nextNormal = cur.right;
        nextUp = cur.up;
        nextRight = neg(cur.normal);
      } else if (dc === -1) {
        nextNormal = neg(cur.right);
        nextUp = cur.up;
        nextRight = cur.normal;
      } else if (dr === -1) {
        nextNormal = cur.up;
        nextUp = neg(cur.normal);
        nextRight = cur.right;
      } else {
        nextNormal = neg(cur.up);
        nextUp = cur.normal;
        nextRight = cur.right;
      }

      normals[j] = nextNormal;
      queue.push({ idx: j, normal: nextNormal, up: nextUp, right: nextRight });
    }
  }

  return normals as Vec3[];
}

const LABEL_SETS = [
  ["A", "B", "C", "D", "E", "F"],
  ["1", "2", "3", "4", "5", "6"],
  ["★", "●", "▲", "■", "◆", "♥"],
];
const FACE_COLORS = ["#7fb3c8", "#e0a63c", "#d8573f", "#8dbb74", "#b79ac8", "#eba390"];

function generateRandomNet(rng: SeededRNG, difficulty: Difficulty): {
  cells: DiceNetCell[];
  normals: Vec3[];
} {
  const netPool = difficulty === "easy" ? CUBE_NETS.slice(0, 8) : CUBE_NETS.slice(4);
  let coords = rng.pick(netPool).map(([r, c]) => [r, c] as [number, number]);

  if (rng.chance(0.5)) coords = coords.map(([r, c]) => [r, -c]);
  const rots = rng.int(0, 3);
  for (let i = 0; i < rots; i++) coords = coords.map(([r, c]) => [c, -r]);

  const minR = Math.min(...coords.map(([r]) => r));
  const minC = Math.min(...coords.map(([, c]) => c));
  coords = coords.map(([r, c]) => [r - minR, c - minC]);

  const normals = computeFaceNormals(coords);
  const labels = rng.shuffle(rng.pick(LABEL_SETS));
  const colors = rng.shuffle(FACE_COLORS);

  const cells: DiceNetCell[] = coords.map(([r, c], idx) => ({
    r,
    c,
    label: labels[idx],
    color: colors[idx],
  }));

  return { cells, normals };
}

/** Submode 1: Match the ONLY valid 3D isometric cube foldable from this net (checks exact 3D handedness!) */
function generateMatch3DCube(rng: SeededRNG, seed: number, difficulty: Difficulty): PuzzleInstance {
  const { cells, normals } = generateRandomNet(rng, difficulty);

  // Enumerate all 24 valid (top, front, right) index triplets where cross(top, front) === right
  const validTriplets: Array<[number, number, number]> = [];
  const validKeys = new Set<string>();
  const mirroredTriplets: Array<[number, number, number]> = [];

  for (let t = 0; t < 6; t++) {
    for (let f = 0; f < 6; f++) {
      if (t === f || dot(normals[t], normals[f]) !== 0) continue;
      const expectedRight = cross(normals[t], normals[f]);
      const mirrorRight = neg(expectedRight);
      for (let r = 0; r < 6; r++) {
        if (vecKey(normals[r]) === vecKey(expectedRight)) {
          validTriplets.push([t, f, r]);
          validKeys.add(`${t},${f},${r}`);
        } else if (vecKey(normals[r]) === vecKey(mirrorRight)) {
          mirroredTriplets.push([t, f, r]);
        }
      }
    }
  }

  const correctTrip = rng.pick(validTriplets);

  // Differentiate mirror-chirality trap density by difficulty:
  // Easy: 2 mirror + 3 opposite; Normal: 3 mirror + 2 opposite; Hard: 5 mirror + 0 opposite (pure 3D chirality!)
  const mirrorQuota = difficulty === "easy" ? 2 : difficulty === "normal" ? 3 : 5;
  const fakeTrips: Array<[number, number, number]> = [];
  const usedDisplay = new Set<string>([correctTrip.join(",")]);

  // First pick the EXACT mirror of correctTrip (top same, front & right swapped!)
  const exactMirror: [number, number, number] = [correctTrip[0], correctTrip[2], correctTrip[1]];
  fakeTrips.push(exactMirror);
  usedDisplay.add(exactMirror.join(","));

  for (const mt of rng.shuffle(mirroredTriplets)) {
    if (fakeTrips.length >= mirrorQuota) break;
    const k = mt.join(",");
    if (!usedDisplay.has(k)) {
      usedDisplay.add(k);
      fakeTrips.push(mt);
    }
  }

  // Add 2 opposite-face traps (e.g. top & front or front & right are actually opposite)
  for (let attempt = 0; attempt < 100 && fakeTrips.length < 5; attempt++) {
    const a = rng.int(0, 5);
    const oppA = normals.findIndex((v) => vecKey(v) === vecKey(neg(normals[a])));
    const c = rng.pick([0, 1, 2, 3, 4, 5].filter((i) => i !== a && i !== oppA));
    const trip = rng.shuffle([a, oppA, c]) as [number, number, number];
    const k = trip.join(",");
    if (!validKeys.has(k) && !usedDisplay.has(k)) {
      usedDisplay.add(k);
      fakeTrips.push(trip);
    }
  }

  const allTrips = rng.shuffle([
    { trip: correctTrip, isCorrect: true },
    ...fakeTrips.map((trip) => ({ trip, isCorrect: false })),
  ]);

  const cubeChoices: DiceCubeChoice[] = allTrips.map((item, idx) => {
    const [ti, fi, ri] = item.trip;
    return {
      id: String(idx),
      top: cells[ti].label,
      front: cells[fi].label,
      right: cells[ri].label,
      topColor: cells[ti].color,
      frontColor: cells[fi].color,
      rightColor: cells[ri].color,
    };
  });

  const correctIdx = allTrips.findIndex((item) => item.isCorrect);
  const ansCube = cubeChoices[correctIdx];
  const oppPairIdx = normals.findIndex((n, i) => i > 0 && dot(n, normals[0]) === -1);
  const oppHintLabelA = cells[0].label;
  const oppHintLabelB = cells[oppPairIdx !== -1 ? oppPairIdx : 1].label;

  const payload: DiceNetData = {
    type: "dice_net",
    subkind: "match_3d",
    cells,
    cubeChoices,
  };

  return {
    id: `dice_3d_${seed}`,
    type: "dice_net",
    category: "spatial",
    difficulty,
    title: "3D 주사위 입체 추리",
    instruction: "인쇄된 무늬가 바깥쪽으로 오도록 전개도를 접었을 때, 실제로 만들 수 있는 올바른 정육면체 딱 1개를 고르세요! (시계/반시계 방향 함정 주의)",
    hint: txt`전개도를 접으면 [${oppHintLabelA}]와 [${oppHintLabelB}]는 서로 마주보는 면이라 동시에 보일 수 없습니다! 마주보는 면이 붙은 보기부터 소거한 뒤 시계/반시계 방향을 확인하세요.`,
    payload,
    secret: {
      sampleAnswer: txt`${correctIdx + 1}번 주사위 (위:${ansCube.top}, 앞:${ansCube.front}, 우:${ansCube.right})`,
      solutionText: txt`정답은 ${correctIdx + 1}번 주사위입니다! 나머지 보기는 마주보는 면이 붙어 있거나, 3개 면의 시계/반시계 회전 방향이 반대로 뒤집힌 거울상 함정입니다.`,
      canonical: String(correctIdx),
    },
  };
}

/** Submode 2: Fold the net and ROLL the cube along a 4~6 step path -> find the final TOP face! */
function generateRollPathDice(rng: SeededRNG, seed: number, difficulty: Difficulty): PuzzleInstance {
  const { cells, normals } = generateRandomNet(rng, difficulty);

  const normalToIdx = new Map<string, number>();
  normals.forEach((n, idx) => normalToIdx.set(vecKey(n), idx));

  // Pick a random valid initial orientation (topVec, frontVec) where dot === 0
  let topVec: Vec3 = normals[rng.int(0, 5)];
  const perp = normals.filter((v) => dot(v, topVec) === 0);
  let frontVec: Vec3 = rng.pick(perp);
  let rightVec: Vec3 = cross(topVec, frontVec);

  const startTopLabel = cells[normalToIdx.get(vecKey(topVec))!].label;
  const startFrontLabel = cells[normalToIdx.get(vecKey(frontVec))!].label;

  const moveCount = difficulty === "easy" ? 4 : difficulty === "normal" ? 5 : 6;
  const dirs: Array<"U" | "D" | "L" | "R"> = ["U", "D", "L", "R"];
  const oppDir: Record<"U" | "D" | "L" | "R", "U" | "D" | "L" | "R"> = {
    U: "D",
    D: "U",
    L: "R",
    R: "L",
  };

  const moves: Array<"U" | "D" | "L" | "R"> = [];
  for (let i = 0; i < moveCount; i++) {
    const prev = moves[i - 1];
    const allowed = prev ? dirs.filter((d) => d !== oppDir[prev]) : dirs;
    const m = rng.pick(allowed);
    moves.push(m);

    // Apply exact 90-degree roll to which cube face sits on Top, Front, Right!
    // Roll Right (R): old Left (-rightVec) becomes new Top; old Top becomes new Right
    if (m === "R") {
      const oldTop = topVec;
      topVec = neg(rightVec);
      rightVec = oldTop;
    } else if (m === "L") {
      const oldTop = topVec;
      topVec = rightVec;
      rightVec = neg(oldTop);
    } else if (m === "D") {
      // Roll Down (toward viewer / Front): old Back (-frontVec) becomes new Top; old Top becomes new Front
      const oldTop = topVec;
      topVec = neg(frontVec);
      frontVec = oldTop;
    } else {
      // Roll Up (away from viewer): old Front becomes new Top; old Top becomes new Back (-frontVec)
      const oldTop = topVec;
      topVec = frontVec;
      frontVec = neg(oldTop);
    }
  }

  const finalTopIdx = normalToIdx.get(vecKey(topVec))!;
  const answerLabel = cells[finalTopIdx].label;
  const rollChoices = rng.shuffle(cells.map((c) => c.label));

  const dirSymbols: Record<"U" | "D" | "L" | "R", string> = { U: "↑", D: "↓", L: "←", R: "→" };
  const pathText = moves.map((m) => dirSymbols[m]).join(" ");

  const payload: DiceNetData = {
    type: "dice_net",
    subkind: "roll_path",
    cells,
    rollStartTop: startTopLabel,
    rollStartFront: startFrontLabel,
    rollMoves: moves,
    rollChoices,
  };

  return {
    id: `dice_roll_${seed}`,
    type: "dice_net",
    category: "spatial",
    difficulty,
    title: "주사위 전개도 굴리기 추리",
    instruction: txt`전개도를 인쇄면이 바깥으로 오게 접은 뒤, 윗면=[${startTopLabel}], 앞면(아래 방향)=[${startFrontLabel}] 상태로 놓고 [${pathText}] 순서대로 ${moveCount}번 굴렸을 때 최종 윗면은?`,
    hint: "주사위를 오른쪽(→)으로 굴리면 왼쪽 면이 윗면이 되고, 아래(↓)로 굴리면 뒷면(앞면의 반대편)이 윗면이 됩니다! 한 단계씩 유리 칠판에 적어보세요.",
    payload,
    secret: {
      sampleAnswer: answerLabel,
      solutionText: txt`시작(위:${startTopLabel}, 앞:${startFrontLabel})에서 [${pathText}] 경로로 ${moveCount}회 굴리면 최종 윗면은 [${answerLabel}]입니다.`,
      canonical: answerLabel,
    },
  };
}

export function generateDiceNetPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  if (rng.chance(0.55)) {
    return generateMatch3DCube(rng, seed, difficulty);
  }
  return generateRollPathDice(rng, seed, difficulty);
}

export function verifyDiceNetPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  const chosen = String(submission.choice ?? "");
  if (!chosen) return { correct: false, reason: "정답을 선택해 주세요." };
  if (chosen === String(puzzle.secret.canonical)) {
    const display =
      puzzle.payload.type === "dice_net" && puzzle.payload.subkind === "match_3d"
        ? txt`${Number(chosen) + 1}번 주사위`
        : txt`[${chosen}] 면`;
    return { correct: true, normalizedDisplay: display };
  }
  return { correct: false, reason: "3D 회전 방향이나 굴리기 결과가 일치하지 않습니다." };
}
