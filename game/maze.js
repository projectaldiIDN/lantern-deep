// Maze generation for Lantern Deep: seeded, so a level is the same every run
// and screenshots can name the exact maze they show.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 100000) / 100000;
  };
}

const DIRS = [
  { dx: 0, dy: -1, wall: 1, opposite: 4 },
  { dx: 1, dy: 0, wall: 2, opposite: 8 },
  { dx: 0, dy: 1, wall: 4, opposite: 1 },
  { dx: -1, dy: 0, wall: 8, opposite: 2 },
];

export const WALL = { north: 1, east: 2, south: 4, west: 8 };

// Recursive-backtracker maze, then a few walls knocked through ("braiding")
// so the deep has loops: a wrong turn can cost oil, but rarely traps you.
export function generateMaze(cols, rows, seed, braidChance) {
  const rng = makeRng(seed);
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [0];
  visited[0] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const cx = cell % cols;
    const cy = (cell / cols) | 0;
    const options = [];
    for (const dir of DIRS) {
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[ny * cols + nx]) options.push({ dir, next: ny * cols + nx });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = options[(rng() * options.length) | 0];
    walls[cell] &= ~dir.wall;
    walls[next] &= ~dir.opposite;
    visited[next] = 1;
    stack.push(next);
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (rng() > braidChance) continue;
      const cell = y * cols + x;
      const closed = DIRS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[cell] & dir.wall);
      });
      if (closed.length === 0) continue;
      const dir = closed[(rng() * closed.length) | 0];
      walls[cell] &= ~dir.wall;
      walls[(y + dir.dy) * cols + (x + dir.dx)] &= ~dir.opposite;
    }
  }
  return { cols, rows, walls };
}

export function canMove(maze, x, y, dx, dy) {
  const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
  if (!dir) return false;
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return false;
  return (maze.walls[y * maze.cols + x] & dir.wall) === 0;
}

// Breadth-first distances from a cell: used to place the door far away,
// the key off the direct route, and oil where a lost player will need it.
export function distancesFrom(maze, startX, startY) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [startY * maze.cols + startX];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const cx = cell % maze.cols;
    const cy = (cell / maze.cols) | 0;
    for (const dir of DIRS) {
      if (maze.walls[cell] & dir.wall) continue;
      const next = (cy + dir.dy) * maze.cols + (cx + dir.dx);
      if (dist[next] === -1) {
        dist[next] = dist[cell] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

export function farthestCell(maze, dist) {
  let best = 0;
  for (let i = 1; i < dist.length; i++) {
    if (dist[i] > dist[best]) best = i;
  }
  return { x: best % maze.cols, y: (best / maze.cols) | 0, distance: dist[best] };
}

// Pick spread-out cells in a distance band, for keys and oil flasks.
export function pickCells(maze, dist, count, minDist, maxDist, rng, taken) {
  const candidates = [];
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] >= minDist && dist[i] <= maxDist && !taken.has(i)) candidates.push(i);
  }
  const picked = [];
  while (picked.length < count && candidates.length > 0) {
    const index = (rng() * candidates.length) | 0;
    const cell = candidates.splice(index, 1)[0];
    picked.push({ x: cell % maze.cols, y: (cell / maze.cols) | 0 });
    taken.add(cell);
  }
  return picked;
}
