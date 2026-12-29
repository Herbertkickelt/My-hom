import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Hex, Hero, Tile, Town } from '../types';
import {
  computeReachable,
  findPath,
  hexCenter,
  keyOf,
  pickHexAtWorld,
} from '../hexMath';
import {
  WORLD_PIXEL_H,
  WORLD_PIXEL_W,
  WorldCamera,
  renderMiniMap,
  renderWorldMap,
} from '../worldRenderer';
import { soundManager } from '../sound';
import { Crosshair, Minus, Plus } from 'lucide-react';

interface AdventureMapProps {
  map: Tile[][];
  towns: Town[];
  heroes: Hero[];
  selectedHeroId: string;
  onMoveHeroAlongPath: (path: Hex[], cost: number, destinationTile: Tile) => void;
  onOpenTown: (townId: string) => void;
  onCameraReady?: (api: { centerOn: (x: number, y: number) => void }) => void;
}

export const AdventureMap: React.FC<AdventureMapProps> = ({
  map,
  towns,
  heroes,
  selectedHeroId,
  onMoveHeroAlongPath,
  onOpenTown,
  onCameraReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const hero = heroes.find(h => h.id === selectedHeroId && h.alive) ?? heroes.find(h => h.owner === 'player');
  const startPos = hero ? hexCenter(hero.x, hero.y) : { px: WORLD_PIXEL_W * 0.25, py: WORLD_PIXEL_H * 0.5 };

  const cameraRef = useRef<WorldCamera>({
    x: startPos.px + 140,
    y: startPos.py - 10,
    zoom: 1.0,
  });
  const sizeRef = useRef({ w: 1200, h: 700 });
  const portraitsRef = useRef<Record<string, HTMLImageElement>>({});

  // Gesture tracking (desktop drag + Android pinch zoom)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragDistRef = useRef(0);
  const lastPinchRef = useRef<number | null>(null);

  const [hoverHex, setHoverHex] = useState<Hex | null>(null);
  const [planned, setPlanned] = useState<{ goal: Hex; path: Hex[]; cost: number } | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const heroAnimPosRef = useRef<{ x: number; y: number } | null>(null);

  // Preload portraits into Image objects for crisp Canvas rendering
  useEffect(() => {
    for (const h of heroes) {
      if (!portraitsRef.current[h.id]) {
        const img = new Image();
        img.src = h.portrait;
        portraitsRef.current[h.id] = img;
      }
    }
  }, [heroes]);

  const blockedKeys = useMemo(() => {
    const s = new Set<string>();
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[0].length; x++) {
        const st = map[y][x].structure;
        if (!st || st.collected) continue;
        if (st.guards && st.guards.length > 0 && !(st.type === 'town' && st.owner === 'player')) {
          s.add(keyOf(x, y));
        }
      }
    }
    return s;
  }, [map]);

  const reachable = useMemo(() => {
    if (!hero || hero.movementPoints <= 0) return new Map<string, number>();
    return computeReachable(map, { x: hero.x, y: hero.y }, hero.movementPoints, blockedKeys);
  }, [map, hero, blockedKeys]);

  const clampCamera = useCallback((cam: WorldCamera) => {
    cam.zoom = Math.max(0.55, Math.min(1.85, cam.zoom));
    const padX = 160;
    const padY = 120;
    cam.x = Math.max(padX, Math.min(WORLD_PIXEL_W - padX, cam.x));
    cam.y = Math.max(padY, Math.min(WORLD_PIXEL_H - padY, cam.y));
  }, []);

  const centerOnTile = useCallback((tx: number, ty: number) => {
    const c = hexCenter(tx, ty);
    cameraRef.current.x = c.px;
    cameraRef.current.y = c.py;
    clampCamera(cameraRef.current);
  }, [clampCamera]);

  useEffect(() => {
    onCameraReady?.({ centerOn: centerOnTile });
  }, [onCameraReady, centerOnTile]);

  // Clear planned path if hero moves/updates
  useEffect(() => {
    setPlanned(null);
  }, [hero?.x, hero?.y, hero?.movementPoints]);

  // Main 60 FPS animation loop
  useEffect(() => {
    let raf = 0;
    const render = (ts: number) => {
      const canvas = canvasRef.current;
      const box = containerRef.current;
      if (canvas && box) {
        const rect = box.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(300, Math.floor(rect.width));
        const h = Math.max(240, Math.floor(rect.height));
        sizeRef.current = { w, h };

        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr;
          canvas.height = h * dpr;
          // Fit nice initial view on small tablets vs wide desktop
          if (w < 900) {
            cameraRef.current.zoom = Math.max(0.68, Math.min(0.95, w / 920));
          }
          clampCamera(cameraRef.current);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderWorldMap({
            ctx,
            width: w,
            height: h,
            dpr,
            map,
            towns,
            heroes,
            selectedHeroId,
            heroVisualPos: heroAnimPosRef.current,
            camera: cameraRef.current,
            time: ts * 0.001,
            hoverHex,
            plannedPath: planned?.path ?? null,
            plannedCost: planned?.cost ?? 0,
            reachable,
            portraits: portraitsRef.current,
          });
        }

        // Update live minimap
        const mini = miniRef.current;
        if (mini) {
          const mctx = mini.getContext('2d');
          if (mctx) {
            renderMiniMap(mctx, mini.width, mini.height, map, towns, heroes, cameraRef.current, w, h);
          }
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [map, towns, heroes, selectedHeroId, hoverHex, planned, reachable, clampCamera]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      wx: (sx - rect.width / 2) / cam.zoom + cam.x,
      wy: (sy - rect.height / 2) / cam.zoom + cam.y,
    };
  };

  const executePath = useCallback(
    (goal: Hex, path: Hex[], cost: number) => {
      if (!hero || isAnimating) return;
      // Split path into steps executable today
      let spent = 0;
      const execSteps: Hex[] = [];
      for (const s of path) {
        const t = map[s.y][s.x];
        const stepCost =
          t.bridge || t.road ? 0.65 : t.terrain === 'hills' ? 1.25 : t.terrain === 'forest' ? 1.3 : t.terrain === 'snow' ? 1.35 : t.terrain === 'sand' ? 1.4 : t.terrain === 'swamp' ? 1.5 : 1.0;
        if (spent + stepCost <= hero.movementPoints + 0.05) {
          execSteps.push(s);
          spent += stepCost;
        } else {
          break;
        }
      }

      if (execSteps.length === 0) {
        soundManager.playClick();
        return;
      }

      setIsAnimating(true);
      setPlanned(null);

      // Animate hero smoothly step-by-step
      let idx = 0;
      const fromCoord = hexCenter(hero.x, hero.y);
      let prevPt = { x: fromCoord.px, y: fromCoord.py - (map[hero.y][hero.x].elevation * 7.5) };
      let stepStart = performance.now();
      const stepDuration = 125;

      const stepFrame = (now: number) => {
        const target = execSteps[idx];
        const tc = hexCenter(target.x, target.y);
        const endPt = { x: tc.px, y: tc.py - map[target.y][target.x].elevation * 7.5 };
        const p = Math.min(1, (now - stepStart) / stepDuration);
        heroAnimPosRef.current = {
          x: prevPt.x + (endPt.x - prevPt.x) * p,
          y: prevPt.y + (endPt.y - prevPt.y) * p,
        };
        if (p < 1) {
          requestAnimationFrame(stepFrame);
        } else {
          soundManager.playStep();
          prevPt = endPt;
          idx++;
          if (idx < execSteps.length) {
            stepStart = now;
            requestAnimationFrame(stepFrame);
          } else {
            heroAnimPosRef.current = null;
            setIsAnimating(false);
            const dest = execSteps[execSteps.length - 1];
            const destTile = map[dest.y][dest.x];
            onMoveHeroAlongPath(execSteps, spent || cost, destTile);
          }
        }
      };
      requestAnimationFrame(stepFrame);
      void goal;
    },
    [hero, isAnimating, map, onMoveHeroAlongPath]
  );

  const handleTapAt = (clientX: number, clientY: number) => {
    if (!hero || isAnimating) return;
    const { wx, wy } = screenToWorld(clientX, clientY);
    const hex = pickHexAtWorld(map, wx, wy);
    if (!hex) return;
    const tile = map[hex.y][hex.x];
    if (!tile.explored) return;

    // Clicking own town directly opens it!
    if (tile.structure?.type === 'town' && tile.structure.owner === 'player' && tile.structure.townId) {
      soundManager.playClick();
      onOpenTown(tile.structure.townId);
      return;
    }

    if (hex.x === hero.x && hex.y === hero.y) return;

    // If tapping already-planned goal, immediately march!
    if (planned && planned.goal.x === hex.x && planned.goal.y === hex.y) {
      executePath(planned.goal, planned.path, planned.cost);
      return;
    }

    const res = findPath(map, { x: hero.x, y: hero.y }, hex, blockedKeys);
    if (res && res.path.length > 0) {
      soundManager.playClick();
      setPlanned({ goal: hex, path: res.path, cost: res.cost });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      dragDistRef.current = 0;
    }
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      lastPinchRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      const prev = pointersRef.current.get(e.pointerId)!;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointersRef.current.size === 2) {
        const pts = Array.from(pointersRef.current.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinchRef.current) {
          cameraRef.current.zoom *= dist / lastPinchRef.current;
          clampCamera(cameraRef.current);
        }
        lastPinchRef.current = dist;
        dragDistRef.current = 999;
      } else {
        dragDistRef.current += Math.hypot(dx, dy);
        if (dragDistRef.current > 4) {
          cameraRef.current.x -= dx / cameraRef.current.zoom;
          cameraRef.current.y -= dy / cameraRef.current.zoom;
          clampCamera(cameraRef.current);
        }
      }
    } else if (e.pointerType === 'mouse') {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      setHoverHex(pickHexAtWorld(map, wx, wy));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasTap = pointersRef.current.size === 1 && dragDistRef.current < 8;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) lastPinchRef.current = null;
    if (wasTap) {
      handleTapAt(e.clientX, e.clientY);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    cameraRef.current.zoom *= factor;
    clampCamera(cameraRef.current);
  };

  const handleMiniMapClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    cameraRef.current.x = nx * WORLD_PIXEL_W;
    cameraRef.current.y = ny * WORLD_PIXEL_H;
    clampCamera(cameraRef.current);
  };

  const hoverTile = hoverHex ? map[hoverHex.y]?.[hoverHex.x] : null;
  const terrainName: Record<Tile['terrain'], string> = {
    grass: 'Grasland',
    forest: 'Wald',
    hills: 'Hügelland',
    mountain: 'Gebirge',
    water: 'Azurstrom / Meer',
    swamp: 'Sumpf',
    sand: 'Aschenödland',
    snow: 'Schneefeld',
    ruins: 'Alte Ruinen',
  };

  return (
    <div ref={containerRef} className="relative flex-1 w-full h-full overflow-hidden touch-none select-none bg-[#060a10]">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setHoverHex(null)}
        onWheel={handleWheel}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
      />

      {/* Interactive HoMM6 Minimap (top-right on small screens, bottom-left on desktop) */}
      <div className="absolute top-3 right-3 sm:top-auto sm:bottom-3 sm:left-3 z-20 ew-frame rounded-lg p-1.5 backdrop-blur-sm">
        <canvas
          ref={miniRef}
          width={186}
          height={108}
          onPointerDown={handleMiniMapClick}
          className="block w-[132px] h-[76px] sm:w-[186px] sm:h-[108px] rounded cursor-pointer"
        />
      </div>

      {/* Camera controls (touch-friendly >= 44px) */}
      <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => {
            cameraRef.current.zoom *= 1.2;
            clampCamera(cameraRef.current);
          }}
          className="w-11 h-11 rounded-lg ew-btn flex items-center justify-center"
          aria-label="Hineinzoomen"
          title="Hineinzoomen"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            cameraRef.current.zoom *= 0.82;
            clampCamera(cameraRef.current);
          }}
          className="w-11 h-11 rounded-lg ew-btn flex items-center justify-center"
          aria-label="Herauszoomen"
          title="Herauszoomen"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => hero && centerOnTile(hero.x, hero.y)}
          className="w-11 h-11 rounded-lg ew-btn flex items-center justify-center"
          aria-label="Auf Helden zentrieren"
          title="Auf Helden zentrieren"
        >
          <Crosshair className="w-4 h-4 text-[#6dd8e6]" />
        </button>
      </div>

      {/* Planned Route confirmation button for touch & desktop convenience */}
      {planned && !isAnimating && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 ew-frame px-4 py-2 rounded-lg">
          <div className="text-xs leading-tight">
            <div className="font-display font-semibold text-[#f3dfb0] whitespace-nowrap">
              {map[planned.goal.y][planned.goal.x].structure?.name ?? terrainName[map[planned.goal.y][planned.goal.x].terrain]}
            </div>
            <div className="text-[#a9b3c2] tabular-nums whitespace-nowrap">
              Kosten {planned.cost.toFixed(1)} · Verfügbar {hero?.movementPoints.toFixed(1) ?? 0} BP
            </div>
          </div>
          <button
            type="button"
            onClick={() => executePath(planned.goal, planned.path, planned.cost)}
            disabled={!hero || hero.movementPoints < 0.5}
            className="px-4 py-2 min-h-[40px] rounded-md text-xs font-semibold ew-btn-primary whitespace-nowrap shrink-0"
          >
            Marschieren
          </button>
        </div>
      )}

      {/* Subtle hover readout when no path bar is active */}
      {hoverTile && hoverTile.explored && !planned && (
        <div className="hidden sm:flex items-center gap-2.5 absolute bottom-4 left-1/2 -translate-x-1/2 z-20 ew-frame px-4 py-2 rounded-lg text-xs text-[#d6cebc] pointer-events-none">
          <span className="font-display text-[#efd9a6]">
            {hoverTile.structure ? hoverTile.structure.name : hoverTile.bridge ? 'Steinbrücke' : terrainName[hoverTile.terrain]}
          </span>
          <span className="text-[#697485]">·</span>
          <span className="text-[#9fa9b8]">
            {hoverTile.structure?.description
              ? hoverTile.structure.description
              : hoverTile.road
              ? 'Königsstraße (0.65 BP)'
              : hoverTile.terrain === 'water' || hoverTile.terrain === 'mountain'
              ? 'Unpassierbar'
              : `Position ${hoverTile.x}, ${hoverTile.y}`}
          </span>
        </div>
      )}
    </div>
  );
};
