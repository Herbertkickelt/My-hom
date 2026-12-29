import { Hex, Hero, Tile, TileStructure, Town } from './types';
import {
  HEX_R,
  MAP_H,
  MAP_TILT,
  MAP_W,
  SQRT3,
  hexCenter,
  hexNeighbors,
  hexVertices,
  keyOf,
} from './hexMath';

export interface WorldCamera {
  x: number; // world coord at canvas center
  y: number;
  zoom: number;
}

export interface WorldRenderInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
  map: Tile[][];
  towns: Town[];
  heroes: Hero[];
  selectedHeroId: string;
  heroVisualPos: { x: number; y: number } | null; // interpolated world coords for animated ride
  camera: WorldCamera;
  time: number;
  hoverHex: Hex | null;
  plannedPath: Hex[] | null;
  plannedCost: number;
  reachable: Map<string, number>;
  portraits: Record<string, HTMLImageElement>;
}

export const WORLD_PIXEL_W = (MAP_W + 0.5) * HEX_R * SQRT3;
export const WORLD_PIXEL_H = (MAP_H * HEX_R * 1.5 + HEX_R) * MAP_TILT;

// Palette tailored to dark-fantasy oil painting (muted rich tones, strong chiaroscuro)
const TERRAIN_BASE: Record<Tile['terrain'], [string, string, string]> = {
  grass: ['#465f35', '#3b522c', '#2a3d1f'],     // top light, top shade, cliff side
  forest: ['#2f4729', '#253920', '#1b2b18'],
  hills: ['#686144', '#554f37', '#3f3a29'],
  mountain: ['#666b72', '#4c5159', '#31363d'],
  water: ['#1b4861', '#13354a', '#0c2333'],
  swamp: ['#3d4a36', '#303b2a', '#21291d'],
  sand: ['#7a6144', '#634d34', '#473623'],
  snow: ['#9eaeb8', '#8394a1', '#5a6a78'],
  ruins: ['#55585c', '#44464a', '#2e3033'],
};

const RESOURCE_COLOR: Record<string, string> = {
  gold: '#f0c45c',
  wood: '#b9834c',
  ore: '#a4b5c9',
  crystal: '#c483ff',
  gems: '#49e0b5',
  aether: '#64d8ff',
};

let grainPatternCanvas: HTMLCanvasElement | null = null;
function getGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!grainPatternCanvas) {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const g = c.getContext('2d');
    if (g) {
      for (let i = 0; i < 650; i++) {
        const x = Math.random() * c.width;
        const y = Math.random() * c.height;
        const len = 4 + Math.random() * 14;
        const ang = (Math.random() - 0.5) * 0.7 - 0.35;
        g.strokeStyle =
          Math.random() > 0.5
            ? `rgba(255, 240, 210, ${0.015 + Math.random() * 0.025})`
            : `rgba(5, 8, 14, ${0.02 + Math.random() * 0.03})`;
        g.lineWidth = 1 + Math.random() * 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        g.stroke();
      }
    }
    grainPatternCanvas = c;
  }
  return ctx.createPattern(grainPatternCanvas, 'repeat');
}

function jitterHex(color: string, delta: number): string {
  const num = parseInt(color.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (num & 255) + delta));
  return `rgb(${r},${g},${b})`;
}

function drawPoly(ctx: CanvasRenderingContext2D, pts: Array<{ x: number; y: number }>) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawHexPrism(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  elevPx: number,
  topCol1: string,
  topCol2: string,
  sideCol: string,
  isWater: boolean
) {
  const topY = cy - elevPx;
  const top = hexVertices(cx, topY, HEX_R + 0.7, MAP_TILT);
  const sideDepth = isWater ? 2 : Math.max(7, elevPx + 8);
  const bot = top.map(p => ({ x: p.x, y: p.y + sideDepth }));

  // South-facing side walls (indices 0->1, 1->2, 2->3)
  if (!isWater) {
    const wallIndices: ReadonlyArray<[number, number, string]> = [
      [0, 1, jitterHex(sideCol, -8)],
      [1, 2, sideCol],
      [2, 3, jitterHex(sideCol, 12)],
    ];
    for (const [i, j, col] of wallIndices) {
      ctx.beginPath();
      ctx.moveTo(top[i].x, top[i].y);
      ctx.lineTo(top[j].x, top[j].y);
      ctx.lineTo(bot[j].x, bot[j].y);
      ctx.lineTo(bot[i].x, bot[i].y);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    }
  }

  // Top face gradient (warm NW sun -> cool SE shade)
  const grad = ctx.createLinearGradient(cx - HEX_R, topY - HEX_R * MAP_TILT, cx + HEX_R, topY + HEX_R * MAP_TILT);
  grad.addColorStop(0, topCol1);
  grad.addColorStop(1, topCol2);
  drawPoly(ctx, top);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle AO inner bevel & NW sun rim light (authentic Civ6/HoMM6 bevel polish)
  ctx.strokeStyle = isWater ? 'rgba(130, 210, 240, 0.08)' : 'rgba(10, 14, 18, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (!isWater) {
    ctx.beginPath();
    ctx.moveTo(top[3].x, top[3].y);
    ctx.lineTo(top[4].x, top[4].y);
    ctx.lineTo(top[5].x, top[5].y);
    ctx.strokeStyle = 'rgba(255, 238, 198, 0.14)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, pine: boolean, snow: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Ground cast shadow
  ctx.fillStyle = 'rgba(6, 10, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(3, 2, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#3b2919';
  ctx.fillRect(-1.8, -8, 3.6, 9);

  if (pine) {
    const cDark = snow ? '#2a4149' : '#1b3120';
    const cMid = snow ? '#496873' : '#2c4d2e';
    const cLit = snow ? '#c4d8e2' : '#4a7340';
    for (let layer = 0; layer < 3; layer++) {
      const ly = -7 - layer * 7.5;
      const lw = 11 - layer * 2.5;
      ctx.beginPath();
      ctx.moveTo(0, ly - 10);
      ctx.lineTo(lw, ly);
      ctx.lineTo(-lw, ly);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? cDark : layer === 1 ? cMid : cDark;
      ctx.fill();

      // Sunlit left facet
      ctx.beginPath();
      ctx.moveTo(0, ly - 10);
      ctx.lineTo(0, ly);
      ctx.lineTo(-lw, ly);
      ctx.closePath();
      ctx.fillStyle = cLit;
      ctx.globalAlpha = snow ? 0.65 : 0.45;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else {
    // Layered broadleaf oak canopy
    ctx.fillStyle = '#20361c';
    ctx.beginPath();
    ctx.arc(3, -13, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#335429';
    ctx.beginPath();
    ctx.arc(-2, -16, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#587f3d';
    ctx.beginPath();
    ctx.arc(-4.5, -19, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMountain(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number, eastAsh: boolean) {
  ctx.save();
  ctx.translate(x, y);

  // Broad shadow base
  ctx.fillStyle = 'rgba(6, 10, 14, 0.36)';
  ctx.beginPath();
  ctx.ellipse(5, 8, 34, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  const peaks = variant > 0.5
    ? [
        { ox: -16, oy: 4, h: 36, w: 22 },
        { ox: 14, oy: 6, h: 30, w: 18 },
        { ox: -1, oy: 9, h: 48, w: 26 },
      ]
    : [
        { ox: 15, oy: 3, h: 34, w: 20 },
        { ox: -14, oy: 7, h: 31, w: 19 },
        { ox: 1, oy: 10, h: 46, w: 25 },
      ];

  for (const p of peaks) {
    // Left sunlit rock slope
    ctx.beginPath();
    ctx.moveTo(p.ox, p.oy - p.h);
    ctx.lineTo(p.ox - p.w, p.oy);
    ctx.lineTo(p.ox + 2, p.oy + 2);
    ctx.closePath();
    ctx.fillStyle = eastAsh ? '#5a4e4c' : '#7b848e';
    ctx.fill();

    // Right shadowed cliff slope
    ctx.beginPath();
    ctx.moveTo(p.ox, p.oy - p.h);
    ctx.lineTo(p.ox + p.w, p.oy);
    ctx.lineTo(p.ox + 2, p.oy + 2);
    ctx.closePath();
    ctx.fillStyle = eastAsh ? '#2a2224' : '#323a44';
    ctx.fill();

    // Snow cap / volcanic ridge highlight
    ctx.beginPath();
    ctx.moveTo(p.ox, p.oy - p.h);
    ctx.lineTo(p.ox - p.w * 0.38, p.oy - p.h * 0.58);
    ctx.lineTo(p.ox - 2, p.oy - p.h * 0.52);
    ctx.lineTo(p.ox + p.w * 0.25, p.oy - p.h * 0.62);
    ctx.closePath();
    ctx.fillStyle = eastAsh ? 'rgba(180, 145, 130, 0.45)' : 'rgba(225, 238, 248, 0.9)';
    ctx.fill();

    // Subtle ember glow in eastern crags
    if (eastAsh && variant > 0.62) {
      ctx.strokeStyle = 'rgba(255, 118, 48, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.ox - 2, p.oy - p.h * 0.3);
      ctx.lineTo(p.ox + 5, p.oy - p.h * 0.1);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTerrainDetail(
  ctx: CanvasRenderingContext2D,
  tile: Tile,
  cx: number,
  topY: number,
  time: number
) {
  const v = tile.variant;
  if (tile.structure) return; // keep structure ground clear

  if (tile.terrain === 'water') {
    const wave = Math.sin(time * 1.8 + tile.x * 0.9 + tile.y * 0.7);
    ctx.strokeStyle = `rgba(175, 230, 250, ${0.14 + wave * 0.06})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx - 14 + wave * 3, topY - 4);
    ctx.quadraticCurveTo(cx + wave * 2, topY - 7, cx + 12 + wave * 3, topY - 4);
    ctx.moveTo(cx - 9 - wave * 2, topY + 9);
    ctx.quadraticCurveTo(cx + 2 - wave * 2, topY + 6, cx + 15 - wave * 2, topY + 9);
    ctx.stroke();
    return;
  }

  if (tile.road || tile.bridge) return;

  switch (tile.terrain) {
    case 'grass': {
      // Painterly grass tufts & tiny sunlit wildflowers
      ctx.strokeStyle = 'rgba(130, 168, 86, 0.38)';
      ctx.lineWidth = 1.1;
      const ox = (v - 0.5) * 20;
      const oy = ((v * 7) % 1 - 0.5) * 14;
      ctx.beginPath();
      ctx.moveTo(cx + ox - 3, topY + oy);
      ctx.lineTo(cx + ox - 5, topY + oy - 4);
      ctx.moveTo(cx + ox, topY + oy);
      ctx.lineTo(cx + ox + 1, topY + oy - 5);
      ctx.moveTo(cx + ox + 3, topY + oy);
      ctx.lineTo(cx + ox + 6, topY + oy - 3);
      ctx.stroke();
      if (v > 0.6) {
        ctx.fillStyle = v > 0.8 ? 'rgba(245, 224, 130, 0.65)' : 'rgba(235, 240, 245, 0.55)';
        ctx.beginPath();
        ctx.arc(cx - ox * 0.7, topY - oy * 0.5, 1.5, 0, Math.PI * 2);
        ctx.arc(cx - ox * 0.7 + 5, topY - oy * 0.5 + 3, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'hills': {
      ctx.fillStyle = 'rgba(220, 200, 150, 0.14)';
      ctx.beginPath();
      ctx.ellipse(cx - 6, topY - 2, 18, 9, -0.1, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(20, 18, 12, 0.18)';
      ctx.beginPath();
      ctx.ellipse(cx + 8, topY + 6, 16, 7, 0.1, 0, Math.PI);
      ctx.fill();
      break;
    }
    case 'swamp': {
      // Murky pool + swaying reeds
      ctx.fillStyle = 'rgba(26, 48, 42, 0.55)';
      ctx.beginPath();
      ctx.ellipse(cx + (v - 0.5) * 14, topY + 3, 14, 6, 0.15, 0, Math.PI * 2);
      ctx.fill();
      const sway = Math.sin(time * 1.4 + tile.x) * 1.5;
      ctx.strokeStyle = 'rgba(130, 145, 85, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 10, topY + 5);
      ctx.lineTo(cx - 11 + sway, topY - 5);
      ctx.moveTo(cx - 6, topY + 7);
      ctx.lineTo(cx - 5 + sway, topY - 3);
      ctx.stroke();
      break;
    }
    case 'sand': {
      ctx.strokeStyle = 'rgba(215, 175, 120, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 18, topY - 4);
      ctx.quadraticCurveTo(cx, topY - 10, cx + 18, topY - 2);
      ctx.moveTo(cx - 14, topY + 9);
      ctx.quadraticCurveTo(cx + 2, topY + 4, cx + 16, topY + 11);
      ctx.stroke();
      // Subtle ember fissure in deep Aschenpakt land
      if (tile.x >= 18 && v > 0.65) {
        ctx.strokeStyle = `rgba(255, 110, 42, ${0.28 + Math.sin(time * 2 + v * 10) * 0.1})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx - 8, topY + 4);
        ctx.lineTo(cx, topY + 1);
        ctx.lineTo(cx + 9, topY + 5);
        ctx.stroke();
      }
      break;
    }
    case 'snow': {
      const spark = 0.3 + Math.abs(Math.sin(time * 1.3 + tile.x * 2 + tile.y)) * 0.5;
      ctx.fillStyle = `rgba(255, 255, 255, ${spark})`;
      ctx.beginPath();
      ctx.arc(cx + (v - 0.5) * 26, topY + ((v * 5) % 1 - 0.5) * 14, 1.6, 0, Math.PI * 2);
      ctx.fill();
      if (v > 0.62) drawTree(ctx, cx - 8, topY + 2, 0.72, true, true);
      break;
    }
    case 'ruins': {
      // Cracked marble slabs & broken pillar
      ctx.fillStyle = 'rgba(130, 134, 138, 0.45)';
      ctx.fillRect(cx - 13, topY - 2, 9, 5);
      ctx.fillRect(cx + 4, topY + 4, 10, 4);
      ctx.fillStyle = '#7b8085';
      ctx.fillRect(cx - 4, topY - 12, 5, 14);
      ctx.fillStyle = '#aeb4ba';
      ctx.beginPath();
      ctx.ellipse(cx - 1.5, topY - 12, 2.8, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

function drawRoadSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  ctx.lineCap = 'round';
  // Darker earth shoulder
  ctx.strokeStyle = 'rgba(38, 29, 20, 0.78)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Warm worn cobblestone base
  ctx.strokeStyle = '#9a8464';
  ctx.lineWidth = 9.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Cobble highlight stones
  ctx.strokeStyle = 'rgba(235, 216, 178, 0.45)';
  ctx.lineWidth = 5;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawBridge(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  ctx.translate(cx, cy);
  // Water shadow beneath arch
  ctx.fillStyle = 'rgba(6, 18, 28, 0.55)';
  ctx.fillRect(-30, 6, 60, 14);
  // Stone arch deck
  ctx.fillStyle = '#6c6860';
  ctx.strokeStyle = '#2d2b27';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-34, -10, 68, 20, 4);
  ctx.fill();
  ctx.stroke();
  // Parapet stone walls & piers
  ctx.fillStyle = '#b4a992';
  ctx.fillRect(-34, -13, 68, 4.5);
  ctx.fillRect(-34, 8.5, 68, 4.5);
  // Inner cobbles
  ctx.fillStyle = '#9d8a6d';
  ctx.fillRect(-30, -8, 60, 16);
  ctx.strokeStyle = 'rgba(55, 45, 32, 0.45)';
  ctx.lineWidth = 1;
  for (let px = -22; px <= 22; px += 11) {
    ctx.beginPath();
    ctx.moveTo(px, -8);
    ctx.lineTo(px, 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBanner(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, time: number) {
  const wave = Math.sin(time * 4 + x * 0.05) * 2.2;
  ctx.strokeStyle = '#2b2116';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 22);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 22);
  ctx.quadraticCurveTo(x + 8, y - 20 + wave, x + 15, y - 17 - wave * 0.5);
  ctx.lineTo(x + 11, y - 13);
  ctx.lineTo(x + 15, y - 9 + wave * 0.4);
  ctx.quadraticCurveTo(x + 8, y - 12, x, y - 11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 224, 152, 0.7)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

function drawStructure(
  ctx: CanvasRenderingContext2D,
  st: TileStructure,
  cx: number,
  cy: number,
  time: number
) {
  const ownerColor =
    st.owner === 'player' ? '#38b6c7' : st.owner === 'enemy' ? '#d4493c' : '#9c9282';

  // Ground shadow
  ctx.fillStyle = 'rgba(5, 8, 12, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + 7, st.type === 'town' ? 32 : 20, st.type === 'town' ? 14 : 9, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (st.type) {
    case 'town': {
      const isWave = st.factionId === 'wellenreich';
      ctx.save();
      ctx.translate(cx, cy);

      if (isWave) {
        // Perlennest: ivory coastal citadel with glowing teal domes & coral spire
        ctx.fillStyle = '#c8c3b3';
        ctx.strokeStyle = '#334852';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-28, -14, 56, 20);
        ctx.strokeRect(-28, -14, 56, 20);

        // Side towers
        ctx.fillStyle = '#dad4c4';
        ctx.fillRect(-30, -28, 14, 34);
        ctx.fillRect(16, -28, 14, 34);
        // Teal domes
        ctx.fillStyle = '#2c93a1';
        ctx.beginPath();
        ctx.arc(-23, -28, 8.5, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(23, -28, 8.5, Math.PI, 0);
        ctx.fill();

        // Central grand keep & spire
        ctx.fillStyle = '#e5dfcf';
        ctx.fillRect(-13, -38, 26, 42);
        ctx.fillStyle = '#32a8b5';
        ctx.beginPath();
        ctx.arc(0, -38, 13.5, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#f0d68a';
        ctx.beginPath();
        ctx.moveTo(0, -64);
        ctx.lineTo(3.5, -50);
        ctx.lineTo(-3.5, -50);
        ctx.closePath();
        ctx.fill();

        // Arched gate
        ctx.fillStyle = '#142d38';
        ctx.beginPath();
        ctx.arc(0, 6, 8, Math.PI, 0);
        ctx.fill();
        // Warm golden lantern glow
        const glow = ctx.createRadialGradient(0, -2, 1, 0, -2, 14);
        glow.addColorStop(0, 'rgba(255, 224, 140, 0.55)');
        glow.addColorStop(1, 'rgba(255, 224, 140, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -2, 14, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Pfuhlherz: jagged obsidian Aschenpakt fortress with molten core
        ctx.fillStyle = '#2b2427';
        ctx.strokeStyle = '#120d0e';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-28, -14, 56, 20);
        ctx.strokeRect(-28, -14, 56, 20);

        // Jagged towers
        ctx.fillStyle = '#382c30';
        ctx.beginPath();
        ctx.moveTo(-30, 6);
        ctx.lineTo(-30, -28);
        ctx.lineTo(-23, -44);
        ctx.lineTo(-16, -28);
        ctx.lineTo(-16, 6);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(16, 6);
        ctx.lineTo(16, -28);
        ctx.lineTo(23, -44);
        ctx.lineTo(30, -28);
        ctx.lineTo(30, 6);
        ctx.closePath();
        ctx.fill();

        // Central spire
        ctx.fillStyle = '#241c1f';
        ctx.beginPath();
        ctx.moveTo(-14, 6);
        ctx.lineTo(-13, -36);
        ctx.lineTo(0, -64);
        ctx.lineTo(13, -36);
        ctx.lineTo(14, 6);
        ctx.closePath();
        ctx.fill();

        // Molten ember gate & spires
        const flicker = 0.72 + Math.sin(time * 6) * 0.2;
        ctx.fillStyle = `rgba(255, 110, 36, ${flicker})`;
        ctx.beginPath();
        ctx.arc(0, 6, 8, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-23, -44, 3.2, 0, Math.PI * 2);
        ctx.arc(23, -44, 3.2, 0, Math.PI * 2);
        ctx.arc(0, -64, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      drawBanner(ctx, cx + 22, cy - 30, ownerColor, time);

      // Clean name plate
      ctx.font = '700 11px Cinzel, serif';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(st.name).width + 16;
      ctx.fillStyle = 'rgba(10, 14, 21, 0.88)';
      ctx.strokeStyle = st.owner === 'player' ? 'rgba(108, 207, 224, 0.75)' : 'rgba(218, 92, 74, 0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, cy + 12, tw, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f2e8cf';
      ctx.fillText(st.name, cx, cy + 25);
      break;
    }

    case 'fort': {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#73767a';
      ctx.strokeStyle = '#282a2d';
      ctx.lineWidth = 1.3;
      ctx.fillRect(-19, -15, 38, 22);
      ctx.strokeRect(-19, -15, 38, 22);
      // Crenellations & side turrets
      ctx.fillStyle = '#9aa0a6';
      ctx.fillRect(-22, -23, 10, 30);
      ctx.fillRect(12, -23, 10, 30);
      ctx.fillStyle = '#22262b';
      ctx.beginPath();
      ctx.arc(0, 7, 6.5, Math.PI, 0);
      ctx.fill();
      ctx.restore();
      drawBanner(ctx, cx + 15, cy - 22, ownerColor, time);
      break;
    }

    case 'mine': {
      const col = RESOURCE_COLOR[st.resourceType ?? 'gold'] ?? '#f0c45c';
      ctx.save();
      ctx.translate(cx, cy);
      // Rock mound
      ctx.fillStyle = '#5a5f66';
      ctx.beginPath();
      ctx.moveTo(-22, 6);
      ctx.lineTo(-14, -18);
      ctx.lineTo(14, -16);
      ctx.lineTo(22, 6);
      ctx.closePath();
      ctx.fill();
      // Timbered mine entrance
      ctx.fillStyle = '#15181c';
      ctx.fillRect(-9, -8, 18, 14);
      ctx.strokeStyle = '#8b5e34';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-9, -8, 18, 14);
      // Rails
      ctx.strokeStyle = '#8b939c';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-4, 6);
      ctx.lineTo(-8, 15);
      ctx.moveTo(4, 6);
      ctx.lineTo(8, 15);
      ctx.stroke();
      // Resource crystal/nugget glow
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, -1, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(14, 1, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      drawBanner(ctx, cx - 14, cy - 14, ownerColor, time);
      break;
    }

    case 'windmill': {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#a89f8d';
      ctx.beginPath();
      ctx.moveTo(-11, 8);
      ctx.lineTo(-6, -20);
      ctx.lineTo(6, -20);
      ctx.lineTo(11, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5c4128';
      ctx.beginPath();
      ctx.moveTo(-8, -20);
      ctx.lineTo(0, -29);
      ctx.lineTo(8, -20);
      ctx.closePath();
      ctx.fill();
      // Rotating sails
      ctx.save();
      ctx.translate(0, -16);
      ctx.rotate(time * 0.9);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.strokeStyle = '#47301a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -20);
        ctx.stroke();
        ctx.fillStyle = 'rgba(242, 232, 206, 0.88)';
        ctx.fillRect(1, -18, 5, 13);
      }
      ctx.restore();
      ctx.restore();
      break;
    }

    case 'shrine': {
      const col = st.shrineAlign === 'blood' ? '#e05344' : '#58dbe8';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#b4b8bf';
      ctx.fillRect(-16, 2, 32, 6);
      ctx.fillRect(-12, -16, 4, 18);
      ctx.fillRect(8, -16, 4, 18);
      ctx.fillStyle = '#cdd1d6';
      ctx.beginPath();
      ctx.moveTo(-16, -16);
      ctx.lineTo(0, -24);
      ctx.lineTo(16, -16);
      ctx.closePath();
      ctx.fill();
      const pulse = 5 + Math.sin(time * 3) * 1.4;
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, -8, pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      break;
    }

    case 'chest': {
      if (st.collected) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#6e4520';
      ctx.strokeStyle = '#d9b15f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-12, -8, 24, 14, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5d276';
      ctx.fillRect(-3, -3, 6, 5);
      ctx.restore();
      break;
    }

    case 'pile': {
      if (st.collected) return;
      const col = st.reward?.crystal ? '#c483ff' : '#f0c45c';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      for (const [ox, oy, s] of [[-7, 2, 7], [6, 3, 6], [0, -5, 9]]) {
        ctx.beginPath();
        ctx.moveTo(ox, oy - s);
        ctx.lineTo(ox + s * 0.65, oy);
        ctx.lineTo(ox, oy + s * 0.6);
        ctx.lineTo(ox - s * 0.65, oy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.restore();
      break;
    }

    case 'artifact': {
      if (st.collected) return;
      const bob = Math.sin(time * 2.8) * 3.5;
      ctx.save();
      ctx.translate(cx, cy - 10 + bob);
      ctx.strokeStyle = '#f4d37e';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#74e8f7';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#9cf5ff';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      break;
    }

    case 'bank': {
      if (st.collected) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#8b7b5d';
      ctx.strokeStyle = '#e5be66';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-18, -14, 36, 20);
      ctx.strokeRect(-18, -14, 36, 20);
      ctx.fillStyle = '#cfa34a';
      ctx.beginPath();
      ctx.arc(0, -14, 12, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#1b1710';
      ctx.fillRect(-5, -4, 10, 10);
      ctx.restore();
      break;
    }

    case 'tear': {
      if (st.collected) return;
      const glow = ctx.createLinearGradient(cx, cy - 78, cx, cy + 8);
      glow.addColorStop(0, 'rgba(255, 240, 165, 0)');
      glow.addColorStop(0.6, 'rgba(255, 224, 120, 0.28)');
      glow.addColorStop(1, 'rgba(255, 240, 165, 0.72)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 78);
      ctx.lineTo(cx + 10, cy - 78);
      ctx.lineTo(cx + 18, cy + 8);
      ctx.lineTo(cx - 18, cy + 8);
      ctx.closePath();
      ctx.fill();

      const bob = Math.sin(time * 2.5) * 4;
      ctx.fillStyle = '#fff0a8';
      ctx.shadowColor = '#ffd04d';
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 30 + bob);
      ctx.quadraticCurveTo(cx + 11, cy - 12 + bob, cx, cy - 4 + bob);
      ctx.quadraticCurveTo(cx - 11, cy - 12 + bob, cx, cy - 30 + bob);
      ctx.fill();
      ctx.shadowBlur = 0;
      break;
    }

    case 'guard':
      break;
  }

  // If guarded by enemy units (and not collected/player-owned town), draw crisp guard token + count!
  if (st.guards && st.guards.length > 0 && !st.collected && !(st.type === 'town' && st.owner === 'player')) {
    const gx = st.type === 'town' ? cx - 22 : st.type === 'guard' ? cx : cx + 16;
    const gy = st.type === 'town' ? cy + 4 : st.type === 'guard' ? cy - 2 : cy + 4;
    const total = st.guards.reduce((acc, g) => acc + g.count, 0);

    // Armored crimson medallion silhouette
    ctx.save();
    ctx.fillStyle = '#2d1111';
    ctx.strokeStyle = '#e06346';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy - 10, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crossed blade glyph
    ctx.strokeStyle = '#ffd08a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx - 5, gy - 5);
    ctx.lineTo(gx + 5, gy - 15);
    ctx.moveTo(gx + 5, gy - 5);
    ctx.lineTo(gx - 5, gy - 15);
    ctx.stroke();

    // Crisp numerical count tag
    ctx.font = '700 10px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#120a0a';
    ctx.beginPath();
    ctx.roundRect(gx - 13, gy + 1, 26, 13, 3);
    ctx.fill();
    ctx.strokeStyle = '#d45b43';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffdfc4';
    ctx.fillText(`${total}`, gx, gy + 11);
    ctx.restore();
  }
}

function drawHeroToken(
  ctx: CanvasRenderingContext2D,
  hero: Hero,
  px: number,
  py: number,
  isSelected: boolean,
  time: number,
  portrait?: HTMLImageElement
) {
  const bob = Math.sin(time * 2.6 + (hero.owner === 'player' ? 0 : 2)) * 1.8;
  const ringColor = hero.owner === 'player' ? '#58e2ef' : '#eb5e48';

  ctx.save();
  // Active selection halo on ground
  if (isSelected) {
    const rPulse = 24 + Math.sin(time * 4.5) * 3;
    ctx.strokeStyle = 'rgba(245, 209, 118, 0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(px, py + 4, rPulse, rPulse * MAP_TILT, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(4, 7, 10, 0.5)';
  ctx.beginPath();
  ctx.ellipse(px, py + 4, 18, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Waving faction banner behind hero
  drawBanner(ctx, px + (hero.facing >= 0 ? -15 : 15), py - 8 + bob, hero.owner === 'player' ? '#2ba8ba' : '#c93c32', time);

  // Portrait medallion
  const r = 19;
  const my = py - 18 + bob;
  ctx.beginPath();
  ctx.arc(px, my, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = isSelected ? '#e8c26b' : ringColor;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(px, my, r, 0, Math.PI * 2);
  ctx.clip();
  if (portrait && portrait.complete && portrait.naturalWidth > 0) {
    ctx.drawImage(portrait, px - r, my - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = hero.owner === 'player' ? '#123e4f' : '#3d1514';
    ctx.fillRect(px - r, my - r, r * 2, r * 2);
  }
  ctx.restore();

  // Level badge
  ctx.fillStyle = '#0d131c';
  ctx.strokeStyle = '#e5bd66';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(px + 14, my + 12, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = '700 9px Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fae7b6';
  ctx.fillText(`${hero.level}`, px + 14, my + 15);
  ctx.restore();
}

export function renderWorldMap(input: WorldRenderInput): void {
  const {
    ctx,
    width,
    height,
    dpr,
    map,
    heroes,
    selectedHeroId,
    heroVisualPos,
    camera,
    time,
    hoverHex,
    plannedPath,
    plannedCost,
    reachable,
    portraits,
  } = input;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Rich atmospheric dark-sea / slate backdrop
  const bg = ctx.createRadialGradient(width * 0.5, height * 0.45, 80, width * 0.5, height * 0.5, Math.max(width, height) * 0.85);
  bg.addColorStop(0, '#132231');
  bg.addColorStop(0.65, '#0b131d');
  bg.addColorStop(1, '#06090e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Apply camera transform
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  const selectedHero = heroes.find(h => h.id === selectedHeroId && h.alive);
  const availMove = selectedHero?.movementPoints ?? 0;

  // Compute elevation helper
  const elevOf = (t: Tile) =>
    t.terrain === 'water' && !t.bridge ? -3 : t.elevation * 7.5;

  // Collect Y-sorted objects for crisp 2.5D painter's occlusion
  const drawables: Array<{ sortY: number; draw: () => void }> = [];

  // Pass 1: Seamless interlocking hex terrain prisms (back -> front)
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const tile = map[y][x];
      const { px, py } = hexCenter(x, y);
      const isExp = tile.explored;

      // View frustum culling
      const sx = (px - camera.x) * camera.zoom + width / 2;
      const sy = (py - camera.y) * camera.zoom + height / 2;
      if (sx < -HEX_R * 2.5 * camera.zoom || sx > width + HEX_R * 2.5 * camera.zoom || sy < -HEX_R * 3 * camera.zoom || sy > height + HEX_R * 3 * camera.zoom) {
        continue;
      }

      if (!isExp) {
        drawHexPrism(ctx, px, py, 0, '#141a24', '#0e131b', '#0a0e14', true);
        continue;
      }

      const [c1, c2, cs] = TERRAIN_BASE[tile.terrain];
      const j = Math.round((tile.variant - 0.5) * 14);
      const elev = elevOf(tile);
      drawHexPrism(
        ctx,
        px,
        py,
        elev,
        jitterHex(c1, j),
        jitterHex(c2, j),
        jitterHex(cs, j),
        tile.terrain === 'water' && !tile.bridge
      );

      // Gentle reachability tint
      const rKey = keyOf(x, y);
      if (reachable.has(rKey)) {
        const verts = hexVertices(px, py - elev, HEX_R - 2.5, MAP_TILT);
        drawPoly(ctx, verts);
        ctx.fillStyle = 'rgba(72, 200, 178, 0.08)';
        ctx.fill();
      }

      // Hover highlight ring
      if (hoverHex && hoverHex.x === x && hoverHex.y === y) {
        const verts = hexVertices(px, py - elev, HEX_R - 1.8, MAP_TILT);
        drawPoly(ctx, verts);
        ctx.strokeStyle = 'rgba(247, 214, 134, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Coastal foam/sand trim where land meets water
      if (tile.terrain !== 'water') {
        for (const n of hexNeighbors(x, y)) {
          if (!map[n.y][n.x].explored) continue;
          if (map[n.y][n.x].terrain === 'water' && !map[n.y][n.x].bridge) {
            const nc = hexCenter(n.x, n.y);
            const mx = (px + nc.px) * 0.5;
            const my = (py - elev + nc.py + 3) * 0.5;
            const dx = nc.px - px;
            const dy = nc.py - py;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const foamAlpha = 0.25 + Math.sin(time * 2 + x + y) * 0.08;
            ctx.strokeStyle = `rgba(195, 232, 240, ${foamAlpha})`;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(mx + nx * 16, my + ny * 12);
            ctx.lineTo(mx - nx * 16, my - ny * 12);
            ctx.stroke();
          }
        }
      }

      // Surface details
      if (!tile.structure && tile.terrain !== 'forest' && tile.terrain !== 'mountain') {
        drawTerrainDetail(ctx, tile, px, py - elev, time);
      }

      // Area of Control territory borders (clean HoMM6 faction outline!)
      if (tile.territory) {
        const tCol = tile.territory === 'player' ? 'rgba(66, 210, 224, 0.58)' : 'rgba(220, 80, 62, 0.58)';
        const verts = hexVertices(px, py - elev, HEX_R - 0.8, MAP_TILT);
        for (const n of hexNeighbors(x, y)) {
          if (map[n.y][n.x].territory === tile.territory) continue;
          const nc = hexCenter(n.x, n.y);
          const ang = Math.atan2(nc.py - py, nc.px - px);
          // Match closest edge midpoint
          let bestEdge = 0;
          let bestDot = -Infinity;
          for (let i = 0; i < 6; i++) {
            const v1 = verts[i];
            const v2 = verts[(i + 1) % 6];
            const ex = (v1.x + v2.x) * 0.5 - px;
            const ey = (v1.y + v2.y) * 0.5 - (py - elev);
            const dot = ex * Math.cos(ang) + ey * Math.sin(ang);
            if (dot > bestDot) {
              bestDot = dot;
              bestEdge = i;
            }
          }
          ctx.strokeStyle = tCol;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(verts[bestEdge].x, verts[bestEdge].y);
          ctx.lineTo(verts[(bestEdge + 1) % 6].x, verts[(bestEdge + 1) % 6].y);
          ctx.stroke();
        }
      }

      // Schedule Y-sorted trees / mountains / structures
      if (tile.terrain === 'forest' && !tile.structure && !tile.road) {
        drawables.push({
          sortY: py + 4,
          draw: () => {
            const e = elevOf(tile);
            drawTree(ctx, px - 14, py - e - 4, 0.92, tile.variant > 0.45, false);
            drawTree(ctx, px + 14, py - e - 2, 0.86, tile.variant < 0.65, false);
            drawTree(ctx, px - 2, py - e + 8, 1.05, tile.variant > 0.3, false);
          },
        });
      } else if (tile.terrain === 'mountain' && !tile.structure) {
        drawables.push({
          sortY: py + 8,
          draw: () => drawMountain(ctx, px, py - elevOf(tile), tile.variant, x >= 15),
        });
      } else if (tile.structure) {
        const st = tile.structure;
        drawables.push({
          sortY: py + 6,
          draw: () => drawStructure(ctx, st, px, py - elevOf(tile), time),
        });
      }

      // Soft dim for explored-but-not-currently-visible tiles (Fog of War)
      if (!tile.visible && isExp) {
        const verts = hexVertices(px, py - elev, HEX_R + 0.5, MAP_TILT);
        drawPoly(ctx, verts);
        ctx.fillStyle = 'rgba(10, 16, 26, 0.28)';
        ctx.fill();
      }
    }
  }

  // Pass 2: Cobblestone roads & arched bridges
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const tile = map[y][x];
      if (!tile.road || !tile.explored) continue;
      const c1 = hexCenter(x, y);
      const y1 = c1.py - elevOf(tile);
      for (const n of hexNeighbors(x, y)) {
        const nt = map[n.y][n.x];
        if (!nt.road || !nt.explored) continue;
        if (n.y < y || (n.y === y && n.x < x)) continue;
        const c2 = hexCenter(n.x, n.y);
        const y2 = c2.py - elevOf(nt);
        drawRoadSegment(ctx, c1.px, y1, c2.px, y2);
      }
      if (tile.bridge) {
        drawBridge(ctx, c1.px, y1);
      }
    }
  }

  // Pass 3: Y-sorted 2.5D trees, mountains, structures & heroes
  for (const h of heroes) {
    if (!h.alive) continue;
    if (h.owner === 'enemy' && !map[h.y]?.[h.x]?.explored) continue;
    const isSel = h.id === selectedHeroId;
    const c =
      isSel && heroVisualPos
        ? heroVisualPos
        : (() => {
            const hc = hexCenter(h.x, h.y);
            return { x: hc.px, y: hc.py - elevOf(map[h.y][h.x]) };
          })();
    drawables.push({
      sortY: c.y + 18,
      draw: () => drawHeroToken(ctx, h, c.x, c.y, isSel, time, portraits[h.id]),
    });
  }

  drawables.sort((a, b) => a.sortY - b.sortY);
  for (const d of drawables) d.draw();

  // Pass 4: A* Planned Route Overlay (green = today, amber = future days)
  if (plannedPath && plannedPath.length > 0 && selectedHero) {
    let running = 0;
    let prev = hexCenter(selectedHero.x, selectedHero.y);
    prev = { px: prev.px, py: prev.py - elevOf(map[selectedHero.y][selectedHero.x]) };

    for (let i = 0; i < plannedPath.length; i++) {
      const step = plannedPath[i];
      const t = map[step.y][step.x];
      const cur = hexCenter(step.x, step.y);
      const cy = cur.py - elevOf(t);
      const cost = t.bridge || t.road ? 0.65 : t.terrain === 'hills' ? 1.25 : t.terrain === 'forest' ? 1.3 : t.terrain === 'snow' ? 1.35 : t.terrain === 'sand' ? 1.4 : t.terrain === 'swamp' ? 1.5 : 1.0;
      running += cost;
      const today = running <= availMove + 0.01;
      const color = today ? '#4ade80' : '#f5b942';

      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(prev.px, prev.py);
      ctx.lineTo(cur.px, cy);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(prev.px, prev.py);
      ctx.lineTo(cur.px, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      const isLast = i === plannedPath.length - 1;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0c1218';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cur.px, cy, isLast ? 8 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isLast) {
        ctx.font = '700 10px Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        const label = `${plannedCost.toFixed(1)} BP`;
        const lw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(10, 14, 21, 0.92)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cur.px - lw / 2, cy - 28, lw, 16, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(label, cur.px, cy - 17);
      }

      prev = { px: cur.px, py: cy };
    }
  }

  // Pass 5: Oil-painting soft fog banks on outer frontier of unexplored tiles
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const tile = map[y][x];
      if (tile.explored) continue;
      const { px, py } = hexCenter(x, y);
      const hasExploredNeighbor = hexNeighbors(x, y).some(n => map[n.y][n.x].explored);
      if (!hasExploredNeighbor) continue;
      const drift = Math.sin(time * 0.4 + x * 0.8 + y * 0.5) * 6;
      const fog = ctx.createRadialGradient(px + drift, py, 8, px + drift, py, HEX_R * 1.45);
      fog.addColorStop(0, 'rgba(18, 25, 36, 0.88)');
      fog.addColorStop(1, 'rgba(18, 25, 36, 0)');
      ctx.fillStyle = fog;
      ctx.beginPath();
      ctx.arc(px + drift, py, HEX_R * 1.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // Screen-space subtle oil-canvas grain & atmospheric vignette
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pat = getGrainPattern(ctx);
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, width, height);
  }
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.34,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(3,5,10,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export function renderMiniMap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  map: Tile[][],
  towns: Town[],
  heroes: Hero[],
  camera: WorldCamera,
  viewW: number,
  viewH: number
): void {
  ctx.fillStyle = '#0c121b';
  ctx.fillRect(0, 0, w, h);

  const cellW = w / MAP_W;
  const cellH = h / MAP_H;

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = map[y][x];
      if (!t.explored) continue;
      ctx.fillStyle = t.road ? '#b59d78' : TERRAIN_BASE[t.terrain][0];
      ctx.fillRect(x * cellW, y * cellH, Math.ceil(cellW + 0.5), Math.ceil(cellH + 0.5));
    }
  }

  // Towns
  for (const town of towns) {
    if (!map[town.y]?.[town.x]?.explored) continue;
    ctx.fillStyle = town.owner === 'player' ? '#58e2ef' : '#e05344';
    ctx.fillRect(town.x * cellW - 2, town.y * cellH - 2, 6, 6);
  }

  // Heroes
  for (const hero of heroes) {
    if (!hero.alive || (hero.owner === 'enemy' && !map[hero.y]?.[hero.x]?.explored)) continue;
    ctx.fillStyle = hero.owner === 'player' ? '#fff0a8' : '#ff7b66';
    ctx.beginPath();
    ctx.arc((hero.x + 0.5) * cellW, (hero.y + 0.5) * cellH, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Camera viewport rectangle
  const worldLeft = camera.x - viewW / (2 * camera.zoom);
  const worldTop = camera.y - viewH / (2 * camera.zoom);
  const worldRectW = viewW / camera.zoom;
  const worldRectH = viewH / camera.zoom;
  const rx = (worldLeft / WORLD_PIXEL_W) * w;
  const ry = (worldTop / WORLD_PIXEL_H) * h;
  const rw = (worldRectW / WORLD_PIXEL_W) * w;
  const rh = (worldRectH / WORLD_PIXEL_H) * h;
  ctx.strokeStyle = 'rgba(245, 208, 120, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(rx, ry, rw, rh);
}
