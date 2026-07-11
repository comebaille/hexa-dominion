import {
  FACTIONS,
  MAP_RADIUS,
  TERRAIN_TYPES,
  cellKey,
  getNeighborKeys,
} from "../data/map.js";

const TILE_WIDTH = 65;
const TILE_HEIGHT = 89;
const STEP_X = 49;
const STEP_Y = 28;
const OCEAN_RADIUS = MAP_RADIUS + 1;

function createBoardCoordinates(radius) {
  const coordinates = [];
  for (let q = -radius; q <= radius; q += 1) {
    const rMin = Math.max(-radius, -q - radius);
    const rMax = Math.min(radius, -q + radius);
    for (let r = rMin; r <= rMax; r += 1) coordinates.push({ q, r, key: cellKey(q, r) });
  }
  return coordinates;
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersects = ((yi > point.y) !== (yj > point.y))
      && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export class Renderer {
  constructor(canvas, assets, onCellTap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true });
    this.assets = assets;
    this.onCellTap = onCellTap;
    this.state = null;
    this.width = 1;
    this.height = 1;
    this.scale = 1;
    this.baseX = 0;
    this.baseY = 0;
    this.hitAreas = [];
    this.effect = null;
    this.pointerStart = null;
    this.boardCoordinates = createBoardCoordinates(OCEAN_RADIUS);
    this.lastFrame = 0;
    this.animationFrame = 0;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this._bindPointerEvents();
    this._loop = this._loop.bind(this);
    this.animationFrame = requestAnimationFrame(this._loop);
  }

  setState(state, event = { type: "update" }) {
    this.state = state;
    const now = performance.now();

    if (event.type === "battle") {
      this.effect = {
        type: "battle",
        sourceId: event.sourceId,
        targetId: event.targetId,
        victory: event.victory,
        start: now,
        duration: 760,
      };
    } else if (event.type === "recruit" || event.type === "fortify") {
      this.effect = {
        type: event.type,
        targetId: event.cellId,
        victory: true,
        start: now,
        duration: 620,
      };
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.scale = Math.min(
      1.18,
      Math.max(0.72, Math.min((this.width - 8) / 360, (this.height - 20) / 284)),
    );
    this.baseX = this.width / 2;
    this.baseY = this.height / 2 + Math.min(15, this.height * 0.035);
  }

  destroy() {
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
  }

  _loop(time) {
    if (time - this.lastFrame >= 32) {
      this.draw(time);
      this.lastFrame = time;
    }
    this.animationFrame = requestAnimationFrame(this._loop);
  }

  draw(time = performance.now()) {
    if (!this.state || this.width <= 1 || this.height <= 1) return;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.imageSmoothingEnabled = true;
    this.hitAreas = [];

    const cellsById = new Map(this.state.cells.map((cell) => [cell.id, cell]));
    const selected = cellsById.get(this.state.selectedId);
    const attackable = new Set(
      selected?.owner === "player" && this.state.phase === "player"
        ? getNeighborKeys(selected)
        : [],
    );

    const coordinates = [...this.boardCoordinates].sort((a, b) => {
      const pa = this._positionFor(a.q, a.r);
      const pb = this._positionFor(b.q, b.r);
      return pa.y - pb.y || pa.x - pb.x;
    });

    for (const coordinate of coordinates) {
      const cell = cellsById.get(coordinate.key);
      const position = this._positionFor(coordinate.q, coordinate.r);
      const wave = cell ? 0 : Math.sin(time * 0.0017 + coordinate.q * 0.8 - coordinate.r * 0.55) * 0.7;
      position.y += wave * this.scale;

      if (cell) {
        this._drawCell(cell, position, selected?.id === cell.id, attackable.has(cell.id), time);
      } else {
        this._drawTile(this.assets.terrainWater, position, 0.82);
      }
    }

    this._drawEffect(time);
  }

  _drawCell(cell, position, selected, attackable, time) {
    const terrain = TERRAIN_TYPES[cell.terrain];
    const faction = FACTIONS[cell.owner];
    const polygon = this._hexPolygon(position);

    this._drawTile(this.assets[terrain.asset], position, 1);

    const ctx = this.ctx;
    ctx.save();
    this._tracePolygon(polygon);
    ctx.fillStyle = this._withAlpha(faction.color, cell.owner === "neutral" ? 0.07 : 0.22);
    ctx.fill();
    ctx.lineWidth = Math.max(1.4, this.scale * 1.7);
    ctx.strokeStyle = this._withAlpha(faction.color, cell.owner === "neutral" ? 0.48 : 0.88);
    ctx.stroke();

    if (attackable && cell.owner !== "player") {
      ctx.setLineDash([4 * this.scale, 3 * this.scale]);
      ctx.lineWidth = 2.2 * this.scale;
      ctx.strokeStyle = `rgba(255, 210, 102, ${0.62 + Math.sin(time * 0.006) * 0.18})`;
      ctx.stroke();
    }

    if (selected) {
      const pulse = 0.78 + Math.sin(time * 0.007) * 0.22;
      ctx.setLineDash([]);
      ctx.shadowColor = "rgba(94, 227, 242, 0.88)";
      ctx.shadowBlur = 10 * this.scale;
      ctx.lineWidth = 3 * this.scale;
      ctx.strokeStyle = `rgba(116, 238, 247, ${pulse})`;
      ctx.stroke();
    }
    ctx.restore();

    this._drawDecoration(cell, position);
    this._drawUnit(cell, position);
    this._drawMarkers(cell, position);
    this.hitAreas.push({ cellId: cell.id, polygon });
  }

  _drawTile(image, position, alpha) {
    const ctx = this.ctx;
    const width = TILE_WIDTH * this.scale;
    const height = TILE_HEIGHT * this.scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(
      image,
      position.x - width / 2,
      position.y - 18 * this.scale,
      width,
      height,
    );
    ctx.restore();
  }

  _drawDecoration(cell, position) {
    const terrain = TERRAIN_TYPES[cell.terrain];
    const image = this.assets[terrain.decorAsset];
    if (!image) return;
    if (Math.abs(cell.q * 3 + cell.r * 5) % 3 === 1 && !cell.capitalFor) return;

    const ctx = this.ctx;
    const baseFactor = image.height > 85 ? 0.35 : 0.5;
    const factor = baseFactor * this.scale;
    const width = image.width * factor;
    const height = image.height * factor;
    const offsetX = 18 * this.scale;
    const bottom = position.y + 19 * this.scale;

    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.drawImage(image, position.x + offsetX - width / 2, bottom - height, width, height);
    ctx.restore();
  }

  _drawUnit(cell, position) {
    const faction = FACTIONS[cell.owner];
    const image = this.assets[faction.unitAsset];
    const factor = (cell.owner === "neutral" ? 0.52 : 0.63) * this.scale;
    const width = image.width * factor;
    const height = image.height * factor;
    const x = position.x - 8 * this.scale - width / 2;
    const y = position.y + 25 * this.scale - height;

    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
    ctx.shadowBlur = 7 * this.scale;
    ctx.shadowOffsetY = 5 * this.scale;
    ctx.drawImage(image, x, y, width, height);
    ctx.restore();
  }

  _drawMarkers(cell, position) {
    const ctx = this.ctx;

    if (cell.capitalFor) {
      const icon = this.assets.iconCrown;
      const size = 20 * this.scale;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 4 * this.scale;
      ctx.drawImage(icon, position.x - 20 * this.scale, position.y - 39 * this.scale, size, size);
      ctx.restore();
    }

    if (cell.fortified) {
      const icon = this.assets.iconTower;
      const size = 18 * this.scale;
      ctx.save();
      ctx.fillStyle = "rgba(6, 18, 25, 0.78)";
      ctx.beginPath();
      ctx.arc(position.x - 23 * this.scale, position.y + 20 * this.scale, 10 * this.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(icon, position.x - 32 * this.scale, position.y + 11 * this.scale, size, size);
      ctx.restore();
    }

    const badgeX = position.x + 17 * this.scale;
    const badgeY = position.y + 25 * this.scale;
    const radius = 10.5 * this.scale;
    ctx.save();
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(5, 16, 22, 0.9)";
    ctx.fill();
    ctx.lineWidth = 1.6 * this.scale;
    ctx.strokeStyle = FACTIONS[cell.owner].color;
    ctx.stroke();
    ctx.fillStyle = "#fff8e7";
    ctx.font = `900 ${Math.max(9, 10.5 * this.scale)}px Avenir Next, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(cell.units), badgeX, badgeY + 0.6 * this.scale);
    ctx.restore();
  }

  _drawEffect(time) {
    if (!this.effect) return;
    const elapsed = time - this.effect.start;
    const progress = elapsed / this.effect.duration;
    if (progress >= 1) {
      this.effect = null;
      return;
    }

    const target = this.state.cells.find((cell) => cell.id === this.effect.targetId);
    if (!target) return;
    const position = this._positionFor(target.q, target.r);
    const ctx = this.ctx;
    const color = this.effect.victory ? "255, 211, 103" : "255, 105, 98";
    const eased = 1 - (1 - progress) ** 3;

    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = `rgba(${color}, 0.95)`;
    ctx.lineWidth = (3 - progress * 2) * this.scale;
    ctx.beginPath();
    ctx.ellipse(
      position.x,
      position.y + 9 * this.scale,
      (18 + eased * 30) * this.scale,
      (9 + eased * 15) * this.scale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();

    const particleCount = this.effect.type === "battle" ? 8 : 5;
    for (let index = 0; index < particleCount; index += 1) {
      const angle = (Math.PI * 2 * index) / particleCount + 0.35;
      const distance = eased * (22 + (index % 3) * 7) * this.scale;
      const x = position.x + Math.cos(angle) * distance;
      const y = position.y + 8 * this.scale + Math.sin(angle) * distance * 0.55 - eased * 8 * this.scale;
      ctx.beginPath();
      ctx.arc(x, y, (2.5 - progress * 1.4) * this.scale, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${color}, ${0.9 - progress * 0.6})`;
      ctx.fill();
    }
    ctx.restore();
  }

  _positionFor(q, r) {
    return {
      x: this.baseX + (q * STEP_X + r * STEP_X * 0.5) * this.scale,
      y: this.baseY + r * STEP_Y * this.scale,
    };
  }

  _hexPolygon(position) {
    const s = this.scale;
    return [
      { x: position.x, y: position.y - 18 * s },
      { x: position.x + 32.5 * s, y: position.y },
      { x: position.x + 32.5 * s, y: position.y + 18 * s },
      { x: position.x, y: position.y + 36 * s },
      { x: position.x - 32.5 * s, y: position.y + 18 * s },
      { x: position.x - 32.5 * s, y: position.y },
    ];
  }

  _tracePolygon(polygon) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(polygon[0].x, polygon[0].y);
    for (let index = 1; index < polygon.length; index += 1) {
      ctx.lineTo(polygon[index].x, polygon[index].y);
    }
    ctx.closePath();
  }

  _withAlpha(hex, alpha) {
    const value = hex.replace("#", "");
    const red = Number.parseInt(value.slice(0, 2), 16);
    const green = Number.parseInt(value.slice(2, 4), 16);
    const blue = Number.parseInt(value.slice(4, 6), 16);
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }

  _bindPointerEvents() {
    this.canvas.addEventListener("pointerdown", (event) => {
      const point = this._eventPoint(event);
      this.pointerStart = { ...point, time: performance.now() };
      this.canvas.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    });

    this.canvas.addEventListener("pointerup", (event) => {
      if (!this.pointerStart) return;
      const point = this._eventPoint(event);
      const distance = Math.hypot(point.x - this.pointerStart.x, point.y - this.pointerStart.y);
      const elapsed = performance.now() - this.pointerStart.time;
      this.pointerStart = null;
      if (distance > 18 || elapsed > 800) return;

      const hit = [...this.hitAreas]
        .reverse()
        .find((area) => pointInPolygon(point, area.polygon));
      if (hit) this.onCellTap(hit.cellId);
      event.preventDefault();
    });

    this.canvas.addEventListener("pointercancel", () => {
      this.pointerStart = null;
    });
  }

  _eventPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
}
