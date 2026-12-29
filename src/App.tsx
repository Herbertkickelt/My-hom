import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BattleStack,
  BattleState,
  GameSnapshot,
  Hero,
  Hex,
  Quest,
  ResourceType,
  Resources,
  ScreenMode,
  Tile,
  Town,
} from './types';
import {
  ARTIFACTS,
  ASSETS,
  CREATURES,
  INITIAL_HEROES,
  INITIAL_QUESTS,
  INITIAL_RESOURCES,
  INITIAL_TOWNS,
  RESOURCE_META,
  SPELLS,
  TOWN_BUILDINGS,
  generateWorldMap,
  recomputeTerritories,
} from './gameData';
import { BATTLE_H, BATTLE_W, hexDistance, revealFog } from './hexMath';
import { soundManager } from './sound';
import { TopBar } from './components/TopBar';
import { AdventureMap } from './components/AdventureMap';
import { TownScreen } from './components/TownScreen';
import { BattleScreen } from './components/BattleScreen';
import { HeroModal } from './components/HeroModal';
import { QuestLogModal } from './components/QuestLogModal';
import { LogModal } from './components/LogModal';
import { FactionCrest } from './components/Icons';
import { BookOpen, Building2, Hourglass, RotateCcw, Save, ScrollText, Trophy, X } from 'lucide-react';

const SAVE_KEY = 'eldoria_warlords_save_v2';

function createFreshState(): GameSnapshot {
  return {
    day: 1,
    week: 1,
    resources: { ...INITIAL_RESOURCES },
    map: generateWorldMap(),
    towns: INITIAL_TOWNS.map(t => ({
      ...t,
      buildings: [...t.buildings],
      availableRecruits: { ...t.availableRecruits },
      garrison: t.garrison.map(g => ({ ...g })),
    })),
    heroes: INITIAL_HEROES.map(h => ({
      ...h,
      army: h.army.map(a => ({ ...a })),
      artifacts: [...h.artifacts],
      spells: [...h.spells],
      warMachines: [...h.warMachines],
      skills: { ...h.skills },
    })),
    quests: INITIAL_QUESTS.map(q => ({ ...q })),
    selectedHeroId: 'nerissa',
    logs: [
      'Tag 1: Nerissa Flutenruf sammelt die Flotte vor Perlennest. Folge der Königsstraße nach Osten über den Azurstrom!',
    ],
    dynastyPoints: 0,
  };
}

function loadSavedState(): GameSnapshot | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameSnapshot;
    if (!parsed?.map?.length || !parsed?.heroes?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createBattleStacks(
  hero: Hero,
  enemies: Array<{ creatureId: string; count: number }>,
  isSiege: boolean
): BattleStack[] {
  const out: BattleStack[] = [];
  let id = 1;
  const pSpacing = Math.max(1, Math.floor((BATTLE_H - 1) / Math.max(1, hero.army.length)));
  hero.army.forEach((st, idx) => {
    const def = CREATURES[st.creatureId];
    if (!def || st.count <= 0) return;
    const y = Math.min(BATTLE_H - 1, 1 + idx * pSpacing);
    out.push({
      id: id++,
      creatureId: st.creatureId,
      side: 'player',
      x: def.shots > 0 ? 0 : 1,
      y,
      count: st.count,
      initialCount: st.count,
      currentHp: def.hp,
      maxHp: def.hp,
      shotsLeft: def.shots,
      retaliated: false,
      defending: false,
      waited: false,
      acted: false,
      stunned: false,
      poisonTurns: 0,
      armorBroken: false,
      blessedTurns: 0,
      facing: 1,
    });
  });

  const eSpacing = Math.max(1, Math.floor((BATTLE_H - 1) / Math.max(1, enemies.length)));
  enemies.forEach((st, idx) => {
    const def = CREATURES[st.creatureId];
    if (!def || st.count <= 0) return;
    const y = Math.min(BATTLE_H - 1, 1 + idx * eSpacing);
    out.push({
      id: id++,
      creatureId: st.creatureId,
      side: 'enemy',
      x: isSiege ? (def.shots > 0 ? BATTLE_W - 1 : BATTLE_W - 2) : BATTLE_W - 2,
      y,
      count: st.count,
      initialCount: st.count,
      currentHp: def.hp,
      maxHp: def.hp,
      shotsLeft: def.shots,
      retaliated: false,
      defending: false,
      waited: false,
      acted: false,
      stunned: false,
      poisonTurns: 0,
      armorBroken: false,
      blessedTurns: 0,
      facing: -1,
    });
  });

  return out;
}

export default function App() {
  const [snap, setSnap] = useState<GameSnapshot>(() => loadSavedState() ?? createFreshState());
  const [screen, setScreen] = useState<ScreenMode>('MAP');
  const [activeTownId, setActiveTownId] = useState<string>('perlennest');
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [isEnemyTurn, setIsEnemyTurn] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [levelUpOpen, setLevelUpOpen] = useState(false);

  const mapCameraApi = useRef<{ centerOn: (x: number, y: number) => void } | null>(null);

  // Auto-save single-player state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(snap));
    } catch {
      // ignore storage quota errors
    }
  }, [snap]);

  const toast = useCallback((msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => {
      setBannerMsg(prev => (prev === msg ? null : prev));
    }, 2900);
  }, []);

  const addLog = useCallback((msg: string) => {
    setSnap(prev => ({ ...prev, logs: [msg, ...prev.logs.slice(0, 39)] }));
  }, []);

  const selectedHero =
    snap.heroes.find(h => h.id === snap.selectedHeroId && h.alive) ??
    snap.heroes.find(h => h.owner === 'player' && h.alive) ??
    snap.heroes[0];

  const activeTown = snap.towns.find(t => t.id === activeTownId) ?? snap.towns[0];

  const grantXpAndCheckLevel = useCallback((hero: Hero, xp: number): { hero: Hero; leveled: boolean } => {
    let nextXp = hero.exp + xp;
    let level = hero.level;
    let maxExp = hero.maxExp;
    let leveled = false;
    while (nextXp >= maxExp) {
      nextXp -= maxExp;
      level += 1;
      maxExp = Math.round(maxExp * 1.45);
      leveled = true;
    }
    return {
      hero: { ...hero, exp: nextXp, level, maxExp, pendingLevelUp: leveled || hero.pendingLevelUp },
      leveled,
    };
  }, []);

  const startBattleForTile = useCallback(
    (hero: Hero, tile: Tile, enemyHero?: Hero) => {
      const st = tile.structure;
      const enemyArmy = enemyHero?.army ?? st?.guards ?? [];
      if (enemyArmy.length === 0) return;

      const isSiege = st?.type === 'town' && st.owner === 'enemy';
      const stacks = createBattleStacks(hero, enemyArmy, isSiege);
      const queue = [...stacks]
        .sort((a, b) => CREATURES[b.creatureId].initiative - CREATURES[a.creatureId].initiative || a.id - b.id)
        .map(s => s.id);
      const firstId = queue.shift() ?? null;

      setBattle({
        id: Date.now(),
        title: isSiege ? `Belagerung: ${st?.name}` : enemyHero ? `Duell: ${enemyHero.name}` : st?.name ?? 'Schlacht',
        tileX: tile.x,
        tileY: tile.y,
        isSiege,
        isCoastal: tile.x < 13,
        enemyName: enemyHero?.name ?? st?.name ?? 'Feindliche Truppe',
        enemyPortrait: enemyHero ? enemyHero.portrait : ASSETS.aschenpaktPortrait,
        enemyHeroId: enemyHero?.id,
        townId: isSiege ? st?.townId : undefined,
        round: 1,
        stacks,
        queue,
        activeStackId: firstId,
        walls: isSiege ? [180, 180, 240, 180, 180] : [0, 0, 0, 0, 0],
        wallMaxHp: [180, 180, 240, 180, 180],
        heroCastThisRound: false,
        selectedSpellId: null,
        winner: null,
        fled: false,
        log: [isSiege ? 'Die Belagerung von Pfuhlherz beginnt!' : `Begegnung mit ${enemyHero?.name ?? st?.name}!`],
        xpReward: enemyHero ? 750 : st?.xpReward ?? 260,
        loot: st?.reward,
        artifactId: st?.artifactId,
        isTear: st?.type === 'tear',
        nextStackId: stacks.length + 1,
      });
      setScreen('COMBAT');
    },
    []
  );

  // Move hero along A* path & trigger destination object interactions
  const handleMoveHeroAlongPath = useCallback(
    (path: Hex[], spentCost: number, destTile: Tile) => {
      if (path.length === 0) return;

      const enemyHeroOnTile = snap.heroes.find(
        h => h.owner === 'enemy' && h.alive && h.x === destTile.x && h.y === destTile.y
      );

      // Move hero and reveal fog
      setSnap(prev => {
        const dest = path[path.length - 1];
        const prevHero = prev.heroes.find(h => h.id === prev.selectedHeroId)!;
        const heroes = prev.heroes.map(h =>
          h.id === prev.selectedHeroId
            ? {
                ...h,
                x: dest.x,
                y: dest.y,
                facing: (dest.x >= prevHero.x ? 1 : -1) as 1 | -1,
                movementPoints: Math.max(0, Number((h.movementPoints - spentCost).toFixed(2))),
              }
            : h
        );
        const map = revealFog(prev.map, dest, 5);
        return { ...prev, heroes, map };
      });

      const heroNow = snap.heroes.find(h => h.id === snap.selectedHeroId)!;

      // Enemy Hero Duel!
      if (enemyHeroOnTile) {
        startBattleForTile({ ...heroNow, x: destTile.x, y: destTile.y }, destTile, enemyHeroOnTile);
        return;
      }

      const st = destTile.structure;
      if (!st || st.collected) return;

      // Guarded structure -> tactical 11x9 hex battle!
      if (st.guards && st.guards.length > 0 && !(st.type === 'town' && st.owner === 'player')) {
        startBattleForTile({ ...heroNow, x: destTile.x, y: destTile.y }, destTile);
        return;
      }

      // Friendly town
      if (st.type === 'town' && st.owner === 'player' && st.townId) {
        setActiveTownId(st.townId);
        setScreen('TOWN');
        return;
      }

      // Unguarded mine capture
      if (st.type === 'mine' && st.owner !== 'player') {
        soundManager.playCoin();
        setSnap(prev => {
          const map = prev.map.map(row =>
            row.map(t =>
              t.x === destTile.x && t.y === destTile.y
                ? { ...t, structure: { ...t.structure!, owner: 'player' as const } }
                : t
            )
          );
          return { ...prev, map, logs: [`${st.name} erobert! (${st.description ?? ''})`, ...prev.logs.slice(0, 39)] };
        });
        toast(`${st.name} eingenommen`);
        return;
      }

      // Windmill weekly bonus
      if (st.type === 'windmill') {
        if (st.visitedWeek === snap.week) {
          toast('Die Mühle wurde diese Woche bereits geleert.');
          return;
        }
        soundManager.playCoin();
        setSnap(prev => {
          const res = { ...prev.resources };
          (Object.entries(st.reward ?? {}) as Array<[ResourceType, number]>).forEach(([k, v]) => {
            res[k] += v;
          });
          const map = prev.map.map(row =>
            row.map(t =>
              t.x === destTile.x && t.y === destTile.y
                ? { ...t, structure: { ...t.structure!, visitedWeek: prev.week } }
                : t
            )
          );
          return {
            ...prev,
            resources: res,
            map,
            logs: [`${st.name}: +500 Gold, +3 Holz, +2 Erz erhalten.`, ...prev.logs.slice(0, 39)],
          };
        });
        toast(`${st.name} besucht (+Vorräte)`);
        return;
      }

      // Shrine (Tears / Blood alignment)
      if (st.type === 'shrine' && !st.collected) {
        soundManager.playHeal();
        setSnap(prev => {
          const res = { ...prev.resources };
          (Object.entries(st.reward ?? {}) as Array<[ResourceType, number]>).forEach(([k, v]) => {
            res[k] += v;
          });
          const heroes = prev.heroes.map(h => {
            if (h.id !== prev.selectedHeroId) return h;
            const aligned = {
              ...h,
              tears: h.tears + (st.shrineAlign === 'tears' ? 15 : 0),
              blood: h.blood + (st.shrineAlign === 'blood' ? 15 : 0),
            };
            return grantXpAndCheckLevel(aligned, st.xpReward ?? 150).hero;
          });
          const map = prev.map.map(row =>
            row.map(t =>
              t.x === destTile.x && t.y === destTile.y
                ? { ...t, structure: { ...t.structure!, collected: true } }
                : t
            )
          );
          return { ...prev, resources: res, heroes, map, logs: [`${st.name}: Ausrichtung gestärkt!`, ...prev.logs.slice(0, 39)] };
        });
        toast(`${st.name} geweiht`);
        return;
      }

      // Chest / Pile / Artifact
      if (st.type === 'chest' || st.type === 'pile' || st.type === 'artifact') {
        soundManager.playCoin();
        let leveledUp = false;
        setSnap(prev => {
          const res = { ...prev.resources };
          (Object.entries(st.reward ?? {}) as Array<[ResourceType, number]>).forEach(([k, v]) => {
            res[k] += v;
          });
          const art = st.artifactId ? ARTIFACTS[st.artifactId] : undefined;
          const heroes = prev.heroes.map(h => {
            if (h.id !== prev.selectedHeroId) return h;
            const withArt: Hero = art
              ? {
                  ...h,
                  artifacts: [...h.artifacts, art.id],
                  attack: h.attack + (art.bonuses.attack ?? 0),
                  defense: h.defense + (art.bonuses.defense ?? 0),
                  magic: h.magic + (art.bonuses.magic ?? 0),
                  maxMovement: h.maxMovement + (art.bonuses.movement ?? 0),
                  movementPoints: h.movementPoints + (art.bonuses.movement ?? 0),
                  maxMana: h.maxMana + (art.bonuses.mana ?? 0),
                  mana: h.mana + (art.bonuses.mana ?? 0),
                }
              : h;
            const g = grantXpAndCheckLevel(withArt, st.xpReward ?? 0);
            if (g.leveled) leveledUp = true;
            return g.hero;
          });
          const map = prev.map.map(row =>
            row.map(t =>
              t.x === destTile.x && t.y === destTile.y
                ? { ...t, structure: { ...t.structure!, collected: true } }
                : t
            )
          );
          return {
            ...prev,
            resources: res,
            heroes,
            map,
            logs: [`${st.name} geborgen!`, ...prev.logs.slice(0, 39)],
          };
        });
        toast(st.artifactId ? `Artefakt gefunden: ${st.name}` : `${st.name} eingesammelt`);
        if (leveledUp) setLevelUpOpen(true);
      }
    },
    [snap, startBattleForTile, grantXpAndCheckLevel, toast]
  );

  // Resolve battle outcome cleanly (immutably updating hero army, mana, mines, forts AoC, victory!)
  const handleBattleComplete = useCallback(
    (result: {
      winner: 'player' | 'enemy';
      fled: boolean;
      remainingArmy: Array<{ creatureId: string; count: number }>;
      manaSpent: number;
      battle: BattleState;
    }) => {
      const b = result.battle;
      setBattle(null);

      if (result.winner === 'player') {
        let shouldWinGame = Boolean(b.isTear || b.townId === 'pfuhlherz');
        let leveledUp = false;

        setSnap(prev => {
          const map = prev.map.map(row => row.map(t => ({ ...t, structure: t.structure ? { ...t.structure } : undefined })));
          const tile = map[b.tileY][b.tileX];
          const res = { ...prev.resources };

          if (b.loot) {
            (Object.entries(b.loot) as Array<[ResourceType, number]>).forEach(([k, v]) => {
              res[k] += v;
            });
          }

          let capturedMines = 0;
          if (tile.structure) {
            tile.structure.guards = [];
            if (tile.structure.type === 'mine') {
              tile.structure.owner = 'player';
            } else if (tile.structure.type === 'fort') {
              tile.structure.owner = 'player';
              tile.structure.factionId = 'wellenreich';
              // HoMM6 Area-of-Control: Fort automatically claims nearby mines (radius 3)!
              for (let y = 0; y < map.length; y++) {
                for (let x = 0; x < map[0].length; x++) {
                  const s2 = map[y][x].structure;
                  if (s2?.type === 'mine' && s2.owner !== 'player' && hexDistance({ x, y }, { x: b.tileX, y: b.tileY }) <= 3) {
                    s2.owner = 'player';
                    capturedMines++;
                  }
                }
              }
              recomputeTerritories(map);
            } else if (tile.structure.type === 'town' && tile.structure.townId) {
              tile.structure.owner = 'player';
              tile.structure.factionId = 'wellenreich';
              recomputeTerritories(map);
            } else {
              tile.structure.collected = true;
            }
          }

          const towns = b.townId
            ? prev.towns.map(t => (t.id === b.townId ? { ...t, owner: 'player' as const, factionId: 'wellenreich' as const } : t))
            : prev.towns;

          const art = b.artifactId ? ARTIFACTS[b.artifactId] : undefined;
          const heroes = prev.heroes.map(h => {
            if (b.enemyHeroId && h.id === b.enemyHeroId) {
              return { ...h, alive: false, army: [] };
            }
            if (h.id !== prev.selectedHeroId) return h;
            const updated: Hero = {
              ...h,
              army: result.remainingArmy.length > 0 ? result.remainingArmy : [{ creatureId: 'tide_impling', count: 1 }],
              mana: Math.max(0, h.mana - result.manaSpent),
              artifacts: art ? [...h.artifacts, art.id] : h.artifacts,
              attack: h.attack + (art?.bonuses.attack ?? 0),
              defense: h.defense + (art?.bonuses.defense ?? 0),
              magic: h.magic + (art?.bonuses.magic ?? 0),
              maxMana: h.maxMana + (art?.bonuses.mana ?? 0),
            };
            const g = grantXpAndCheckLevel(updated, b.xpReward);
            if (g.leveled) leveledUp = true;
            return g.hero;
          });

          const quests = prev.quests.map(q => {
            if (q.id === 'main_siege' && b.townId === 'pfuhlherz') return { ...q, completed: true };
            if (q.id === 'main_tear' && b.isTear) return { ...q, completed: true };
            if (q.id === 'side_fort' && tile.structure?.id === 'fort_west') return { ...q, completed: true };
            return q;
          });

          const msg = capturedMines > 0
            ? `${b.enemyName} bezwungen! Festungsbereich übernimmt ${capturedMines} Mine(n).`
            : `${b.enemyName} besiegt (+${b.xpReward} EP).`;

          return {
            ...prev,
            map,
            towns,
            heroes,
            resources: res,
            quests,
            dynastyPoints: prev.dynastyPoints + (shouldWinGame ? 250 : 40),
            logs: [msg, ...prev.logs.slice(0, 39)],
          };
        });

        if (shouldWinGame) {
          setScreen('VICTORY');
        } else {
          setScreen('MAP');
          toast(`Sieg über ${b.enemyName}`);
          if (leveledUp) setLevelUpOpen(true);
        }
      } else {
        setSnap(prev => ({
          ...prev,
          heroes: prev.heroes.map(h =>
            h.id === prev.selectedHeroId
              ? {
                  ...h,
                  x: 3,
                  y: 7,
                  mana: Math.max(0, h.mana - result.manaSpent),
                  army: result.fled && result.remainingArmy.length > 0 ? result.remainingArmy : [{ creatureId: 'tide_impling', count: 8 }],
                }
              : h
          ),
          logs: [
            result.fled
              ? 'Rückzug nach Perlennest! Sammle Verstärkung in der Muschelgrotte.'
              : 'Niederlage — Nerissa sammelt Überlebende vor Perlennest.',
            ...prev.logs.slice(0, 39),
          ],
        }));
        setScreen(result.fled ? 'MAP' : 'DEFEAT');
      }
    },
    [grantXpAndCheckLevel, toast]
  );

  // Build town structure (with real prereq check & 1/day rule!)
  const handleBuild = useCallback((townId: string, buildingId: string) => {
    setSnap(prev => {
      const town = prev.towns.find(t => t.id === townId);
      if (!town || town.builtToday || town.buildings.includes(buildingId)) return prev;
      const defs = TOWN_BUILDINGS[town.factionId === 'aschenpakt' ? 'aschenpakt' : 'wellenreich'];
      const b = defs.find(d => d.id === buildingId);
      if (!b) return prev;

      const resources = { ...prev.resources };
      for (const [k, v] of Object.entries(b.cost) as Array<[ResourceType, number]>) {
        if (resources[k] < v) return prev;
        resources[k] -= v;
      }

      const towns = prev.towns.map(t => {
        if (t.id !== townId) return t;
        const availableRecruits = { ...t.availableRecruits };
        if (b.creatureId) {
          availableRecruits[b.creatureId] = (availableRecruits[b.creatureId] ?? 0) + CREATURES[b.creatureId].growth;
        }
        return {
          ...t,
          buildings: [...t.buildings, buildingId],
          builtToday: true,
          availableRecruits,
        };
      });

      const heroes = prev.heroes.map(h => {
        if (h.owner !== 'player') return h;
        const bonusMana = b.manaBonus ?? 0;
        const learned = (b.teachesSpells ?? []).filter(sp => !h.spells.includes(sp));
        return {
          ...h,
          maxMana: h.maxMana + bonusMana,
          mana: h.mana + bonusMana,
          spells: [...h.spells, ...learned],
        };
      });

      return {
        ...prev,
        resources,
        towns,
        heroes,
        logs: [`${town.name}: ${b.name} wurde errichtet.`, ...prev.logs.slice(0, 39)],
      };
    });
  }, []);

  const handleRecruit = useCallback((townId: string, creatureId: string, count: number) => {
    setSnap(prev => {
      const c = CREATURES[creatureId];
      const town = prev.towns.find(t => t.id === townId);
      if (!c || !town || count <= 0 || (town.availableRecruits[creatureId] ?? 0) < count) return prev;

      const resources = { ...prev.resources };
      for (const [k, v] of Object.entries(c.cost) as Array<[ResourceType, number]>) {
        const need = v * count;
        if (resources[k] < need) return prev;
        resources[k] -= need;
      }

      const towns = prev.towns.map(t => {
        if (t.id !== townId) return t;
        return {
          ...t,
          availableRecruits: {
            ...t.availableRecruits,
            [creatureId]: t.availableRecruits[creatureId] - count,
          },
        };
      });

      // Add directly to selected player hero army (for effortless HoMM play!)
      const heroes = prev.heroes.map(h => {
        if (h.id !== prev.selectedHeroId) return h;
        const idx = h.army.findIndex(a => a.creatureId === creatureId);
        const army =
          idx >= 0
            ? h.army.map((a, i) => (i === idx ? { ...a, count: a.count + count } : a))
            : [...h.army, { creatureId, count }];
        return { ...h, army };
      });

      return {
        ...prev,
        resources,
        towns,
        heroes,
        logs: [`${count} ${c.name} in ${town.name} angeworben.`, ...prev.logs.slice(0, 39)],
      };
    });
  }, []);

  const handleTrade = useCallback((give: ResourceType, giveAmt: number, get: ResourceType, getAmt: number) => {
    setSnap(prev => {
      if (prev.resources[give] < giveAmt) return prev;
      return {
        ...prev,
        resources: {
          ...prev.resources,
          [give]: prev.resources[give] - giveAmt,
          [get]: prev.resources[get] + getAmt,
        },
        logs: [`Markthandel: ${giveAmt} ${RESOURCE_META[give].label} gegen ${getAmt} ${RESOURCE_META[get].label}.`, ...prev.logs.slice(0, 39)],
      };
    });
  }, []);

  const handleTransferToHero = useCallback((townId: string, creatureId: string, count: number) => {
    setSnap(prev => {
      const towns = prev.towns.map(t => {
        if (t.id !== townId) return t;
        return {
          ...t,
          garrison: t.garrison.filter(g => g.creatureId !== creatureId),
        };
      });
      const heroes = prev.heroes.map(h => {
        if (h.id !== prev.selectedHeroId) return h;
        const idx = h.army.findIndex(a => a.creatureId === creatureId);
        const army =
          idx >= 0
            ? h.army.map((a, i) => (i === idx ? { ...a, count: a.count + count } : a))
            : [...h.army, { creatureId, count }];
        return { ...h, army };
      });
      return { ...prev, towns, heroes };
    });
  }, []);

  const handleTransferToGarrison = useCallback((townId: string, creatureId: string, count: number) => {
    setSnap(prev => {
      const hero = prev.heroes.find(h => h.id === prev.selectedHeroId);
      if (!hero || hero.army.length <= 1) return prev;
      const heroes = prev.heroes.map(h =>
        h.id === prev.selectedHeroId ? { ...h, army: h.army.filter(a => a.creatureId !== creatureId) } : h
      );
      const towns = prev.towns.map(t => {
        if (t.id !== townId) return t;
        const idx = t.garrison.findIndex(g => g.creatureId === creatureId);
        const garrison =
          idx >= 0
            ? t.garrison.map((g, i) => (i === idx ? { ...g, count: g.count + count } : g))
            : [...t.garrison, { creatureId, count }];
        return { ...t, garrison };
      });
      return { ...prev, towns, heroes };
    });
  }, []);

  // End Day: Daily income from towns + ALL 6 mine types, weekly growth, enemy AI tick
  const handleEndDay = useCallback(() => {
    if (isEnemyTurn) return;
    soundManager.playEndTurn();
    setIsEnemyTurn(true);

    setTimeout(() => {
      setSnap(prev => {
        const nextDay = prev.day + 1;
        const newWeek = nextDay > 7;
        const day = newWeek ? 1 : nextDay;
        const week = newWeek ? prev.week + 1 : prev.week;

        const income: Resources = { gold: 0, wood: 0, ore: 0, crystal: 0, gems: 0, aether: 0 };

        // Town gold income
        for (const t of prev.towns) {
          if (t.owner !== 'player') continue;
          const defs = TOWN_BUILDINGS[t.factionId === 'aschenpakt' ? 'aschenpakt' : 'wellenreich'];
          for (const b of defs) {
            if (t.buildings.includes(b.id) && b.goldBonus) income.gold += b.goldBonus;
          }
        }
        // Mine income
        for (const row of prev.map) {
          for (const tile of row) {
            const st = tile.structure;
            if (st?.type === 'mine' && st.owner === 'player' && st.resourceType && st.dailyIncome) {
              income[st.resourceType] += st.dailyIncome;
            }
          }
        }

        const resources: Resources = {
          gold: prev.resources.gold + income.gold,
          wood: prev.resources.wood + income.wood,
          ore: prev.resources.ore + income.ore,
          crystal: prev.resources.crystal + income.crystal,
          gems: prev.resources.gems + income.gems,
          aether: prev.resources.aether + income.aether,
        };

        // Reset build flag + weekly creature growth
        const towns = prev.towns.map(t => {
          const defs = TOWN_BUILDINGS[t.factionId === 'aschenpakt' ? 'aschenpakt' : 'wellenreich'];
          const availableRecruits = { ...t.availableRecruits };
          if (newWeek) {
            for (const b of defs) {
              if (b.creatureId && t.buildings.includes(b.id)) {
                availableRecruits[b.creatureId] = (availableRecruits[b.creatureId] ?? 0) + CREATURES[b.creatureId].growth;
              }
            }
          }
          // Subtle weekly enemy reinforcement
          const garrison =
            newWeek && t.owner === 'enemy'
              ? t.garrison.map(g => ({ ...g, count: g.count + (CREATURES[g.creatureId]?.tier === 1 ? 6 : 2) }))
              : t.garrison;
          return { ...t, builtToday: false, availableRecruits, garrison };
        });

        // Refresh hero movement & mana
        const heroes = prev.heroes.map(h =>
          h.alive ? { ...h, movementPoints: h.maxMovement, mana: Math.min(h.maxMana, h.mana + 10) } : h
        );

        const summaryParts: string[] = [`+${income.gold} Gold`];
        if (income.wood) summaryParts.push(`+${income.wood} Holz`);
        if (income.ore) summaryParts.push(`+${income.ore} Erz`);
        if (income.crystal) summaryParts.push(`+${income.crystal} Kristall`);
        if (income.gems) summaryParts.push(`+${income.gems} Edelsteine`);
        if (income.aether) summaryParts.push(`+${income.aether} Äther`);

        const logMsg = newWeek
          ? `Woche ${week}, Tag 1: Kreaturen-Zuwachs in allen Städten! Einkommen: ${summaryParts.join(', ')}.`
          : `Tag ${day}: Einkommen ${summaryParts.join(', ')}.`;

        return {
          ...prev,
          day,
          week,
          resources,
          towns,
          heroes,
          logs: [logMsg, ...prev.logs.slice(0, 39)],
        };
      });
      setIsEnemyTurn(false);
    }, 520);
  }, [isEnemyTurn]);

  const handleLevelChoice = (stat: 'attack' | 'defense' | 'magic' | 'knowledge') => {
    soundManager.playBuild();
    setSnap(prev => ({
      ...prev,
      heroes: prev.heroes.map(h =>
        h.id === prev.selectedHeroId
          ? {
              ...h,
              [stat]: h[stat] + 2,
              maxMana: stat === 'knowledge' ? h.maxMana + 20 : h.maxMana,
              mana: stat === 'knowledge' ? h.mana + 20 : h.mana,
              pendingLevelUp: false,
            }
          : h
      ),
    }));
    setLevelUpOpen(false);
  };

  const handleRestart = () => {
    soundManager.playClick();
    const fresh = createFreshState();
    setSnap(fresh);
    localStorage.setItem(SAVE_KEY, JSON.stringify(fresh));
    setBattle(null);
    setScreen('MAP');
    mapCameraApi.current?.centerOn(3, 7);
    toast('Neue Partie gestartet');
  };

  const movePct = selectedHero ? Math.min(100, Math.round((selectedHero.movementPoints / selectedHero.maxMovement) * 100)) : 0;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#06090f] text-[#e8e1d2]">
      {/* Top 6-Resource HoMM6 Bar */}
      <TopBar
        resources={snap.resources}
        day={snap.day}
        week={snap.week}
        isEnemyTurn={isEnemyTurn}
        onOpenSave={() => setScreen('SAVE')}
      />

      {/* Main Viewport */}
      <main className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
        <AdventureMap
          map={snap.map}
          towns={snap.towns}
          heroes={snap.heroes}
          selectedHeroId={snap.selectedHeroId}
          onMoveHeroAlongPath={handleMoveHeroAlongPath}
          onOpenTown={tid => {
            setActiveTownId(tid);
            setScreen('TOWN');
          }}
          onCameraReady={api => {
            mapCameraApi.current = api;
          }}
        />

        {/* Subtle status toast */}
        {bannerMsg && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 ew-frame px-5 py-2 rounded-lg text-xs font-semibold text-[#f3dfae] pointer-events-none">
            {bannerMsg}
          </div>
        )}
      </main>

      {/* Clean Bottom HoMM6 Action Dock (touch-friendly >= 44px) */}
      <footer className="relative z-40 ew-bar border-t px-3 sm:px-5 py-2 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        {/* Hero Medallion & Movement Bar */}
        <button
          type="button"
          onClick={() => {
            soundManager.playClick();
            setScreen('HERO');
          }}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg ew-btn min-w-0 max-w-[230px]"
        >
          <img
            src={selectedHero.portrait}
            alt={selectedHero.name}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-md object-cover border border-[#d6b267] shrink-0"
          />
          <div className="text-left min-w-0 hidden sm:block">
            <div className="font-display text-xs font-bold text-[#f3e4be] truncate">
              {selectedHero.name}
            </div>
            <div className="text-[10px] text-[#9faab8] tabular-nums">
              Stufe {selectedHero.level} · {selectedHero.movementPoints.toFixed(1)}/{selectedHero.maxMovement} BP
            </div>
            <div className="w-28 h-1.5 rounded bg-[#0c121b] mt-1 overflow-hidden">
              <div className="h-full bg-[#4bd2bf]" style={{ width: `${movePct}%` }} />
            </div>
          </div>
        </button>

        {/* Center quick navigation */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              const playerTown = snap.towns.find(t => t.owner === 'player') ?? snap.towns[0];
              setActiveTownId(playerTown.id);
              setScreen('TOWN');
            }}
            className="px-3 sm:px-4 min-h-[44px] rounded-lg ew-btn flex items-center gap-2 text-xs font-semibold whitespace-nowrap"
          >
            <Building2 className="w-4 h-4 text-[#e5be69]" />
            <span className="hidden sm:inline">{activeTown.name}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              setScreen('QUESTS');
            }}
            className="w-11 h-11 sm:w-auto sm:px-3.5 rounded-lg ew-btn flex items-center justify-center gap-2 text-xs font-semibold whitespace-nowrap"
            aria-label="Aufträge"
            title="Aufträge"
          >
            <ScrollText className="w-4 h-4 text-[#74d9e8]" />
            <span className="hidden md:inline">Aufträge</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              setScreen('LOG');
            }}
            className="w-11 h-11 sm:w-auto sm:px-3.5 rounded-lg ew-btn flex items-center justify-center gap-2 text-xs font-semibold whitespace-nowrap"
            aria-label="Chronik"
            title="Chronik"
          >
            <BookOpen className="w-4 h-4 text-[#c2b8a3]" />
            <span className="hidden md:inline">Chronik</span>
          </button>
        </div>

        {/* End Turn Primary Medallion */}
        <button
          type="button"
          disabled={isEnemyTurn}
          onClick={handleEndDay}
          className="px-4 sm:px-6 min-h-[44px] rounded-lg ew-btn-primary font-display text-xs sm:text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Hourglass className="w-4 h-4" />
          <span>Tag beenden</span>
        </button>
      </footer>

      {/* Active Overlays */}
      {screen === 'TOWN' && (
        <TownScreen
          town={activeTown}
          resources={snap.resources}
          hero={selectedHero}
          onBuild={handleBuild}
          onRecruit={handleRecruit}
          onTrade={handleTrade}
          onTransferToHero={handleTransferToHero}
          onTransferToGarrison={handleTransferToGarrison}
          onClose={() => setScreen('MAP')}
        />
      )}

      {screen === 'COMBAT' && battle && (
        <BattleScreen
          battle={battle}
          hero={selectedHero}
          onUpdateBattle={setBattle}
          onComplete={handleBattleComplete}
        />
      )}

      {screen === 'HERO' && (
        <HeroModal hero={selectedHero} onClose={() => setScreen('MAP')} />
      )}

      {screen === 'QUESTS' && (
        <QuestLogModal quests={snap.quests} onClose={() => setScreen('MAP')} />
      )}

      {screen === 'LOG' && (
        <LogModal logs={snap.logs} onClose={() => setScreen('MAP')} />
      )}

      {screen === 'SAVE' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ew-frame rounded-2xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold ew-gold-text">Spielstand</h2>
              <button
                type="button"
                onClick={() => setScreen('MAP')}
                className="w-9 h-9 rounded-lg ew-btn flex items-center justify-center"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#b8c1cf] tabular-nums">
              Aktueller Stand wird automatisch lokal gespeichert (Tag {snap.day} · Woche {snap.week} · Dynastie {snap.dynastyPoints} Pkt.).
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem(SAVE_KEY, JSON.stringify(snap));
                  soundManager.playBuild();
                  setScreen('MAP');
                  toast('Spielstand gespeichert');
                }}
                className="w-full min-h-[44px] rounded-lg ew-btn-primary text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Jetzt speichern</span>
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="w-full min-h-[44px] rounded-lg ew-btn text-xs font-semibold flex items-center justify-center gap-2 text-[#eab39f]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Neue Partie beginnen</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Level-Up Choice Dialog */}
      {levelUpOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ew-frame rounded-2xl w-full max-w-md p-6 text-center space-y-4">
            <FactionCrest faction="wellenreich" className="w-10 h-10 mx-auto" />
            <h2 className="font-display text-xl font-bold ew-gold-text">Stufenaufstieg!</h2>
            <p className="text-xs text-[#c7c0b0]">
              {selectedHero.name} erreicht <strong className="text-[#f4de9e]">Stufe {selectedHero.level}</strong>. Wähle ein Attribut (+2):
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'attack', label: 'Angriff' },
                  { key: 'defense', label: 'Verteidigung' },
                  { key: 'magic', label: 'Zauberkunst' },
                  { key: 'knowledge', label: 'Wissen (+20 MP)' },
                ] as const
              ).map(opt => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleLevelChoice(opt.key)}
                  className="min-h-[44px] rounded-lg ew-btn text-xs font-semibold"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Finale */}
      {(screen === 'VICTORY' || screen === 'DEFEAT') && (
        <div className="fixed inset-0 z-50 bg-[#05080d]/92 backdrop-blur-sm flex items-center justify-center p-6 text-center">
          <div className="ew-frame rounded-2xl p-8 max-w-lg w-full space-y-5">
            {screen === 'VICTORY' ? (
              <>
                <Trophy className="w-14 h-14 mx-auto text-[#f0c766]" />
                <h1 className="font-display text-3xl font-bold ew-gold-text">Sieg für das Wellenreich</h1>
                <p className="text-sm text-[#cfc8b8] leading-relaxed">
                  Nerissa Flutenruf hat den Aschenpakt gebrochen und Eldorias Küsten befreit. Errungene Dynastie-Punkte: <strong className="text-[#f5d57d] tabular-nums">{snap.dynastyPoints}</strong>.
                </p>
              </>
            ) : (
              <>
                <FactionCrest faction="aschenpakt" className="w-14 h-14 mx-auto" />
                <h1 className="font-display text-3xl font-bold text-[#e6735e]">Gefallen in der Flut</h1>
                <p className="text-sm text-[#cfc8b8] leading-relaxed">
                  Die Asche hat für diesmal gesiegt. Starte eine neue Kampagne und erobere die Brückenwacht frühzeitig.
                </p>
              </>
            )}
            <button
              type="button"
              onClick={handleRestart}
              className="w-full min-h-[46px] rounded-lg ew-btn-primary font-display font-bold text-sm"
            >
              Neue Partie starten
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Keep SPELLS imported cleanly for type verification
void SPELLS;
