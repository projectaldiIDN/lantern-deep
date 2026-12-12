// Canvas rendering for Lantern Deep: stone walls lit by a flickering
// lantern, darkness beyond its reach, and a minimap that fills as you go.

import { WALL } from "./maze.js";

const PALETTE = {
  floor: "#1a2038",
  floorAlt: "#171d33",
  wallTop: "#3d4a82",
  wallFace: "#2a3358",
  wallEdge: "#57649c",
  explored: "#232c52",
  door: "#7ee0c3",
  key: "#ffd23e",
  oil: "#ff8a3d",
  flame: "#ffb340",
};

export function cellSizeFor(canvas, maze) {
  return Math.min(canvas.width / maze.cols, canvas.height / maze.rows);
}

function drawFloor(ctx, maze, cell, originX, originY) {
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
      ctx.fillRect(originX + x * cell, originY + y * cell, cell + 1, cell + 1);
    }
  }
}

// Walls drawn as raised stone: a lit top edge, a darker face beneath it.
function drawWalls(ctx, maze, cell, originX, originY) {
  const thick = Math.max(3, cell * 0.16);
  ctx.lineCap = "square";
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[y * maze.cols + x];
      const px = originX + x * cell;
      const py = originY + y * cell;
      const segments = [];
      if (walls & WALL.north) segments.push([px, py, px + cell, py]);
      if (walls & WALL.west) segments.push([px, py, px, py + cell]);
      if (y === maze.rows - 1 && (walls & WALL.south)) segments.push([px, py + cell, px + cell, py + cell]);
      if (x === maze.cols - 1 && (walls & WALL.east)) segments.push([px + cell, py, px + cell, py + cell]);
      for (const [x1, y1, x2, y2] of segments) {
        ctx.strokeStyle = PALETTE.wallFace;
        ctx.lineWidth = thick + 3;
        ctx.beginPath(); ctx.moveTo(x1, y1 + 2); ctx.lineTo(x2, y2 + 2); ctx.stroke();
        ctx.strokeStyle = PALETTE.wallTop;
        ctx.lineWidth = thick;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = PALETTE.wallEdge;
        ctx.lineWidth = Math.max(1, thick * 0.28);
        ctx.beginPath(); ctx.moveTo(x1, y1 - thick * 0.28); ctx.lineTo(x2, y2 - thick * 0.28); ctx.stroke();
      }
    }
  }
}

function drawDoor(ctx, cx, cy, cell, unlocked, pulse) {
  const w = cell * 0.62;
  const h = cell * 0.82;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * (1.1 + pulse * 0.25));
  glow.addColorStop(0, unlocked ? "rgba(126,224,195,.75)" : "rgba(126,224,195,.28)");
  glow.addColorStop(1, "rgba(126,224,195,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 1.4, cy - cell * 1.4, cell * 2.8, cell * 2.8);
  ctx.fillStyle = unlocked ? "#c9fff0" : "#274b44";
  ctx.strokeStyle = PALETTE.door;
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h / 6);
  ctx.quadraticCurveTo(cx, cy - h / 2 - cell * 0.18, cx + w / 2, cy - h / 6);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!unlocked) {
    ctx.strokeStyle = PALETTE.key;
    ctx.lineWidth = Math.max(2, cell * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy - cell * 0.05, cell * 0.13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy + cell * 0.08);
    ctx.lineTo(cx, cy + cell * 0.3);
    ctx.stroke();
  }
}

function drawKey(ctx, cx, cy, cell, bob) {
  const y = cy + bob;
  ctx.strokeStyle = PALETTE.key;
  ctx.lineWidth = Math.max(2.5, cell * 0.1);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx - cell * 0.16, y, cell * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(cx + cell * 0.34, y);
  ctx.moveTo(cx + cell * 0.22, y);
  ctx.lineTo(cx + cell * 0.22, y + cell * 0.16);
  ctx.moveTo(cx + cell * 0.34, y);
  ctx.lineTo(cx + cell * 0.34, y + cell * 0.2);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,210,62,.25)";
  ctx.beginPath();
  ctx.arc(cx, y, cell * 0.42, 0, Math.PI * 2);
  ctx.fill();
}

function drawOilFlask(ctx, cx, cy, cell, bob) {
  const y = cy + bob;
  ctx.fillStyle = "rgba(255,138,61,.22)";
  ctx.beginPath();
  ctx.arc(cx, y, cell * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.oil;
  ctx.beginPath();
  ctx.moveTo(cx, y - cell * 0.3);
  ctx.quadraticCurveTo(cx + cell * 0.24, y + cell * 0.05, cx + cell * 0.18, y + cell * 0.22);
  ctx.quadraticCurveTo(cx, y + cell * 0.34, cx - cell * 0.18, y + cell * 0.22);
  ctx.quadraticCurveTo(cx - cell * 0.24, y + cell * 0.05, cx, y - cell * 0.3);
  ctx.fill();
  ctx.fillStyle = "#ffe3b3";
  ctx.beginPath();
  ctx.arc(cx - cell * 0.05, y + cell * 0.08, cell * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, cx, cy, cell, facing, flicker) {
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 2.6);
  glow.addColorStop(0, "rgba(255,205,110,.5)");
  glow.addColorStop(0.45, "rgba(255,179,64,.18)");
  glow.addColorStop(1, "rgba(255,179,64,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2.6, cy - cell * 2.6, cell * 5.2, cell * 5.2);

  // Cloaked lantern-bearer: a teal hood, a warm face, the lantern ahead.
  ctx.fillStyle = "#1f6f6b";
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.34);
  ctx.quadraticCurveTo(cx + cell * 0.3, cy - cell * 0.05, cx + cell * 0.26, cy + cell * 0.36);
  ctx.lineTo(cx - cell * 0.26, cy + cell * 0.36);
  ctx.quadraticCurveTo(cx - cell * 0.3, cy - cell * 0.05, cx, cy - cell * 0.34);
  ctx.fill();
  ctx.fillStyle = "#f2c894";
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.1, cell * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#123f3d";
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.16, cell * 0.17, Math.PI, Math.PI * 2);
  ctx.fill();

  const lx = cx + facing.x * cell * 0.34;
  const ly = cy + facing.y * cell * 0.2 + cell * 0.12;
  const flameR = cell * (0.11 + flicker * 0.025);
  ctx.strokeStyle = "#8a5a1d";
  ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.strokeRect(lx - cell * 0.13, ly - cell * 0.17, cell * 0.26, cell * 0.34);
  const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, flameR * 2.4);
  flame.addColorStop(0, "#fff6d8");
  flame.addColorStop(0.5, PALETTE.flame);
  flame.addColorStop(1, "rgba(255,140,40,0)");
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.arc(lx, ly, flameR * 2.2, 0, Math.PI * 2);
  ctx.fill();
}

// Darkness everywhere the lantern cannot reach; explored corridors stay
// dimly remembered, so the maze reads as a place you are learning.
function drawDarkness(ctx, canvas, maze, cell, originX, originY, playerPx, radiusCells, explored) {
  const dark = document.createElement("canvas");
  dark.width = canvas.width;
  dark.height = canvas.height;
  const dctx = dark.getContext("2d");
  dctx.fillStyle = "rgba(3,4,10,.96)";
  dctx.fillRect(0, 0, dark.width, dark.height);
  dctx.globalCompositeOperation = "destination-out";
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored[y * maze.cols + x]) continue;
      const cx = originX + (x + 0.5) * cell;
      const cy = originY + (y + 0.5) * cell;
      const memory = dctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.85);
      memory.addColorStop(0, "rgba(0,0,0,.66)");
      memory.addColorStop(1, "rgba(0,0,0,0)");
      dctx.fillStyle = memory;
      dctx.fillRect(cx - cell, cy - cell, cell * 2, cell * 2);
    }
  }
  const radius = radiusCells * cell;
  const light = dctx.createRadialGradient(playerPx.x, playerPx.y, cell * 0.4, playerPx.x, playerPx.y, radius);
  light.addColorStop(0, "rgba(0,0,0,1)");
  light.addColorStop(0.62, "rgba(0,0,0,.92)");
  light.addColorStop(1, "rgba(0,0,0,0)");
  dctx.fillStyle = light;
  dctx.fillRect(playerPx.x - radius, playerPx.y - radius, radius * 2, radius * 2);
  ctx.drawImage(dark, 0, 0);
}

export function drawGame(ctx, state, now) {
  const { canvas } = ctx;
  const maze = state.maze;
  const cell = cellSizeFor(canvas, maze);
  const originX = (canvas.width - cell * maze.cols) / 2;
  const originY = (canvas.height - cell * maze.rows) / 2;
  const pulse = (Math.sin(now / 420) + 1) / 2;
  const bob = Math.sin(now / 380) * cell * 0.045;
  const flicker = Math.sin(now / 90) * 0.5 + Math.sin(now / 37) * 0.5;

  ctx.fillStyle = "#070912";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawFloor(ctx, maze, cell, originX, originY);

  // A faint trail of where the lantern has been.
  ctx.fillStyle = "rgba(255,179,64,.10)";
  for (const step of state.trail) {
    ctx.beginPath();
    ctx.arc(originX + (step.x + 0.5) * cell, originY + (step.y + 0.5) * cell, cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  const doorCx = originX + (state.door.x + 0.5) * cell;
  const doorCy = originY + (state.door.y + 0.5) * cell;
  drawDoor(ctx, doorCx, doorCy, cell, state.keysHeld >= state.keysNeeded, pulse);
  for (const key of state.keys) {
    if (!key.taken) drawKey(ctx, originX + (key.x + 0.5) * cell, originY + (key.y + 0.5) * cell, cell, bob);
  }
  for (const flask of state.flasks) {
    if (!flask.taken) drawOilFlask(ctx, originX + (flask.x + 0.5) * cell, originY + (flask.y + 0.5) * cell, cell, -bob);
  }
  drawWalls(ctx, maze, cell, originX, originY);

  const playerPx = {
    x: originX + (state.renderX + 0.5) * cell,
    y: originY + (state.renderY + 0.5) * cell,
  };
  drawPlayer(ctx, playerPx.x, playerPx.y, cell, state.facing, flicker);

  const oilFraction = state.oil / state.oilMax;
  const radiusCells = 2.7 + oilFraction * 2.6;
  drawDarkness(ctx, canvas, maze, cell, originX, originY, playerPx, radiusCells, state.explored);

  // The door's glow and the key's glint stay findable through the dark:
  // a way out worth finding, never fully hidden.
  if (state.explored[state.door.y * maze.cols + state.door.x]) {
    drawDoor(ctx, doorCx, doorCy, cell, state.keysHeld >= state.keysNeeded, pulse);
  }
  return { cell, originX, originY };
}

export function drawMinimap(ctx, state, now) {
  const { canvas } = ctx;
  const maze = state.maze;
  const cell = Math.min(canvas.width / maze.cols, canvas.height / maze.rows);
  const originX = (canvas.width - cell * maze.cols) / 2;
  const originY = (canvas.height - cell * maze.rows) / 2;
  ctx.fillStyle = "#0a0d1c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored[y * maze.cols + x]) continue;
      ctx.fillStyle = PALETTE.explored;
      ctx.fillRect(originX + x * cell, originY + y * cell, cell, cell);
    }
  }
  ctx.strokeStyle = "#8fa0d8";
  ctx.lineWidth = Math.max(1, cell * 0.14);
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored[y * maze.cols + x]) continue;
      const walls = maze.walls[y * maze.cols + x];
      const px = originX + x * cell;
      const py = originY + y * cell;
      if (walls & WALL.north) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & WALL.west) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (walls & WALL.south) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (walls & WALL.east) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  const mark = (pos, color, radius) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(originX + (pos.x + 0.5) * cell, originY + (pos.y + 0.5) * cell, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  if (state.explored[state.door.y * maze.cols + state.door.x]) {
    mark(state.door, PALETTE.door, Math.max(3, cell * 0.34));
  }
  for (const key of state.keys) {
    if (!key.taken && state.explored[key.y * maze.cols + key.x]) mark(key, PALETTE.key, Math.max(2.5, cell * 0.26));
  }
  for (const flask of state.flasks) {
    if (!flask.taken && state.explored[flask.y * maze.cols + flask.x]) mark(flask, PALETTE.oil, Math.max(2, cell * 0.22));
  }
  const pulse = 1 + Math.sin(now / 300) * 0.18;
  mark({ x: state.renderX, y: state.renderY }, PALETTE.flame, Math.max(3.5, cell * 0.36) * pulse);
}
