// Lantern Deep: five seeded mazes under a hill. Find the brass key, feed
// the lantern, and reach the dawn door. Wrong turns burn oil, the map
// remembers where you have been, and every run is timed and counted.

import { canMove, distancesFrom, farthestCell, generateMaze, makeRng, pickCells } from "./maze.js";
import { drawGame, drawMinimap } from "./render.js";
import {
  isSoundEnabled, playBump, playDark, playDawn, playKey, playLocked,
  playOil, playStep, setSoundEnabled,
} from "./audio.js";

const LEVELS = [
  { name: "The Shallow Dark", cols: 15, rows: 11, keys: 1, flasks: 3, oil: 100, braid: 0.10 },
  { name: "Roots and Echoes", cols: 19, rows: 13, keys: 1, flasks: 4, oil: 100, braid: 0.08 },
  { name: "The Brass Warren", cols: 23, rows: 15, keys: 2, flasks: 5, oil: 105, braid: 0.07 },
  { name: "Where Maps Drown", cols: 27, rows: 17, keys: 2, flasks: 6, oil: 110, braid: 0.06 },
  { name: "The Dawn Door", cols: 31, rows: 19, keys: 3, flasks: 7, oil: 115, braid: 0.05 },
];

const OIL_PER_STEP = 0.55;
const OIL_PER_SECOND = 0.22;
const OIL_FLASK = 34;
const MOVE_MS = 130;

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const minimapCtx = document.getElementById("minimap").getContext("2d");
const els = {
  levelName: document.getElementById("level-name"),
  time: document.getElementById("time"),
  steps: document.getElementById("steps"),
  keys: document.getElementById("keys"),
  oilBar: document.getElementById("oil-bar"),
  message: document.getElementById("message"),
  bestTime: document.getElementById("best-time"),
  objective: document.getElementById("objective-text"),
  overlay: document.getElementById("overlay"),
  overlayTitle: document.getElementById("overlay-title"),
  overlayBody: document.getElementById("overlay-body"),
  overlayStats: document.getElementById("overlay-stats"),
  overlayButton: document.getElementById("overlay-button"),
  soundButton: document.getElementById("sound-button"),
  restartButton: document.getElementById("restart-button"),
};

const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");
const baseSeed = Number(params.get("seed") || 20261213) >>> 0;

let state = null;
let levelIndex = 0;
let totalTime = 0;
let totalSteps = 0;
let running = false;
let moveAnim = null;
let lastFrame = performance.now();
let layout = { cell: 32, originX: 0, originY: 0 };

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}

function buildLevel(index) {
  const spec = LEVELS[index];
  const seed = (baseSeed + index * 7919) >>> 0;
  const maze = generateMaze(spec.cols, spec.rows, seed, spec.braid);
  const dist = distancesFrom(maze, 0, 0);
  const door = farthestCell(maze, dist);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const taken = new Set([0, door.y * spec.cols + door.x]);
  const keyCells = pickCells(
    maze, dist, spec.keys,
    Math.floor(door.distance * 0.35), Math.floor(door.distance * 0.85),
    rng, taken,
  );
  const flaskCells = pickCells(
    maze, dist, spec.flasks,
    Math.floor(door.distance * 0.18), door.distance,
    rng, taken,
  );
  return {
    spec,
    maze,
    door: { x: door.x, y: door.y },
    keys: keyCells.map((cell) => ({ ...cell, taken: false })),
    flasks: flaskCells.map((cell) => ({ ...cell, taken: false })),
    keysHeld: 0,
    keysNeeded: spec.keys,
    player: { x: 0, y: 0 },
    renderX: 0,
    renderY: 0,
    facing: { x: 1, y: 0 },
    explored: new Uint8Array(spec.cols * spec.rows),
    trail: [{ x: 0, y: 0 }],
    oil: spec.oil,
    oilMax: spec.oil,
    steps: 0,
    elapsed: 0,
    finished: false,
  };
}

function revealAround(x, y, radius) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius + 1) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= state.maze.cols || ny >= state.maze.rows) continue;
      state.explored[ny * state.maze.cols + nx] = 1;
    }
  }
}

function say(text) {
  els.message.textContent = text;
}

function updateHud() {
  els.levelName.textContent = `Level ${levelIndex + 1} · ${state.spec.name}`;
  els.time.textContent = formatTime(state.elapsed);
  els.steps.textContent = String(state.steps);
  els.keys.textContent = `${state.keysHeld} / ${state.keysNeeded}`;
  const fraction = Math.max(0, state.oil / state.oilMax);
  els.oilBar.style.width = `${fraction * 100}%`;
  els.oilBar.classList.toggle("low", fraction < 0.28);
  els.objective.textContent = state.keysHeld >= state.keysNeeded
    ? "The dawn door is open. Follow the teal glow on your map — and mind the oil."
    : `Find ${state.keysNeeded - state.keysHeld} more brass key${state.keysNeeded - state.keysHeld === 1 ? "" : "s"}, then reach the dawn door before your lantern dies.`;
}

function showOverlay({ title, body, stats = [], button }) {
  els.overlayTitle.textContent = title;
  els.overlayBody.textContent = body;
  els.overlayStats.innerHTML = stats
    .map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`)
    .join("");
  els.overlayButton.textContent = button;
  els.overlay.classList.remove("hidden");
}

function hideOverlay() {
  els.overlay.classList.add("hidden");
}

function startLevel(index, announce = true) {
  levelIndex = index;
  state = buildLevel(index);
  moveAnim = null;
  revealAround(0, 0, 3);
  updateHud();
  if (announce) say(`Level ${index + 1}: ${state.spec.name}. The lantern is lit.`);
}

function startRun() {
  totalTime = 0;
  totalSteps = 0;
  startLevel(0, false);
  running = true;
  hideOverlay();
  say("Find the brass key. The map fills in as you go.");
}

function endLevel(won) {
  running = false;
  state.finished = true;
  totalTime += state.elapsed;
  totalSteps += state.steps;
  if (!won) {
    playDark();
    showOverlay({
      title: "The lantern dies",
      body: "Darkness, complete and patient. But the map remembers, and so do you — the same maze waits, and this time you know where the wrong turns live.",
      stats: [
        ["Level", `${levelIndex + 1} · ${state.spec.name}`],
        ["Time", formatTime(state.elapsed)],
        ["Steps", String(state.steps)],
      ],
      button: "Relight and retry",
    });
    els.overlayButton.onclick = () => {
      startLevel(levelIndex);
      running = true;
      hideOverlay();
    };
    return;
  }
  playDawn();
  const last = levelIndex === LEVELS.length - 1;
  if (last) {
    const best = Number(localStorage.getItem("lantern-deep-best") || 0);
    if (!best || totalTime < best) localStorage.setItem("lantern-deep-best", String(totalTime));
    showOverlay({
      title: "Dawn, at last",
      body: "The door opens on wet grass and first light. Five mazes, one lantern, and a map you drew with your own footsteps. The deep keeps its dark; you keep the morning.",
      stats: [
        ["Total time", formatTime(totalTime)],
        ["Total steps", String(totalSteps)],
        ["Best run", formatTime(Math.min(best || totalTime, totalTime))],
      ],
      button: "Descend again",
    });
    els.overlayButton.onclick = startRun;
  } else {
    showOverlay({
      title: "Through the dawn door",
      body: `Level ${levelIndex + 1} cleared with ${Math.ceil(state.oil)} oil to spare. Below, the corridors tighten and the keys multiply.`,
      stats: [
        ["Time", formatTime(state.elapsed)],
        ["Steps", String(state.steps)],
        ["Oil left", `${Math.ceil(state.oil)}`],
      ],
      button: `Descend to level ${levelIndex + 2}`,
    });
    els.overlayButton.onclick = () => {
      startLevel(levelIndex + 1);
      running = true;
      hideOverlay();
    };
  }
}

function collectAt(x, y) {
  for (const key of state.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      state.keysHeld++;
      playKey();
      say(state.keysHeld >= state.keysNeeded
        ? "The last key turns somewhere in the dark. The dawn door is open."
        : `Brass key ${state.keysHeld} of ${state.keysNeeded}. It is warm from nobody's hand.`);
    }
  }
  for (const flask of state.flasks) {
    if (!flask.taken && flask.x === x && flask.y === y) {
      flask.taken = true;
      state.oil = Math.min(state.oilMax, state.oil + OIL_FLASK);
      playOil();
      say("Oil flask. The flame stands up straighter.");
    }
  }
}

function tryMove(dx, dy) {
  if (!running || moveAnim || state.finished) return;
  state.facing = { x: dx, y: dy };
  if (!canMove(state.maze, state.player.x, state.player.y, dx, dy)) {
    playBump();
    say("Stone. The wall does not negotiate.");
    return;
  }
  const from = { ...state.player };
  const to = { x: from.x + dx, y: from.y + dy };
  moveAnim = { from, to, start: performance.now() };
  state.player = to;
  state.steps++;
  state.oil -= OIL_PER_STEP;
  state.trail.push({ ...to });
  if (state.trail.length > 400) state.trail.shift();
  revealAround(to.x, to.y, 3);
  playStep();
  collectAt(to.x, to.y);
  if (to.x === state.door.x && to.y === state.door.y) {
    if (state.keysHeld >= state.keysNeeded) {
      updateHud();
      endLevel(true);
      return;
    }
    playLocked();
    say("The dawn door is locked. It wants every brass key first.");
  }
  if (state.oil <= 0) {
    state.oil = 0;
    updateHud();
    endLevel(false);
    return;
  }
  updateHud();
}

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

window.addEventListener("keydown", (event) => {
  if (event.code === "KeyM") {
    toggleSound();
    return;
  }
  if (event.code === "KeyR" && running) {
    startLevel(levelIndex);
    say("Back to the top of the stairs. Same maze, fresh lantern.");
    return;
  }
  const dir = KEY_DIRS[event.code];
  if (dir) {
    event.preventDefault();
    tryMove(dir[0], dir[1]);
  }
});

canvas.addEventListener("pointerdown", (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  const cellX = Math.floor((px - layout.originX) / layout.cell);
  const cellY = Math.floor((py - layout.originY) / layout.cell);
  const dx = cellX - state.player.x;
  const dy = cellY - state.player.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) tryMove(dx, dy);
  else if (dx !== 0 || dy !== 0) {
    if (Math.abs(dx) >= Math.abs(dy)) tryMove(Math.sign(dx), 0);
    else tryMove(0, Math.sign(dy));
  }
});

let touchStart = null;
canvas.addEventListener("touchstart", (event) => {
  touchStart = event.changedTouches[0];
}, { passive: true });
canvas.addEventListener("touchend", (event) => {
  if (!touchStart) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.clientX;
  const dy = touch.clientY - touchStart.clientY;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) >= Math.abs(dy)) tryMove(Math.sign(dx), 0);
  else tryMove(0, Math.sign(dy));
}, { passive: true });

function toggleSound() {
  setSoundEnabled(!isSoundEnabled());
  els.soundButton.textContent = isSoundEnabled() ? "Sound on" : "Sound off";
  els.soundButton.setAttribute("aria-pressed", String(isSoundEnabled()));
}

els.soundButton.addEventListener("click", toggleSound);
els.restartButton.addEventListener("click", () => {
  if (!state) return;
  startLevel(levelIndex);
  running = true;
  hideOverlay();
  say("Back to the top of the stairs. Same maze, fresh lantern.");
});
els.overlayButton.onclick = startRun;

function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (running && !state.finished) {
    state.elapsed += dt;
    state.oil -= OIL_PER_SECOND * dt;
    if (state.oil <= 0) {
      state.oil = 0;
      endLevel(false);
    }
    els.time.textContent = formatTime(state.elapsed);
    const fraction = Math.max(0, state.oil / state.oilMax);
    els.oilBar.style.width = `${fraction * 100}%`;
    els.oilBar.classList.toggle("low", fraction < 0.28);
  }
  if (moveAnim) {
    const t = Math.min(1, (now - moveAnim.start) / MOVE_MS);
    const ease = 1 - (1 - t) * (1 - t);
    state.renderX = moveAnim.from.x + (moveAnim.to.x - moveAnim.from.x) * ease;
    state.renderY = moveAnim.from.y + (moveAnim.to.y - moveAnim.from.y) * ease;
    if (t >= 1) moveAnim = null;
  } else if (state) {
    state.renderX = state.player.x;
    state.renderY = state.player.y;
  }
  if (state) {
    layout = drawGame(ctx, state, now);
    drawMinimap(minimapCtx, state, now);
  }
  requestAnimationFrame(frame);
}

// Screenshot states: deterministic, mid-game moments the maker can capture
// exactly as a player would see them (?shot=play&seed=1 and friends).
function applyShotMode() {
  if (!shotMode) return;
  if (shotMode === "start") {
    startLevel(0, false);
    return;
  }
  if (shotMode === "play") {
    startLevel(2, false);
    running = true;
    hideOverlay();
    // Walk a plausible route: reveal a swathe, spend some oil, hold a key.
    const dist = distancesFrom(state.maze, 0, 0);
    const route = [];
    let cell = state.door.y * state.maze.cols + state.door.x;
    while (cell !== 0) {
      route.push(cell);
      const cx = cell % state.maze.cols;
      const cy = (cell / state.maze.cols) | 0;
      const step = [[0, -1], [1, 0], [0, 1], [-1, 0]]
        .map(([dx, dy]) => (cy + dy) * state.maze.cols + (cx + dx))
        .find((next) => dist[next] === dist[cell] - 1);
      cell = step;
    }
    route.reverse();
    const walked = route.slice(0, Math.floor(route.length * 0.55));
    for (const stepCell of walked) {
      const x = stepCell % state.maze.cols;
      const y = (stepCell / state.maze.cols) | 0;
      state.trail.push({ x, y });
      revealAround(x, y, 3);
    }
    const here = walked[walked.length - 1];
    state.player = { x: here % state.maze.cols, y: (here / state.maze.cols) | 0 };
    state.renderX = state.player.x;
    state.renderY = state.player.y;
    state.facing = { x: 1, y: 0 };
    state.steps = walked.length + 14;
    state.elapsed = 96.4;
    state.oil = 58;
    state.keysHeld = 1;
    if (state.keys[0]) state.keys[0].taken = true;
    revealAround(state.door.x, state.door.y, 2);
    say("One key down. The map is filling in — the dawn door glows teal.");
    updateHud();
    return;
  }
  if (shotMode === "end") {
    startLevel(4, false);
    running = false;
    hideOverlay();
    state.explored.fill(1);
    state.player = { ...state.door };
    state.renderX = state.door.x;
    state.renderY = state.door.y;
    state.keysHeld = state.keysNeeded;
    state.keys.forEach((key) => { key.taken = true; });
    state.steps = 214;
    state.elapsed = 187.2;
    state.oil = 41;
    totalTime = 612.8;
    totalSteps = 689;
    updateHud();
    showOverlay({
      title: "Dawn, at last",
      body: "The door opens on wet grass and first light. Five mazes, one lantern, and a map you drew with your own footsteps. The deep keeps its dark; you keep the morning.",
      stats: [
        ["Total time", formatTime(totalTime)],
        ["Total steps", String(totalSteps)],
        ["Oil left", "41"],
      ],
      button: "Descend again",
    });
  }
}

startLevel(0, false);
applyShotMode();
const best = Number(localStorage.getItem("lantern-deep-best") || 0);
if (best) els.bestTime.textContent = `Best full run: ${formatTime(best)}`;
requestAnimationFrame(frame);
