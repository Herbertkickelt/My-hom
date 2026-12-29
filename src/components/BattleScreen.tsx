import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BattleStack, BattleState, FloatingText, Hero } from '../types';
import { ASSETS, CREATURES, SPELLS } from '../gameData';
import { BATTLE_H, BATTLE_W, hexDistance, hexNeighbors } from '../hexMath';
import { soundManager } from '../sound';
import { CreatureEmblem } from './Icons';
import { Flag, Hourglass, Shield, Sparkles, Swords, Trophy, Wand2, Zap } from 'lucide-react';

interface BattleScreenProps {
  battle: BattleState;
  hero: Hero;
  onUpdateBattle: (b: BattleState) => void;
  onComplete: (result: {
    winner: 'player' | 'enemy';
    fled: boolean;
    remainingArmy: Array<{ creatureId: string; count: number }>;
    manaSpent: number;
    battle: BattleState;
  }) => void;
}

const WALL_X = 7;

function battleHexCenter(x: number, y: number, cellW: number, cellH: number, ox: number, oy: number) {
  const shift = (y & 1) === 1 ? cellW * 0.5 : 0;
  return {
    cx: ox + x * cellW + shift + cellW * 0.5,
    cy: oy + y * cellH * 0.78 + cellH * 0.5,
  };
}

function isWallBlocking(battle: BattleState, x: number, y: number): number | null {
  if (!battle.isSiege || x !== WALL_X) return null;
  const seg = Math.min(4, Math.floor((y / BATTLE_H) * 5));
  return battle.walls[seg] > 0 ? seg : null;
}

function getReachableBattleHexes(battle: BattleState, stack: BattleStack): Set<string> {
  const def = CREATURES[stack.creatureId];
  const flying = def.traits.includes('flying');
  const speed = def.speed;
  const occupied = new Set(battle.stacks.filter(s => s.count > 0 && s.id !== stack.id).map(s => `${s.x},${s.y}`));
  const visited = new Map<string, number>();
  const startKey = `${stack.x},${stack.y}`;
  visited.set(startKey, 0);
  const queue: Array<{ x: number; y: number; d: number }> = [{ x: stack.x, y: stack.y, d: 0 }];
  const out = new Set<string>();

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.d >= speed) continue;
    for (const n of hexNeighbors(cur.x, cur.y, BATTLE_W, BATTLE_H)) {
      const k = `${n.x},${n.y}`;
      if (occupied.has(k)) continue;
      if (!flying && isWallBlocking(battle, n.x, n.y) !== null) continue;
      const nd = cur.d + 1;
      if (nd <= speed && nd < (visited.get(k) ?? Infinity)) {
        visited.set(k, nd);
        out.add(k);
        queue.push({ x: n.x, y: n.y, d: nd });
      }
    }
  }
  return out;
}

function calcStackDamage(attacker: BattleStack, defender: BattleStack, hero: Hero, ranged: boolean): number {
  const aDef = CREATURES[attacker.creatureId];
  const dDef = CREATURES[defender.creatureId];
  const atk = aDef.attack + (attacker.side === 'player' ? hero.attack : 4);
  const def = (dDef.defense + (defender.side === 'enemy' ? 2 : hero.defense)) * (defender.armorBroken ? 0.65 : 1) * (defender.defending ? 1.3 : 1);
  const roll = attacker.blessedTurns > 0
    ? aDef.damageMax * 1.2
    : aDef.damageMin + Math.random() * (aDef.damageMax - aDef.damageMin);
  const diff = atk - def;
  const mult = diff >= 0 ? 1 + diff * 0.05 : Math.max(0.35, 1 + diff * 0.04);
  const rangedPenalty = ranged ? 0.92 : 1;
  return Math.max(1, Math.round(roll * attacker.count * mult * rangedPenalty));
}

function applyDamage(stack: BattleStack, dmg: number): { updated: BattleStack; killed: number } {
  const totalHp = (stack.count - 1) * stack.maxHp + stack.currentHp;
  const left = Math.max(0, totalHp - dmg);
  if (left <= 0) {
    return {
      updated: { ...stack, count: 0, currentHp: 0 },
      killed: stack.count,
    };
  }
  const newCount = Math.ceil(left / stack.maxHp);
  const newHp = left - (newCount - 1) * stack.maxHp;
  return {
    updated: { ...stack, count: newCount, currentHp: newHp },
    killed: stack.count - newCount,
  };
}

function checkWinner(stacks: BattleStack[]): 'player' | 'enemy' | null {
  const pAlive = stacks.some(s => s.side === 'player' && s.count > 0);
  const eAlive = stacks.some(s => s.side === 'enemy' && s.count > 0);
  if (!eAlive) return 'player';
  if (!pAlive) return 'enemy';
  return null;
}

function buildInitiativeQueue(stacks: BattleStack[]): number[] {
  return stacks
    .filter(s => s.count > 0 && !s.stunned)
    .sort((a, b) => {
      const ia = CREATURES[a.creatureId].initiative;
      const ib = CREATURES[b.creatureId].initiative;
      if (ib !== ia) return ib - ia;
      return a.id - b.id;
    })
    .map(s => s.id);
}

export const BattleScreen: React.FC<BattleScreenProps> = ({
  battle,
  hero,
  onUpdateBattle,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [hoverHex, setHoverHex] = useState<{ x: number; y: number } | null>(null);
  const [floats, setFloats] = useState<FloatingText[]>([]);
  const [manaSpent, setManaSpent] = useState(0);
  const [showSpells, setShowSpells] = useState(false);
  const floatIdRef = useRef(1);
  const [projectile, setProjectile] = useState<{ x1: number; y1: number; x2: number; y2: number; color: string; start: number } | null>(null);

  const availMana = Math.max(0, hero.mana - manaSpent);
  const activeStack = battle.stacks.find(s => s.id === battle.activeStackId && s.count > 0) ?? null;
  const activeDef = activeStack ? CREATURES[activeStack.creatureId] : null;
  const isPlayerTurn = activeStack?.side === 'player' && !battle.winner;

  const reachable = useMemo(() => {
    if (!activeStack || !isPlayerTurn || battle.selectedSpellId) return new Set<string>();
    return getReachableBattleHexes(battle, activeStack);
  }, [battle, activeStack, isPlayerTurn]);

  const spawnFloat = useCallback((hx: number, hy: number, text: string, color: string) => {
    const id = floatIdRef.current++;
    setFloats(prev => [...prev.slice(-8), { id, hx, hy, text, color }]);
    setTimeout(() => {
      setFloats(prev => prev.filter(f => f.id !== id));
    }, 1050);
  }, []);

  // Advance turn queue & execute round-start War Machines + poison tick
  const advanceTurn = useCallback(
    (rawState: BattleState): BattleState => {
      const winner = checkWinner(rawState.stacks);
      if (winner) {
        if (winner === 'player') soundManager.playVictory();
        else soundManager.playDefeat();
        return { ...rawState, winner, activeStackId: null, selectedSpellId: null };
      }

      let stacks = [...rawState.stacks];
      let queue = rawState.queue.filter(id => stacks.some(s => s.id === id && s.count > 0));
      let round = rawState.round;
      let walls = [...rawState.walls];
      let heroCastThisRound = rawState.heroCastThisRound;
      const log = [...rawState.log];

      if (queue.length === 0) {
        round += 1;
        heroCastThisRound = false;
        // Tick poison / buffs / reset round flags
        stacks = stacks.map(s => {
          if (s.count <= 0) return s;
          let cur = {
            ...s,
            retaliated: false,
            defending: false,
            waited: false,
            acted: false,
            stunned: false,
            blessedTurns: Math.max(0, s.blessedTurns - 1),
          };
          if (cur.poisonTurns > 0) {
            const pDmg = Math.max(4, Math.round(cur.count * 2.5));
            const res = applyDamage(cur, pDmg);
            cur = { ...res.updated, poisonTurns: cur.poisonTurns - 1 };
            log.unshift(`Gift fügt ${CREATURES[cur.creatureId].name} ${pDmg} Schaden zu.`);
          }
          return cur;
        });

        // War Machine Phase (from v1.9.0 EldoriaWarlords!)
        if (hero.warMachines.includes('ballista')) {
          const targets = stacks.filter(s => s.side === 'enemy' && s.count > 0);
          if (targets.length > 0) {
            const t = targets[0];
            const dmg = 16 + hero.attack * 4;
            const res = applyDamage(t, dmg);
            stacks = stacks.map(s => (s.id === t.id ? res.updated : s));
            log.unshift(`Balliste feuert auf ${CREATURES[t.creatureId].name} (${dmg} Schaden).`);
          }
        }
        if (hero.warMachines.includes('tent')) {
          const injured = stacks.find(s => s.side === 'player' && s.count > 0 && s.currentHp < s.maxHp);
          if (injured) {
            const heal = 25;
            stacks = stacks.map(s =>
              s.id === injured.id ? { ...s, currentHp: Math.min(s.maxHp, s.currentHp + heal) } : s
            );
            log.unshift(`Heilzelt versorgt ${CREATURES[injured.creatureId].name} (+${heal} LP).`);
          }
        }
        if (rawState.isSiege && hero.warMachines.includes('catapult')) {
          const intact = walls.findIndex(w => w > 0);
          if (intact >= 0) {
            walls[intact] = Math.max(0, walls[intact] - 42);
            log.unshift(`Katapult trifft ${intact === 2 ? 'das Burgtor' : `Mauerabschnitt ${intact + 1}`} (-42 Haltbarkeit).`);
          }
        }

        const postRoundWin = checkWinner(stacks);
        if (postRoundWin) {
          if (postRoundWin === 'player') soundManager.playVictory();
          return {
            ...rawState,
            stacks,
            walls,
            round,
            heroCastThisRound,
            queue: [],
            activeStackId: null,
            winner: postRoundWin,
            log: log.slice(0, 20),
          };
        }

        queue = buildInitiativeQueue(stacks);
        log.unshift(`— Runde ${round} beginnt —`);
      }

      const nextId = queue[0] ?? null;
      return {
        ...rawState,
        stacks,
        walls,
        round,
        heroCastThisRound,
        queue: queue.slice(1),
        activeStackId: nextId,
        selectedSpellId: null,
        log: log.slice(0, 20),
      };
    },
    [hero]
  );

  // Execute an attack between two stacks (supports ranged, no_retaliation, abilities, floating damage!)
  const performAttack = useCallback(
    (b: BattleState, attacker: BattleStack, target: BattleStack, moveTo?: { x: number; y: number }): BattleState => {
      const aDef = CREATURES[attacker.creatureId];
      const tDef = CREATURES[target.creatureId];
      const dist = hexDistance(moveTo ?? attacker, target);
      const isRanged = aDef.shots > 0 && attacker.shotsLeft > 0 && dist > 1;

      if (isRanged) soundManager.playArrow();
      else soundManager.playStrike();

      setProjectile({
        x1: (moveTo ?? attacker).x,
        y1: (moveTo ?? attacker).y,
        x2: target.x,
        y2: target.y,
        color: attacker.side === 'player' ? '#6ce6f2' : '#ff814a',
        start: performance.now(),
      });

      const dmg = calcStackDamage(attacker, target, hero, isRanged);
      const hit = applyDamage(target, dmg);
      let updatedTarget = hit.updated;
      let updatedAttacker: BattleStack = {
        ...attacker,
        x: moveTo ? moveTo.x : attacker.x,
        y: moveTo ? moveTo.y : attacker.y,
        facing: target.x >= (moveTo?.x ?? attacker.x) ? 1 : -1,
        shotsLeft: isRanged ? Math.max(0, attacker.shotsLeft - 1) : attacker.shotsLeft,
        acted: true,
      };

      const log = [
        `${aDef.name} ${isRanged ? 'schießt auf' : 'greift an:'} ${tDef.name} — ${dmg} Schaden${hit.killed > 0 ? ` (${hit.killed} gefallen)` : ''}.`,
        ...b.log,
      ];

      spawnFloat(target.x, target.y, `-${dmg}`, attacker.side === 'player' ? '#ffe082' : '#ff7b72');

      // Special abilities from EldoriaWarlords v1.9.0
      if (updatedTarget.count > 0) {
        if (aDef.abilities.includes('stun_target') && Math.random() < 0.32) {
          updatedTarget = { ...updatedTarget, stunned: true };
          spawnFloat(target.x, target.y - 0.3, 'BETÄUBT', '#7de9ff');
          log.unshift(`${tDef.name} wurde von der Flut betäubt!`);
        }
        if (aDef.abilities.includes('poison_dot')) {
          updatedTarget = { ...updatedTarget, poisonTurns: 2 };
          spawnFloat(target.x, target.y - 0.3, 'GIFT', '#98e06c');
        }
        if (aDef.abilities.includes('breaks_shield')) {
          updatedTarget = { ...updatedTarget, armorBroken: true };
        }
      }
      if (aDef.abilities.includes('heal_self') && updatedAttacker.currentHp < updatedAttacker.maxHp) {
        updatedAttacker = { ...updatedAttacker, currentHp: Math.min(updatedAttacker.maxHp, updatedAttacker.currentHp + 5) };
      }

      // Retaliation (melee only, unless no_retaliation or already retaliated or stunned)
      if (
        !isRanged &&
        updatedTarget.count > 0 &&
        !updatedTarget.retaliated &&
        !updatedTarget.stunned &&
        !aDef.traits.includes('no_retaliation')
      ) {
        const retDmg = Math.round(calcStackDamage(updatedTarget, updatedAttacker, hero, false) * 0.72);
        const retHit = applyDamage(updatedAttacker, retDmg);
        updatedAttacker = retHit.updated;
        updatedTarget = { ...updatedTarget, retaliated: true };
        spawnFloat(updatedAttacker.x, updatedAttacker.y, `-${retDmg}`, '#ff9473');
        log.unshift(`${tDef.name} schlägt zurück (${retDmg} Schaden).`);
      }

      const stacks = b.stacks.map(s => {
        if (s.id === attacker.id) return updatedAttacker;
        if (s.id === target.id) return updatedTarget;
        return s;
      });

      return advanceTurn({ ...b, stacks, log: log.slice(0, 20) });
    },
    [advanceTurn, hero, spawnFloat]
  );

  // Automatic Enemy AI turn (delayed slightly so player reads the action)
  useEffect(() => {
    if (battle.winner || !activeStack || activeStack.side !== 'enemy') return;
    const timer = setTimeout(() => {
      const eDef = CREATURES[activeStack.creatureId];
      const targets = battle.stacks.filter(s => s.side === 'player' && s.count > 0);
      if (targets.length === 0) return;

      // Prefer ranged shot if available
      if (eDef.shots > 0 && activeStack.shotsLeft > 0) {
        const bestTarget = [...targets].sort((a, b) => a.count * CREATURES[a.creatureId].hp - b.count * CREATURES[b.creatureId].hp)[0];
        onUpdateBattle(performAttack(battle, activeStack, bestTarget));
        return;
      }

      // Check adjacent melee target
      const adj = targets.find(t => hexDistance(activeStack, t) <= 1);
      if (adj) {
        onUpdateBattle(performAttack(battle, activeStack, adj));
        return;
      }

      // Otherwise move toward closest player stack
      const reach = getReachableBattleHexes(battle, activeStack);
      const goal = [...targets].sort((a, b) => hexDistance(activeStack, a) - hexDistance(activeStack, b))[0];
      let bestHex: { x: number; y: number } | null = null;
      let bestD = hexDistance(activeStack, goal);
      reach.forEach(k => {
        const [x, y] = k.split(',').map(Number);
        const d = hexDistance({ x, y }, goal);
        if (d < bestD) {
          bestD = d;
          bestHex = { x, y };
        }
      });

      if (bestHex) {
        const bh: { x: number; y: number } = bestHex;
        if (hexDistance(bh, goal) <= 1) {
          onUpdateBattle(performAttack(battle, activeStack, goal, bh));
        } else {
          soundManager.playStep();
          const stacks = battle.stacks.map(s => (s.id === activeStack.id ? { ...s, x: bh.x, y: bh.y, acted: true } : s));
          onUpdateBattle(advanceTurn({ ...battle, stacks }));
        }
      } else {
        onUpdateBattle(advanceTurn(battle));
      }
    }, 620);
    return () => clearTimeout(timer);
  }, [battle, activeStack, onUpdateBattle, performAttack, advanceTurn]);

  // Cast hero spell handler
  const handleCastSpellAt = (spellId: string, targetStack?: BattleStack) => {
    const sp = SPELLS[spellId];
    if (!sp || battle.heroCastThisRound || availMana < sp.manaCost) return;

    let stacks = [...battle.stacks];
    const log = [...battle.log];
    setManaSpent(m => m + sp.manaCost);

    if (sp.target === 'mass_ally') {
      soundManager.playHeal();
      stacks = stacks.map(s =>
        s.side === 'player' && s.count > 0 ? { ...s, blessedTurns: sp.power } : s
      );
      log.unshift(`Nerissa wirkt ${sp.name}: alle Verbündeten gesegnet!`);
    } else if (sp.target === 'ally' && targetStack && targetStack.side === 'player') {
      soundManager.playHeal();
      const heal = sp.power + hero.magic * 12;
      const total = Math.min(
        targetStack.initialCount * targetStack.maxHp,
        (targetStack.count - 1) * targetStack.maxHp + targetStack.currentHp + heal
      );
      const nc = Math.ceil(total / targetStack.maxHp);
      const nhp = total - (nc - 1) * targetStack.maxHp;
      stacks = stacks.map(s => (s.id === targetStack.id ? { ...s, count: nc, currentHp: nhp } : s));
      spawnFloat(targetStack.x, targetStack.y, `+${heal} LP`, '#5ce0bd');
      log.unshift(`${sp.name} heilt ${CREATURES[targetStack.creatureId].name} (+${heal} LP).`);
    } else if ((sp.target === 'enemy' || sp.target === 'aoe_enemy') && targetStack && targetStack.side === 'enemy') {
      soundManager.playSpell();
      const dmg = sp.power + hero.magic * 14;
      const impacted =
        sp.target === 'aoe_enemy'
          ? stacks.filter(s => s.side === 'enemy' && s.count > 0 && hexDistance(s, targetStack) <= 1)
          : [targetStack];
      for (const imp of impacted) {
        const res = applyDamage(imp, imp.id === targetStack.id ? dmg : Math.round(dmg * 0.72));
        stacks = stacks.map(s => (s.id === imp.id ? res.updated : s));
        spawnFloat(imp.x, imp.y, `-${imp.id === targetStack.id ? dmg : Math.round(dmg * 0.72)}`, '#79ecff');
      }
      log.unshift(`${sp.name} trifft ${impacted.length} feindliche(n) Trupp(s)!`);
    }

    const winner = checkWinner(stacks);
    if (winner) {
      soundManager.playVictory();
      onUpdateBattle({
        ...battle,
        stacks,
        heroCastThisRound: true,
        selectedSpellId: null,
        winner,
        log: log.slice(0, 20),
      });
    } else {
      onUpdateBattle({
        ...battle,
        stacks,
        heroCastThisRound: true,
        selectedSpellId: null,
        log: log.slice(0, 20),
      });
    }
    setShowSpells(false);
  };

  // Auto-Resolve (intelligent quick simulation)
  const handleAutoResolve = () => {
    let cur = { ...battle, stacks: battle.stacks.map(s => ({ ...s })) };
    let guard = 0;
    while (!checkWinner(cur.stacks) && guard < 120) {
      guard++;
      const act = cur.stacks.find(s => s.id === cur.activeStackId && s.count > 0);
      if (!act) {
        cur = advanceTurn(cur);
        continue;
      }
      const foes = cur.stacks.filter(s => s.side !== act.side && s.count > 0);
      if (foes.length === 0) break;
      const target = foes[0];
      const dmg = calcStackDamage(act, target, hero, CREATURES[act.creatureId].shots > 0);
      const res = applyDamage(target, dmg);
      cur.stacks = cur.stacks.map(s => (s.id === target.id ? res.updated : s));
      cur = advanceTurn(cur);
    }
    const w = checkWinner(cur.stacks) ?? 'player';
    if (w === 'player') soundManager.playVictory();
    else soundManager.playDefeat();
    onUpdateBattle({
      ...cur,
      winner: w,
      activeStackId: null,
      log: ['Autorechner hat die Schlacht entschieden.', ...cur.log].slice(0, 20),
    });
  };

  // Pointer click on hex grid
  const handleCanvasClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || !wrapRef.current || !isPlayerTurn || !activeStack) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const cellW = Math.min(rect.width / (BATTLE_W + 0.7), (rect.height / (BATTLE_H * 0.78 + 0.6)) * 1.15);
    const cellH = cellW * 0.88;
    const gridW = (BATTLE_W + 0.5) * cellW;
    const gridH = (BATTLE_H * 0.78 + 0.3) * cellH;
    const ox = (rect.width - gridW) / 2;
    const oy = (rect.height - gridH) / 2 + 12;

    let hit: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (let y = 0; y < BATTLE_H; y++) {
      for (let x = 0; x < BATTLE_W; x++) {
        const c = battleHexCenter(x, y, cellW, cellH, ox, oy);
        const d = Math.hypot(px - c.cx, py - c.cy);
        if (d < cellW * 0.52 && d < bestD) {
          bestD = d;
          hit = { x, y };
        }
      }
    }
    if (!hit) return;

    const clickedStack = battle.stacks.find(s => s.count > 0 && s.x === hit!.x && s.y === hit!.y);

    // Spell targeting mode
    if (battle.selectedSpellId) {
      const sp = SPELLS[battle.selectedSpellId];
      if (sp.target === 'mass_ally') {
        handleCastSpellAt(sp.id);
      } else if (clickedStack) {
        handleCastSpellAt(sp.id, clickedStack);
      }
      return;
    }

    // Attack enemy stack (ranged or adjacent melee)
    if (clickedStack && clickedStack.side === 'enemy') {
      const canShoot = (activeDef?.shots ?? 0) > 0 && activeStack.shotsLeft > 0;
      const dist = hexDistance(activeStack, clickedStack);
      if (canShoot || dist <= 1) {
        onUpdateBattle(performAttack(battle, activeStack, clickedStack));
        return;
      }
      // Or rush to adjacent reachable hex and strike!
      const approach = hexNeighbors(clickedStack.x, clickedStack.y, BATTLE_W, BATTLE_H).find(n =>
        reachable.has(`${n.x},${n.y}`)
      );
      if (approach) {
        onUpdateBattle(performAttack(battle, activeStack, clickedStack, approach));
      }
      return;
    }

    // Siege wall attack
    const wallSeg = isWallBlocking(battle, hit.x, hit.y);
    if (wallSeg !== null && hexDistance(activeStack, hit) <= 1) {
      soundManager.playStrike();
      const walls = [...battle.walls];
      const dmg = Math.max(20, activeStack.count * 4);
      walls[wallSeg] = Math.max(0, walls[wallSeg] - dmg);
      spawnFloat(hit.x, hit.y, `-${dmg} Mauer`, '#f0c060');
      onUpdateBattle(
        advanceTurn({
          ...battle,
          walls,
          log: [`${CREATURES[activeStack.creatureId].name} erschüttert die Mauer (-${dmg}).`, ...battle.log].slice(0, 20),
        })
      );
      return;
    }

    // Move to reachable empty hex
    if (!clickedStack && reachable.has(`${hit.x},${hit.y}`)) {
      soundManager.playStep();
      const stacks = battle.stacks.map(s =>
        s.id === activeStack.id
          ? { ...s, x: hit!.x, y: hit!.y, facing: (hit!.x >= activeStack.x ? 1 : -1) as 1 | -1, acted: true }
          : s
      );
      onUpdateBattle(advanceTurn({ ...battle, stacks }));
    }
  };

  // Render crisp 11×9 Hex Tactical Canvas
  useEffect(() => {
    let raf = 0;
    const draw = (ts: number) => {
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (canvas && wrap) {
        const rect = wrap.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(300, Math.floor(rect.width));
        const h = Math.max(220, Math.floor(rect.height));
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr;
          canvas.height = h * dpr;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          const cellW = Math.min(w / (BATTLE_W + 0.7), (h / (BATTLE_H * 0.78 + 0.6)) * 1.15);
          const cellH = cellW * 0.88;
          const gridW = (BATTLE_W + 0.5) * cellW;
          const gridH = (BATTLE_H * 0.78 + 0.3) * cellH;
          const ox = (w - gridW) / 2;
          const oy = (h - gridH) / 2 + 12;

          // Draw hex grid tiles
          for (let y = 0; y < BATTLE_H; y++) {
            for (let x = 0; x < BATTLE_W; x++) {
              const { cx, cy } = battleHexCenter(x, y, cellW, cellH, ox, oy);
              const k = `${x},${y}`;
              const isReach = reachable.has(k);
              const isHov = hoverHex && hoverHex.x === x && hoverHex.y === y;
              const isWall = isWallBlocking(battle, x, y) !== null;

              ctx.beginPath();
              for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 180) * (60 * i - 30);
                const vx = cx + Math.cos(a) * cellW * 0.55;
                const vy = cy + Math.sin(a) * cellH * 0.55;
                if (i === 0) ctx.moveTo(vx, vy);
                else ctx.lineTo(vx, vy);
              }
              ctx.closePath();

              if (isWall) {
                ctx.fillStyle = 'rgba(72, 62, 58, 0.9)';
                ctx.strokeStyle = 'rgba(220, 155, 85, 0.65)';
              } else if (isReach) {
                ctx.fillStyle = 'rgba(70, 210, 195, 0.18)';
                ctx.strokeStyle = 'rgba(92, 232, 215, 0.55)';
              } else if (isHov) {
                ctx.fillStyle = 'rgba(240, 200, 110, 0.2)';
                ctx.strokeStyle = 'rgba(245, 212, 128, 0.85)';
              } else {
                ctx.fillStyle = 'rgba(10, 15, 22, 0.26)';
                ctx.strokeStyle = 'rgba(205, 175, 115, 0.18)';
              }
              ctx.lineWidth = isHov || isReach ? 1.8 : 1;
              ctx.fill();
              ctx.stroke();

              // Draw fortified bastion wall block if intact
              if (isWall) {
                ctx.fillStyle = '#3d3430';
                ctx.fillRect(cx - cellW * 0.34, cy - cellH * 0.36, cellW * 0.68, cellH * 0.66);
                ctx.strokeStyle = '#d4a359';
                ctx.lineWidth = 1.4;
                ctx.strokeRect(cx - cellW * 0.34, cy - cellH * 0.36, cellW * 0.68, cellH * 0.66);
                const seg = Math.min(4, Math.floor((y / BATTLE_H) * 5));
                ctx.fillStyle = '#f3d89c';
                ctx.font = '700 9px Plus Jakarta Sans, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(seg === 2 ? 'TOR' : 'MAUER', cx, cy - 2);
                ctx.fillText(`${battle.walls[seg]}`, cx, cy + 10);
              }
            }
          }

          // Draw stacks Y-sorted
          const liveStacks = battle.stacks.filter(s => s.count > 0).sort((a, b) => a.y - b.y);
          for (const st of liveStacks) {
            const { cx, cy } = battleHexCenter(st.x, st.y, cellW, cellH, ox, oy);
            const isActive = st.id === battle.activeStackId;
            const isPlayer = st.side === 'player';
            const pulse = Math.sin(ts * 0.006) * 2.5;
            const r = Math.min(cellW, cellH) * 0.4;

            if (isActive) {
              ctx.strokeStyle = '#f7d57c';
              ctx.lineWidth = 2.8;
              ctx.beginPath();
              ctx.arc(cx, cy, r + 5 + pulse * 0.6, 0, Math.PI * 2);
              ctx.stroke();
            }

            // Shield shadow
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.beginPath();
            ctx.ellipse(cx, cy + r * 0.72, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
            ctx.fill();

            // Unit medallion
            ctx.fillStyle = isPlayer ? '#103647' : '#3d1514';
            ctx.strokeStyle = isPlayer ? '#6be0ec' : '#eb6a4d';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Tier / glyph initial
            const def = CREATURES[st.creatureId];
            ctx.fillStyle = '#f5ead0';
            ctx.font = `700 ${Math.round(r * 0.72)}px Cinzel, serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(def.name.slice(0, 2).toUpperCase(), cx, cy - 1);
            ctx.textBaseline = 'alphabetic';

            // Crisp stack count badge
            const badgeText = `${st.count}`;
            ctx.font = '700 10px Plus Jakarta Sans, sans-serif';
            const bw = Math.max(24, ctx.measureText(badgeText).width + 10);
            ctx.fillStyle = '#0c121a';
            ctx.strokeStyle = isPlayer ? '#68d8e6' : '#e26a4e';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(cx - bw / 2, cy + r * 0.42, bw, 15, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#f8f0dc';
            ctx.fillText(badgeText, cx, cy + r * 0.42 + 11);

            // Status bars (HP + blessed/poison)
            const hpPct = st.currentHp / st.maxHp;
            ctx.fillStyle = '#18202c';
            ctx.fillRect(cx - r * 0.75, cy - r - 6, r * 1.5, 4);
            ctx.fillStyle = st.poisonTurns > 0 ? '#8ae05a' : isPlayer ? '#4ce0c0' : '#ef6c54';
            ctx.fillRect(cx - r * 0.75, cy - r - 6, r * 1.5 * hpPct, 4);
          }

          // Animated attack/projectile flash
          if (projectile) {
            const p = (ts - projectile.start) / 260;
            if (p <= 1) {
              const a = battleHexCenter(projectile.x1, projectile.y1, cellW, cellH, ox, oy);
              const b = battleHexCenter(projectile.x2, projectile.y2, cellW, cellH, ox, oy);
              ctx.strokeStyle = projectile.color;
              ctx.lineWidth = 3.5;
              ctx.globalAlpha = 1 - p;
              ctx.beginPath();
              ctx.moveTo(a.cx, a.cy);
              ctx.lineTo(a.cx + (b.cx - a.cx) * p, a.cy + (b.cy - a.cy) * p);
              ctx.stroke();
              ctx.globalAlpha = 1;
            }
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [battle, hoverHex, reachable, projectile]);

  const queuePreview = useMemo(() => {
    const ids = [
      ...(battle.activeStackId ? [battle.activeStackId] : []),
      ...battle.queue,
    ];
    return ids
      .map(id => battle.stacks.find(s => s.id === id && s.count > 0))
      .filter((s): s is BattleStack => Boolean(s))
      .slice(0, 8);
  }, [battle]);

  const bgUrl = battle.isSiege ? ASSETS.combatSiegeBg : ASSETS.combatCoastBg;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#06090f] overflow-hidden select-none">
      {/* Dark-fantasy oil-painting battlefield backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src={bgUrl}
          alt={battle.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#06090f]/80 via-transparent to-[#06090f]/90" />
      </div>

      {/* Top Initiative Bar */}
      <header className="relative z-10 px-4 py-2 ew-bar border-b flex items-center justify-between gap-3 overflow-x-auto">
        <div className="shrink-0">
          <div className="font-display text-sm sm:text-base font-bold ew-gold-text whitespace-nowrap">
            {battle.title}
          </div>
          <div className="text-[11px] text-[#b2bccb] tabular-nums whitespace-nowrap">
            Runde {battle.round} · Mana {availMana}/{hero.maxMana}
          </div>
        </div>

        {/* Turn Order Queue */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          {queuePreview.map((st, idx) => {
            const d = CREATURES[st.creatureId];
            return (
              <div
                key={`${st.id}-${idx}`}
                className={`relative shrink-0 rounded-md p-0.5 border ${
                  idx === 0
                    ? 'border-[#f5d27b] scale-105 bg-[#2a2214]'
                    : st.side === 'player'
                    ? 'border-[#4cb8c8]/40 bg-[#0d1f29]/85'
                    : 'border-[#c95343]/40 bg-[#2b1414]/85'
                }`}
                title={`${d.name} (${st.count})`}
              >
                <CreatureEmblem creatureId={d.id} factionId={d.factionId} className="w-7 h-7 sm:w-8 sm:h-8" />
                <span className="absolute -bottom-1 -right-1 text-[9px] font-bold px-1 rounded bg-[#0a0f16] text-[#f5e9ce] tabular-nums">
                  {st.count}
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={Boolean(battle.winner)}
          onClick={handleAutoResolve}
          className="px-3 min-h-[38px] rounded-md ew-btn text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
        >
          <Zap className="w-3.5 h-3.5 text-[#f0c766]" />
          <span className="hidden sm:inline">Autokampf</span>
        </button>
      </header>

      {/* Main 11×9 Hex Canvas */}
      <div ref={wrapRef} className="relative z-10 flex-1 min-h-0 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasClick}
          onPointerMove={e => {
            if (!canvasRef.current) return;
            const rect = canvasRef.current.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const cellW = Math.min(rect.width / (BATTLE_W + 0.7), (rect.height / (BATTLE_H * 0.78 + 0.6)) * 1.15);
            const cellH = cellW * 0.88;
            const ox = (rect.width - (BATTLE_W + 0.5) * cellW) / 2;
            const oy = (rect.height - (BATTLE_H * 0.78 + 0.3) * cellH) / 2 + 12;
            let hit: { x: number; y: number } | null = null;
            let best = Infinity;
            for (let y = 0; y < BATTLE_H; y++) {
              for (let x = 0; x < BATTLE_W; x++) {
                const c = battleHexCenter(x, y, cellW, cellH, ox, oy);
                const d = Math.hypot(px - c.cx, py - c.cy);
                if (d < cellW * 0.52 && d < best) {
                  best = d;
                  hit = { x, y };
                }
              }
            }
            setHoverHex(hit);
          }}
          className="w-full h-full block cursor-pointer"
        />

        {/* Floating Damage / Heal Numbers */}
        {floats.map(f => (
          <div
            key={f.id}
            style={{
              left: `${((f.hx + 0.8) / (BATTLE_W + 1)) * 100}%`,
              top: `${((f.hy + 0.4) / (BATTLE_H + 0.5)) * 100}%`,
              color: f.color,
            }}
            className="pointer-events-none absolute font-display font-bold text-sm sm:text-base drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] animate-float-up"
          >
            {f.text}
          </div>
        ))}

        {/* Spell Picker Drawer */}
        {showSpells && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 ew-frame rounded-xl p-3 flex flex-wrap items-center justify-center gap-2 max-w-[92vw]">
            {hero.spells.map(spId => {
              const sp = SPELLS[spId];
              if (!sp) return null;
              const disabled = battle.heroCastThisRound || availMana < sp.manaCost;
              return (
                <button
                  key={sp.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (sp.target === 'mass_ally') {
                      handleCastSpellAt(sp.id);
                    } else {
                      onUpdateBattle({ ...battle, selectedSpellId: sp.id });
                      setShowSpells(false);
                    }
                  }}
                  className="px-3 py-2 min-h-[44px] rounded-lg ew-btn text-left text-xs flex flex-col"
                >
                  <span className="font-display font-semibold text-[#f3dfb0] whitespace-nowrap">{sp.name}</span>
                  <span className="text-[10px] text-[#7edde8] tabular-nums">{sp.manaCost} Mana</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Action Bar + Compact Combat Log */}
      <footer className="relative z-10 px-4 py-2.5 ew-bar border-t flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#b5becc] max-w-[360px] truncate">
          <Swords className="w-4 h-4 text-[#e0bd6d] shrink-0" />
          <span className="truncate">{battle.log[0] ?? 'Wähle ein Zielfeld auf dem Hex-Feld.'}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!isPlayerTurn || battle.heroCastThisRound}
            onClick={() => {
              soundManager.playClick();
              setShowSpells(s => !s);
            }}
            className={`px-3.5 min-h-[42px] rounded-md text-xs font-semibold flex items-center gap-1.5 ${
              battle.selectedSpellId ? 'ew-btn-primary' : 'ew-btn'
            }`}
          >
            <Wand2 className="w-4 h-4 text-[#7ce6f2]" />
            <span>{battle.selectedSpellId ? 'Ziel wählen' : 'Zauber'}</span>
          </button>

          <button
            type="button"
            disabled={!isPlayerTurn}
            onClick={() => {
              if (!activeStack) return;
              soundManager.playClick();
              const stacks = battle.stacks.map(s => (s.id === activeStack.id ? { ...s, waited: true } : s));
              onUpdateBattle(advanceTurn({ ...battle, stacks, queue: [...battle.queue, activeStack.id] }));
            }}
            className="px-3.5 min-h-[42px] rounded-md ew-btn text-xs font-semibold flex items-center gap-1.5"
          >
            <Hourglass className="w-4 h-4 text-[#e5bf6b]" />
            <span>Warten</span>
          </button>

          <button
            type="button"
            disabled={!isPlayerTurn}
            onClick={() => {
              if (!activeStack) return;
              soundManager.playClick();
              const stacks = battle.stacks.map(s => (s.id === activeStack.id ? { ...s, defending: true, acted: true } : s));
              onUpdateBattle(
                advanceTurn({
                  ...battle,
                  stacks,
                  log: [`${CREATURES[activeStack.creatureId].name} geht in Verteidigung (+30% VER).`, ...battle.log].slice(0, 20),
                })
              );
            }}
            className="px-3.5 min-h-[42px] rounded-md ew-btn text-xs font-semibold flex items-center gap-1.5"
          >
            <Shield className="w-4 h-4 text-[#6cd8e8]" />
            <span>Schutz</span>
          </button>

          <button
            type="button"
            disabled={Boolean(battle.winner)}
            onClick={() => {
              soundManager.playDefeat();
              onComplete({
                winner: 'enemy',
                fled: true,
                remainingArmy: battle.stacks
                  .filter(s => s.side === 'player' && s.count > 0)
                  .map(s => ({ creatureId: s.creatureId, count: s.count })),
                manaSpent,
                battle,
              });
            }}
            className="px-3 min-h-[42px] rounded-md ew-btn text-xs flex items-center gap-1.5 text-[#df9a88]"
            aria-label="Rückzug"
          >
            <Flag className="w-4 h-4" />
            <span className="hidden sm:inline">Rückzug</span>
          </button>
        </div>
      </footer>

      {/* Victory / Defeat Result Curtain */}
      {battle.winner && (
        <div className="absolute inset-0 z-40 bg-[#05080d]/85 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="ew-frame rounded-2xl p-8 max-w-md w-full text-center space-y-5">
            {battle.winner === 'player' ? (
              <>
                <Trophy className="w-12 h-12 mx-auto text-[#f0c766]" />
                <h2 className="font-display text-2xl font-bold ew-gold-text">Sieg errungen</h2>
                <p className="text-sm text-[#c8c2b3]">
                  Deine Flotte hat <strong className="text-[#f4e5bf]">{battle.enemyName}</strong> bezwungen und{' '}
                  <strong className="text-[#f4d47c] tabular-nums">{battle.xpReward} EP</strong> verdient.
                </p>
              </>
            ) : (
              <>
                <Sparkles className="w-12 h-12 mx-auto text-[#e06652]" />
                <h2 className="font-display text-2xl font-bold text-[#ef8d7d]">Niederlage</h2>
                <p className="text-sm text-[#c8c2b3]">
                  Deine Truppen mussten weichen. Sammle neue Verstärkungen in Perlennest.
                </p>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onComplete({
                  winner: battle.winner!,
                  fled: false,
                  remainingArmy: battle.stacks
                    .filter(s => s.side === 'player' && s.count > 0)
                    .map(s => ({ creatureId: s.creatureId, count: s.count })),
                  manaSpent,
                  battle,
                });
              }}
              className="w-full min-h-[46px] rounded-lg ew-btn-primary font-display font-bold text-sm"
            >
              Weiter zur Weltkarte
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
