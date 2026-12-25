import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  MemoryMazeData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

function bfsMemoryMaze(
  rows: number,
  cols: number,
  walls: boolean[],
  start: [number, number],
  end: [number, number]
): Array<[number, number]> | null {
  const queue: Array<{ pos: [number, number]; path: Array<[number, number]> }> = [
    { pos: start, path: [start] },
  ];
  const visited = new Set<string>([`${start[0]},${start[1]}`]);
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (queue.length > 0) {
    const { pos, path } = queue.shift()!;
    const [r, c] = pos;
    if (r === end[0] && c === end[1]) return path;

    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (walls[nr * cols + nc]) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ pos: [nr, nc], path: [...path, [nr, nc]] });
    }
  }
  return null;
}

export function generateMemoryMazePuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const size = difficulty === "hard" ? 6 : 5;
  const rows = size;
  const cols = size;
  const start: [number, number] = [0, 0];
  const end: [number, number] = [rows - 1, cols - 1];
  const wallRatio = difficulty === "easy" ? 0.3 : difficulty === "normal" ? 0.36 : 0.4;
  const minWanted = difficulty === "easy" ? 8 : difficulty === "normal" ? 10 : 12;
  const memorizeSec = difficulty === "easy" ? 6 : difficulty === "normal" ? 5 : 4;

  let bestWalls: boolean[] = Array(rows * cols).fill(false);
  let bestPath: Array<[number, number]> | null = null;

  for (let attempt = 0; attempt < 250; attempt++) {
    const walls = Array.from({ length: rows * cols }, () => rng.chance(wallRatio));
    walls[0] = false;
    walls[rows * cols - 1] = false;
    const shortest = bfsMemoryMaze(rows, cols, walls, start, end);
    if (!shortest) continue;

    if (shortest.length - 1 >= minWanted) {
      bestWalls = walls;
      bestPath = shortest;
      break;
    }
    if (!bestPath || shortest.length > bestPath.length) {
      bestWalls = walls;
      bestPath = shortest;
    }
  }

  if (!bestPath) {
    bestWalls = Array(rows * cols).fill(false);
    bestPath = bfsMemoryMaze(rows, cols, bestWalls, start, end)!;
  }

  const minSteps = bestPath.length - 1;
  const payload: MemoryMazeData = {
    type: "memory_maze",
    rows,
    cols,
    walls: bestWalls,
    start,
    end,
    memorizeSec,
    minSteps,
  };

  return {
    id: `mem_maze_${seed}`,
    type: "memory_maze",
    category: "grid",
    difficulty,
    title: txt`기억의 미로 (${size}×${size} · ${memorizeSec}초 암기)`,
    instruction: txt`${memorizeSec}초 동안 벽(■) 위치를 암기한 뒤, 벽이 사라지면 출발점(S)에서 도착점(G)까지 벽을 피해 탈출하세요! (벽 충돌 시 해당 벽 노출 + 1.5초 경직)`,
    hint: txt`최단 탈출 거리는 ${minSteps}보입니다. 출발점에서 첫 2칸은 (${bestPath[1][0] + 1},${bestPath[1][1] + 1}) → (${bestPath[2][0] + 1},${bestPath[2][1] + 1}) 방향이 안전합니다!`,
    payload,
    secret: {
      sampleAnswer: txt`${minSteps}보 안전 경로`,
      solutionText: txt`최단 안전 경로 (${minSteps}보): ${bestPath.map(([r, c]) => `(${r + 1},${c + 1})`).join("→")}`,
      canonical: bestPath,
    },
  };
}

export function verifyMemoryMazePuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "memory_maze") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const path = submission.mazePath;
  if (!Array.isArray(path) || path.length < 2) {
    return { correct: false, reason: "출발점에서 도착점까지 안전 경로를 완성해 주세요." };
  }
  const { rows, cols, walls, start, end } = puzzle.payload;

  if (path[0][0] !== start[0] || path[0][1] !== start[1]) {
    return { correct: false, reason: "출발점(S)에서 시작해야 합니다." };
  }
  const last = path[path.length - 1];
  if (last[0] !== end[0] || last[1] !== end[1]) {
    return { correct: false, reason: "도착점(G)에 도달해야 합니다." };
  }

  if (path.length > rows * cols) {
    return { correct: false, reason: "경로가 너무 깁니다. 같은 칸을 중복 방문하지 않고 이동하세요." };
  }
  const seen = new Set<string>();
  for (let i = 0; i < path.length; i++) {
    const [r, c] = path[i];
    if (r < 0 || r >= rows || c < 0 || c >= cols) {
      return { correct: false, reason: "격자 범위를 벗어났습니다." };
    }
    const key = `${r},${c}`;
    if (seen.has(key)) {
      return { correct: false, reason: "같은 칸을 중복 방문할 수 없습니다." };
    }
    seen.add(key);
    if (walls[r * cols + c]) {
      return { correct: false, reason: txt`(${r + 1},${c + 1})은 숨겨진 벽입니다!` };
    }
    if (i > 0) {
      const [pr, pc] = path[i - 1];
      if (Math.abs(r - pr) + Math.abs(c - pc) !== 1) {
        return { correct: false, reason: "상하좌우 인접 칸으로만 이동할 수 있습니다." };
      }
    }
  }

  return { correct: true, normalizedDisplay: txt`${path.length - 1}보로 기억의 미로 탈출!` };
}
