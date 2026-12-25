import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  LogicMazeData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

/** BFS shortest path length for Number Jump Maze (each cell specifies exact rook jump distance!) */
function bfsJumpMaze(
  rows: number,
  cols: number,
  cells: number[],
  start: [number, number],
  end: [number, number]
): Array<[number, number]> | null {
  const queue: Array<{ pos: [number, number]; path: Array<[number, number]> }> = [
    { pos: start, path: [start] },
  ];
  const visited = new Set<string>([`${start[0]},${start[1]}`]);

  while (queue.length > 0) {
    const { pos, path } = queue.shift()!;
    const [r, c] = pos;
    if (r === end[0] && c === end[1]) return path;

    const jump = cells[r * cols + c];
    if (jump <= 0) continue;

    const nexts: Array<[number, number]> = [
      [r - jump, c],
      [r + jump, c],
      [r, c - jump],
      [r, c + jump],
    ];
    for (const [nr, nc] of nexts) {
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ pos: [nr, nc], path: [...path, [nr, nc]] });
    }
  }
  return null;
}

/** BFS shortest path for 4-Color Cycle Maze (0->1->2->3->0) */
function bfsColor4Maze(
  rows: number,
  cols: number,
  cells: number[],
  start: [number, number],
  end: [number, number]
): Array<[number, number]> | null {
  const queue: Array<{ pos: [number, number]; path: Array<[number, number]> }> = [
    { pos: start, path: [start] },
  ];
  const visited = new Set<string>([`${start[0]},${start[1]}`]);

  while (queue.length > 0) {
    const { pos, path } = queue.shift()!;
    const [r, c] = pos;
    if (r === end[0] && c === end[1]) return path;

    const curColor = cells[r * cols + c];
    const nextColor = (curColor + 1) % 4;
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (cells[nr * cols + nc] !== nextColor) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ pos: [nr, nc], path: [...path, [nr, nc]] });
    }
  }
  return null;
}

/** WPC Classic: Number Jump Maze (Rook Maze) — jump exact number of cells horizontally or vertically! */
function generateNumberJumpMaze(
  rng: SeededRNG,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  const size = difficulty === "hard" ? 6 : 5;
  const rows = size;
  const cols = size;
  const start: [number, number] = [0, 0];
  const end: [number, number] = [rows - 1, cols - 1];
  const targetMinJumps = difficulty === "easy" ? 5 : difficulty === "normal" ? 7 : 9;

  let bestCells: number[] | null = null;
  let bestPath: Array<[number, number]> | null = null;

  for (let attempt = 0; attempt < 350; attempt++) {
    const cells = Array.from({ length: rows * cols }, () => rng.int(1, size - 2));
    cells[(rows - 1) * cols + (cols - 1)] = 0; // Goal marker

    const shortest = bfsJumpMaze(rows, cols, cells, start, end);
    if (!shortest) continue;

    const jumps = shortest.length - 1;
    if (jumps >= targetMinJumps) {
      bestCells = cells;
      bestPath = shortest;
      break;
    }
    if (!bestPath || shortest.length > bestPath.length) {
      bestCells = cells;
      bestPath = shortest;
    }
  }

  // Fallback guaranteed solvable jump maze if random trials missed
  if (!bestCells || !bestPath) {
    bestCells = Array(rows * cols).fill(1);
    bestCells[rows * cols - 1] = 0;
    bestPath = bfsJumpMaze(rows, cols, bestCells, start, end)!;
  }

  const minSteps = bestPath.length - 1;
  const maxSteps = minSteps + 2;
  const pathDisplay = bestPath.map(([r, c]) => `(${r + 1},${c + 1})`).join("→");

  const payload: LogicMazeData = {
    type: "logic_maze",
    rows,
    cols,
    ruleKind: "number_jump",
    ruleDesc: txt`현재 칸에 적힌 숫자만큼 상하좌우 직선으로 정확히 점프해 도착점(G)에 도달하세요! (최단 ${minSteps}점프 · 최대 ${maxSteps}점프 제한)`,
    cells: bestCells,
    start,
    end,
    maxSteps,
    minSteps,
  };

  return {
    id: `maze_jump_${seed}`,
    type: "logic_maze",
    category: "grid",
    difficulty,
    title: txt`WPC 숫자 점프 미로 (${size}×${size})`,
    instruction: payload.ruleDesc,
    hint: txt`도착점(G)에서 거꾸로 역추적하면 훨씬 빠릅니다! 출발점에서 첫 점프는 (${bestPath[1][0] + 1}행 ${bestPath[1][1] + 1}열)로 이동하세요.`,
    payload,
    secret: {
      sampleAnswer: txt`${minSteps}점프 경로`,
      solutionText: txt`최단 경로 (${minSteps}점프): ${pathDisplay} (최대 ${maxSteps}점프 이내의 모든 유효 경로 정답 인정)`,
      canonical: bestPath,
    },
  };
}

/** Hardened 4-Color Cycle Maze (R -> G -> B -> Y -> R) with BFS guaranteeing NO easy shortcut! */
function generateColorCycle4Maze(
  rng: SeededRNG,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  const size = difficulty === "hard" ? 6 : 5;
  const rows = size;
  const cols = size;
  const start: [number, number] = [0, 0];
  const end: [number, number] = [rows - 1, cols - 1];
  const minRequiredSteps = difficulty === "easy" ? 9 : difficulty === "normal" ? 11 : 13;

  let bestCells: number[] | null = null;
  let bestPath: Array<[number, number]> | null = null;

  for (let attempt = 0; attempt < 250; attempt++) {
    // Carve a winding path first, then fill other cells carefully and verify true BFS shortest path!
    const visited = new Set<string>(["0,0"]);
    const carved: Array<[number, number]> = [[0, 0]];

    const carveDfs = (r: number, c: number): boolean => {
      if (r === end[0] && c === end[1]) return carved.length >= minRequiredSteps + 1;
      if (carved.length > minRequiredSteps + 5) return false;
      const dirs = rng.shuffle([
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]);
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const key = `${nr},${nc}`;
        if (visited.has(key)) continue;
        visited.add(key);
        carved.push([nr, nc]);
        if (carveDfs(nr, nc)) return true;
        carved.pop();
        visited.delete(key);
      }
      return false;
    };

    if (!carveDfs(0, 0)) continue;

    const cells = Array.from({ length: rows * cols }, () => rng.int(0, 3));
    carved.forEach(([r, c], idx) => {
      cells[r * cols + c] = idx % 4;
    });

    // CRITICAL: Check true BFS shortest path so random filler didn't create a cheap shortcut!
    const shortest = bfsColor4Maze(rows, cols, cells, start, end);
    if (!shortest) continue;

    if (shortest.length - 1 >= minRequiredSteps) {
      bestCells = cells;
      bestPath = shortest;
      break;
    }
    if (!bestPath || shortest.length > bestPath.length) {
      bestCells = cells;
      bestPath = shortest;
    }
  }

  if (!bestCells || !bestPath) {
    return generateNumberJumpMaze(rng, seed, difficulty);
  }

  const minSteps = bestPath.length - 1;
  const maxSteps = minSteps + 4;
  const pathDisplay = bestPath.map(([r, c]) => `(${r + 1},${c + 1})`).join("→");

  const payload: LogicMazeData = {
    type: "logic_maze",
    rows,
    cols,
    ruleKind: "color_cycle4",
    ruleDesc: txt`빨강(R) → 초록(G) → 파랑(B) → 노랑(Y) → 빨강(R) 4색 순서로만 이동해 도착점(G)에 도달하세요! (최단 ${minSteps}보)`,
    cells: bestCells,
    start,
    end,
    maxSteps,
    minSteps,
  };

  return {
    id: `maze_c4_${seed}`,
    type: "logic_maze",
    category: "grid",
    difficulty,
    title: txt`4색 순환 논리 미로 (${size}×${size})`,
    instruction: payload.ruleDesc,
    hint: txt`지름길 함정이 많습니다! 출발점(1,1) 다음 칸은 (${bestPath[1][0] + 1}행 ${bestPath[1][1] + 1}열) → (${bestPath[2][0] + 1}행 ${bestPath[2][1] + 1}열) 방향입니다.`,
    payload,
    secret: {
      sampleAnswer: txt`${minSteps}보 탈출`,
      solutionText: txt`예시 최단 경로 (${minSteps}보): ${pathDisplay}`,
      canonical: bestPath,
    },
  };
}

export function generateLogicMazePuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  // 65% WPC Number Jump Maze (high skill!), 35% Hardened 4-Color Cycle Maze
  if (rng.chance(0.65)) {
    return generateNumberJumpMaze(rng, seed, difficulty);
  }
  return generateColorCycle4Maze(rng, seed, difficulty);
}

export function verifyLogicMazePuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "logic_maze") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const path = submission.mazePath;
  if (!Array.isArray(path) || path.length < 2) {
    return { correct: false, reason: "출발점에서 도착점까지 경로를 완성해 주세요." };
  }
  const { rows, cols, ruleKind, cells, start, end, maxSteps } = puzzle.payload;

  if (path.length - 1 > maxSteps) {
    return { correct: false, reason: txt`최대 이동 제한(${maxSteps}회)을 초과했습니다.` };
  }

  const first = path[0];
  const last = path[path.length - 1];
  if (first[0] !== start[0] || first[1] !== start[1]) {
    return { correct: false, reason: "경로는 출발점(S)에서 시작해야 합니다." };
  }
  if (last[0] !== end[0] || last[1] !== end[1]) {
    return { correct: false, reason: "경로가 아직 도착점(G)에 도달하지 않았습니다." };
  }

  const visited = new Set<string>();
  for (let i = 0; i < path.length; i++) {
    const [r, c] = path[i];
    if (r < 0 || r >= rows || c < 0 || c >= cols) {
      return { correct: false, reason: "격자 범위를 벗어난 경로입니다." };
    }
    const key = `${r},${c}`;
    if (visited.has(key)) {
      return { correct: false, reason: "같은 칸을 두 번 지나갈 수 없습니다." };
    }
    visited.add(key);

    if (i > 0) {
      const [pr, pc] = path[i - 1];
      if (ruleKind === "number_jump") {
        const dist = cells[pr * cols + pc];
        const dr = Math.abs(r - pr);
        const dc = Math.abs(c - pc);
        const validJump = (dr === dist && dc === 0) || (dc === dist && dr === 0);
        if (!validJump) {
          return {
            correct: false,
            reason: txt`(${pr + 1},${pc + 1})에서는 상하좌우로 정확히 ${dist}칸 점프해야 합니다.`,
          };
        }
      } else {
        if (Math.abs(r - pr) + Math.abs(c - pc) !== 1) {
          return { correct: false, reason: "상하좌우로 인접한 칸으로만 이동할 수 있습니다." };
        }
        const prevColor = cells[pr * cols + pc];
        const curColor = cells[r * cols + c];
        if ((prevColor + 1) % 4 !== curColor) {
          return {
            correct: false,
            reason: txt`${i + 1}번째 칸에서 R→G→B→Y 4색 순환 규칙을 어겼습니다.`,
          };
        }
      }
    }
  }

  return {
    correct: true,
    normalizedDisplay: txt`${path.length - 1}${ruleKind === "number_jump" ? "점프" : "보"} 만에 탈출!`,
  };
}
