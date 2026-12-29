import {
  ArtifactDef,
  CreatureDef,
  Hero,
  Quest,
  Resources,
  SpellDef,
  Tile,
  Town,
  TownBuildingDef,
} from './types';
import { MAP_H, MAP_W, findPath, hexDistance } from './hexMath';

export const ASSETS = {
  nerissaPortrait: '/src/assets/images/nerissa_portrait_1798549701890.jpg',
  aschenpaktPortrait: '/src/assets/images/aschenpakt_hero_portrait_1798549701900.jpg',
  perlennestBg: '/src/assets/images/perlennest_town_bg_1798549702471.jpg',
  aschenpaktBg: '/src/assets/images/aschenpakt_town_bg_1798549703140.jpg',
  combatCoastBg: '/src/assets/images/combat_coast_bg_1798549702606.jpg',
  combatSiegeBg: '/src/assets/images/combat_siege_bg_1798549703103.jpg',
} as const;

export const EMPTY_RESOURCES: Resources = {
  gold: 0,
  wood: 0,
  ore: 0,
  crystal: 0,
  gems: 0,
  aether: 0,
};

export const INITIAL_RESOURCES: Resources = {
  gold: 4500,
  wood: 20,
  ore: 18,
  crystal: 5,
  gems: 3,
  aether: 2,
};

export const RESOURCE_META: Record<
  keyof Resources,
  { label: string; color: string; marketBuyGold: number; marketSellGold: number }
> = {
  gold: { label: 'Gold', color: '#e5b95c', marketBuyGold: 1, marketSellGold: 1 },
  wood: { label: 'Holz', color: '#b4834e', marketBuyGold: 160, marketSellGold: 90 },
  ore: { label: 'Erz', color: '#9aa7b8', marketBuyGold: 180, marketSellGold: 100 },
  crystal: { label: 'Kristall', color: '#b67ce8', marketBuyGold: 420, marketSellGold: 240 },
  gems: { label: 'Edelsteine', color: '#4dc9a4', marketBuyGold: 520, marketSellGold: 300 },
  aether: { label: 'Äther', color: '#5ec9eb', marketBuyGold: 680, marketSellGold: 390 },
};

export const CREATURES: Record<string, CreatureDef> = {
  // ---- WELLENREICH (from eldoria-expansion-2.json) ----
  tide_impling: {
    id: 'tide_impling',
    name: 'Wellenwicht',
    factionId: 'wellenreich',
    tier: 1,
    cost: { gold: 30 },
    attack: 4,
    defense: 2,
    damageMin: 2,
    damageMax: 3,
    hp: 11,
    speed: 5,
    initiative: 6,
    shots: 0,
    growth: 14,
    traits: [],
    abilities: ['heal_self'],
    description: 'Flinke Wasserwichte der Brandung. Einzeln schwach, als Flut gefürchtet.',
  },
  tide_skimmer: {
    id: 'tide_skimmer',
    name: 'Schaumgleiter',
    factionId: 'wellenreich',
    tier: 2,
    cost: { gold: 85, crystal: 1 },
    attack: 6,
    defense: 3,
    damageMin: 3,
    damageMax: 5,
    hp: 16,
    speed: 5,
    initiative: 7,
    shots: 12,
    growth: 9,
    traits: ['shooter'],
    abilities: [],
    description: 'Gleiten auf Gischt über das Schlachtfeld und schleudern scharfe Muschelsplitter.',
  },
  tide_caller: {
    id: 'tide_caller',
    name: 'Flutenrufer',
    factionId: 'wellenreich',
    tier: 3,
    cost: { gold: 240, crystal: 1 },
    attack: 9,
    defense: 8,
    damageMin: 6,
    damageMax: 9,
    hp: 34,
    speed: 6,
    initiative: 8,
    shots: 0,
    growth: 6,
    traits: ['flying'],
    abilities: ['stun_target'],
    description: 'Beschwörer der Urflut. Schweben über Hindernisse hinweg und betäuben mit Wellenstößen.',
  },
  tide_guardian: {
    id: 'tide_guardian',
    name: 'Wellenwächter',
    factionId: 'wellenreich',
    tier: 4,
    cost: { gold: 680, crystal: 2, gems: 1 },
    attack: 12,
    defense: 13,
    damageMin: 14,
    damageMax: 19,
    hp: 85,
    speed: 5,
    initiative: 9,
    shots: 0,
    growth: 3,
    traits: [],
    abilities: ['breaks_shield'],
    description: 'Gepanzerte Brecher aus Perlmuttstahl. Zerschlagen feindliche Schilde.',
  },
  tide_leviathan: {
    id: 'tide_leviathan',
    name: 'Leviathan',
    factionId: 'wellenreich',
    tier: 5,
    cost: { gold: 2200, crystal: 4, gems: 2, aether: 1 },
    attack: 18,
    defense: 18,
    damageMin: 45,
    damageMax: 62,
    hp: 220,
    speed: 6,
    initiative: 11,
    shots: 0,
    growth: 1,
    traits: ['no_retaliation'],
    abilities: ['breaks_shield'],
    description: 'Das Urwesen der ersten Flut. Keine Vergeltung durch seine zerschmetterten Feinde.',
  },

  // ---- ASCHENPAKT (from DefaultContent.kt) ----
  ash_imp: {
    id: 'ash_imp',
    name: 'Teufelsbrut',
    factionId: 'aschenpakt',
    tier: 1,
    cost: { gold: 30 },
    attack: 3,
    defense: 2,
    damageMin: 1,
    damageMax: 2,
    hp: 9,
    speed: 5,
    initiative: 6,
    shots: 0,
    growth: 15,
    traits: [],
    abilities: [],
    description: 'Aschegeborene Plagegeister des Pakts.',
  },
  ash_sulfurblade: {
    id: 'ash_sulfurblade',
    name: 'Schwefelklinge',
    factionId: 'aschenpakt',
    tier: 2,
    cost: { gold: 80 },
    attack: 6,
    defense: 4,
    damageMin: 3,
    damageMax: 5,
    hp: 15,
    speed: 5,
    initiative: 7,
    shots: 0,
    growth: 10,
    traits: [],
    abilities: ['poison_dot'],
    description: 'Kämpfer mit glühend vergifteten Klingen.',
  },
  ash_hound: {
    id: 'ash_hound',
    name: 'Höllenhund',
    factionId: 'aschenpakt',
    tier: 3,
    cost: { gold: 210, ore: 1 },
    attack: 9,
    defense: 5,
    damageMin: 5,
    damageMax: 8,
    hp: 28,
    speed: 7,
    initiative: 9,
    shots: 0,
    growth: 6,
    traits: ['no_retaliation'],
    abilities: [],
    description: 'Rasende Meute, die schneller beißt als jede Gegenwehr.',
  },
  ash_succubus: {
    id: 'ash_succubus',
    name: 'Sukkubus',
    factionId: 'aschenpakt',
    tier: 4,
    cost: { gold: 560, crystal: 1 },
    attack: 11,
    defense: 9,
    damageMin: 10,
    damageMax: 15,
    hp: 58,
    speed: 5,
    initiative: 8,
    shots: 12,
    growth: 3,
    traits: ['shooter'],
    abilities: [],
    description: 'Feuerwerferinnen der Qual, tödlich aus der Ferne.',
  },
  ash_pitlord: {
    id: 'ash_pitlord',
    name: 'Grubenfürst',
    factionId: 'aschenpakt',
    tier: 5,
    cost: { gold: 1850, aether: 1 },
    attack: 17,
    defense: 15,
    damageMin: 32,
    damageMax: 46,
    hp: 175,
    speed: 5,
    initiative: 10,
    shots: 0,
    growth: 1,
    traits: [],
    abilities: ['breaks_shield'],
    description: 'Kolossaler Kriegsherr aus der Glut des Abgrunds.',
  },
};

export const TOWN_BUILDINGS: Record<'wellenreich' | 'aschenpakt', TownBuildingDef[]> = {
  wellenreich: [
    {
      id: 'wellenreich_core',
      name: 'Gezeitenfeste',
      description: 'Herz von Perlennest. Gewährt +1.200 Gold täglich und schaltet den Ausbau frei.',
      cost: {},
      prereqs: [],
      goldBonus: 1200,
      category: 'core',
    },
    {
      id: 'wellenreich_dw1',
      name: 'Muschelgrotte',
      description: 'Rekrutierung: Wellenwichte (+14/Woche).',
      cost: { gold: 600, wood: 5 },
      prereqs: ['wellenreich_core'],
      creatureId: 'tide_impling',
      category: 'dwelling',
    },
    {
      id: 'wellenreich_dw2',
      name: 'Schaumhort',
      description: 'Rekrutierung: Schaumgleiter — Fernkämpfer (+9/Woche).',
      cost: { gold: 1200, wood: 8, ore: 5 },
      prereqs: ['wellenreich_dw1'],
      creatureId: 'tide_skimmer',
      category: 'dwelling',
    },
    {
      id: 'wellenreich_dw3',
      name: 'Korallenhorst',
      description: 'Rekrutierung: Flutenrufer — fliegende Einheit (+6/Woche).',
      cost: { gold: 2200, wood: 10, crystal: 3 },
      prereqs: ['wellenreich_dw2'],
      creatureId: 'tide_caller',
      category: 'dwelling',
    },
    {
      id: 'wellenreich_dw4',
      name: 'Perlensaal',
      description: 'Rekrutierung: Wellenwächter (+3/Woche).',
      cost: { gold: 3400, ore: 12, crystal: 3, gems: 2 },
      prereqs: ['wellenreich_dw3'],
      creatureId: 'tide_guardian',
      category: 'dwelling',
    },
    {
      id: 'wellenreich_dw5',
      name: 'Tiefenschrein',
      description: 'Rekrutierung: Leviathan — Urwesen (+1/Woche).',
      cost: { gold: 5500, crystal: 6, gems: 4, aether: 2 },
      prereqs: ['wellenreich_dw4'],
      creatureId: 'tide_leviathan',
      category: 'dwelling',
    },
    {
      id: 'wellenreich_tide_oracle',
      name: 'Gezeitenorakel',
      description: '+20 max. Mana und lehrt die Zauber „Flutenstoß“ und „Segen der Perle“.',
      cost: { gold: 1600, crystal: 3, gems: 1 },
      prereqs: ['wellenreich_core'],
      manaBonus: 20,
      isMageGuild: true,
      teachesSpells: ['tidal_surge', 'pearl_blessing'],
      category: 'magic',
    },
    {
      id: 'wellenreich_pearl_sanctum',
      name: 'Perlheiligtum',
      description: 'Perlenzucht der alten Schule: +900 zusätzliches Gold täglich.',
      cost: { gold: 2400, wood: 6, ore: 6 },
      prereqs: ['wellenreich_core'],
      goldBonus: 900,
      category: 'economy',
    },
    {
      id: 'wellenreich_market',
      name: 'Hafenmarkt',
      description: 'Erlaubt den freien Handel von Gold gegen Rohstoffe.',
      cost: { gold: 800, wood: 5, ore: 5 },
      prereqs: ['wellenreich_core'],
      isMarket: true,
      category: 'economy',
    },
  ],
  aschenpakt: [
    {
      id: 'ash_core',
      name: 'Pfuhlherz',
      description: 'Zitadelle des Aschenpakts. Gewährt +1.500 Gold täglich.',
      cost: {},
      prereqs: [],
      goldBonus: 1500,
      category: 'core',
    },
    {
      id: 'ash_dw1',
      name: 'Brutgrube',
      description: 'Rekrutierung: Teufelsbrut (+15/Woche).',
      cost: { gold: 600, wood: 5 },
      prereqs: ['ash_core'],
      creatureId: 'ash_imp',
      category: 'dwelling',
    },
    {
      id: 'ash_dw2',
      name: 'Schmiede der Qual',
      description: 'Rekrutierung: Schwefelklingen (+10/Woche).',
      cost: { gold: 1200, ore: 8 },
      prereqs: ['ash_dw1'],
      creatureId: 'ash_sulfurblade',
      category: 'dwelling',
    },
    {
      id: 'ash_dw3',
      name: 'Zwinger',
      description: 'Rekrutierung: Höllenhunde (+6/Woche).',
      cost: { gold: 2100, ore: 10 },
      prereqs: ['ash_dw2'],
      creatureId: 'ash_hound',
      category: 'dwelling',
    },
    {
      id: 'ash_dw4',
      name: 'Seelentempel',
      description: 'Rekrutierung: Sukkubus — Fernkämpfer (+3/Woche).',
      cost: { gold: 3200, crystal: 4 },
      prereqs: ['ash_dw3'],
      creatureId: 'ash_succubus',
      category: 'dwelling',
    },
    {
      id: 'ash_dw5',
      name: 'Riss zum Abgrund',
      description: 'Rekrutierung: Grubenfürst (+1/Woche).',
      cost: { gold: 5200, aether: 2, gems: 3 },
      prereqs: ['ash_dw4'],
      creatureId: 'ash_pitlord',
      category: 'dwelling',
    },
  ],
};

export const SPELLS: Record<string, SpellDef> = {
  ice_bolt: {
    id: 'ice_bolt',
    name: 'Eisblitz',
    manaCost: 6,
    target: 'enemy',
    power: 45,
    school: 'water',
    description: 'Schleudert einen scharfen Frostspeer auf einen feindlichen Trupp.',
  },
  heal_tide: {
    id: 'heal_tide',
    name: 'Heilende Gezeiten',
    manaCost: 8,
    target: 'ally',
    power: 55,
    school: 'light',
    description: 'Regeneriert Lebenspunkte und belebt gefallene Verbündete eines Trupps.',
  },
  tidal_surge: {
    id: 'tidal_surge',
    name: 'Flutenstoß',
    manaCost: 12,
    target: 'aoe_enemy',
    power: 52,
    school: 'water',
    description: 'Eine tobende Welle trifft Ziel und alle direkt angrenzenden Feinde.',
  },
  pearl_blessing: {
    id: 'pearl_blessing',
    name: 'Segen der Perle',
    manaCost: 10,
    target: 'mass_ally',
    power: 3,
    school: 'light',
    description: 'Alle verbündeten Trupps richten 3 Runden lang Maximalschaden an (+20%).',
  },
};

export const ARTIFACTS: Record<string, ArtifactDef> = {
  trident_pearl: {
    id: 'trident_pearl',
    name: 'Dreizack der ersten Flut',
    slot: 'weapon',
    bonuses: { attack: 3, magic: 2 },
    description: 'In der Muschelgrotte geschmiedet. Verleiht Angriff und Gezeitenmacht.',
  },
  shell_aegis: {
    id: 'shell_aegis',
    name: 'Perlmuttschild der Tiefe',
    slot: 'armor',
    bonuses: { defense: 4 },
    description: 'Weist Speere und Schwefelklingen gleichermaßen ab.',
  },
  wind_boots: {
    id: 'wind_boots',
    name: 'Stiefel des Küstenwinds',
    slot: 'boots',
    bonuses: { movement: 3 },
    description: 'Erhöht die tägliche Marschreichweite deutlich.',
  },
  crown_tide: {
    id: 'crown_tide',
    name: 'Diadem der Tiefsee',
    slot: 'helmet',
    bonuses: { magic: 3, mana: 25 },
    description: 'Stärkt Zauberkraft und erweitert den Manavorrat.',
  },
  ring_ember: {
    id: 'ring_ember',
    name: 'Siegel der Aschenwacht',
    slot: 'ring',
    bonuses: { attack: 2, defense: 2 },
    description: 'Einst einem Kriegsfürsten des Aschenpakts abgenommen.',
  },
};

export const INITIAL_HEROES: Hero[] = [
  {
    id: 'nerissa',
    name: 'Nerissa Flutenruf',
    title: 'Gezeitenfürstin von Perlennest',
    factionId: 'wellenreich',
    owner: 'player',
    className: 'Gezeitenlord',
    biography:
      'Nerissa wurde in der Muschelgrotte von Perlennest geboren, als die Gezeiten ihr Wendezeichen hielten. Zwanzig Jahre studierte sie das Lied der Tiefe, bis der Aschenpakt die Küsten überfiel. Nun führt sie die Flotten gegen die Glut im Osten.',
    portrait: ASSETS.nerissaPortrait,
    level: 1,
    exp: 180,
    maxExp: 1000,
    attack: 5,
    defense: 4,
    magic: 6,
    knowledge: 5,
    movementPoints: 10,
    maxMovement: 10,
    mana: 50,
    maxMana: 50,
    tears: 15,
    blood: 5,
    x: 3,
    y: 7,
    facing: 1,
    alive: true,
    army: [
      { creatureId: 'tide_impling', count: 24 },
      { creatureId: 'tide_skimmer', count: 14 },
      { creatureId: 'tide_caller', count: 6 },
    ],
    artifacts: ['trident_pearl'],
    spells: ['ice_bolt', 'heal_tide', 'tidal_surge'],
    warMachines: ['ballista', 'tent', 'catapult'],
    skills: { 'Gezeitenmagie': 1, 'Logistik': 1 },
  },
  {
    id: 'malakor',
    name: 'Malakor Aschentod',
    title: 'Kriegsfürst des Aschenpakts',
    factionId: 'aschenpakt',
    owner: 'enemy',
    className: 'Kriegsfürst',
    biography: 'Ein erbarmungsloser Vollstrecker des Pfuhlherzens, der die Königsstraße im Osten bewacht.',
    portrait: ASSETS.aschenpaktPortrait,
    level: 2,
    exp: 0,
    maxExp: 1500,
    attack: 7,
    defense: 5,
    magic: 3,
    knowledge: 3,
    movementPoints: 8,
    maxMovement: 8,
    mana: 30,
    maxMana: 30,
    tears: 0,
    blood: 25,
    x: 18,
    y: 6,
    facing: -1,
    alive: true,
    army: [
      { creatureId: 'ash_imp', count: 26 },
      { creatureId: 'ash_sulfurblade', count: 14 },
      { creatureId: 'ash_hound', count: 8 },
      { creatureId: 'ash_succubus', count: 4 },
    ],
    artifacts: ['ring_ember'],
    spells: ['ice_bolt'],
    warMachines: ['ballista'],
    skills: { 'Angriff': 2 },
  },
];

export const INITIAL_TOWNS: Town[] = [
  {
    id: 'perlennest',
    name: 'Perlennest',
    x: 3,
    y: 6,
    owner: 'player',
    factionId: 'wellenreich',
    baseIncome: 1200,
    buildings: ['wellenreich_core', 'wellenreich_dw1', 'wellenreich_dw2', 'wellenreich_market'],
    builtToday: false,
    availableRecruits: {
      tide_impling: 18,
      tide_skimmer: 10,
      tide_caller: 0,
      tide_guardian: 0,
      tide_leviathan: 0,
    },
    garrison: [
      { creatureId: 'tide_impling', count: 10 },
    ],
  },
  {
    id: 'pfuhlherz',
    name: 'Pfuhlherz',
    x: 20,
    y: 6,
    owner: 'enemy',
    factionId: 'aschenpakt',
    baseIncome: 1500,
    buildings: ['ash_core', 'ash_dw1', 'ash_dw2', 'ash_dw3', 'ash_dw4'],
    builtToday: false,
    availableRecruits: {
      ash_imp: 15,
      ash_sulfurblade: 10,
      ash_hound: 6,
      ash_succubus: 3,
      ash_pitlord: 0,
    },
    garrison: [
      { creatureId: 'ash_imp', count: 32 },
      { creatureId: 'ash_sulfurblade', count: 16 },
      { creatureId: 'ash_hound', count: 9 },
      { creatureId: 'ash_succubus', count: 5 },
    ],
  },
];

export const INITIAL_QUESTS: Quest[] = [
  {
    id: 'main_siege',
    title: 'Sturm auf das Pfuhlherz',
    description:
      'Folge der Königsstraße über den Azurstrom, bezwinge Malakor und erobere die Aschenpakt-Zitadelle Pfuhlherz im Osten.',
    reward: { gold: 5000, aether: 3, gems: 4 },
    completed: false,
    kind: 'main',
  },
  {
    id: 'main_tear',
    title: 'Die Träne der Ascha',
    description:
      'Im Südosten ruht in alten Ruinen die legendäre Träne der Ascha. Ihre Bergung beendet den Krieg sofort zugunsten des Wellenreichs.',
    reward: { gold: 8000, crystal: 5 },
    completed: false,
    kind: 'main',
  },
  {
    id: 'side_fort',
    title: 'Herrschaft über die Brückenwacht',
    description:
      'Erobere die Festung Brückenwacht am Azurstrom — ihr Einflussbereich übernimmt automatisch angrenzende Minen.',
    reward: { gold: 1500, ore: 10, wood: 10 },
    completed: false,
    kind: 'side',
  },
];

// Deterministic pseudo-random helper for stable lush landscapes
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates an organic 24×14 HoMM6-style continent with:
 * - Western Wellenreich coast, green meadows, pine/oak woods, foothills
 * - Winding Azurstrom river with TWO arched stone bridges
 * - Eastern volcanic/ash & snowy mountain frontier for Aschenpakt
 * - Real A*-carved cobblestone roads linking towns, forts, bridges & mines
 * - All 6 Mine types, Forts (AoC), Windmill, Shrine, Chests, Artifacts, Bank & Tear of Asha
 */
export function generateWorldMap(): Tile[][] {
  const map: Tile[][] = [];

  for (let y = 0; y < MAP_H; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < MAP_W; x++) {
      const r = hash2(x, y);
      let terrain: Tile['terrain'] = 'grass';
      let elevation = 0;

      // Outer ocean border west of Perlennest and jagged peaks at map edges
      if (x === 0 || (x === 1 && (y < 3 || y > 10))) {
        terrain = 'water';
        elevation = -1;
      } else if (y === 0 || y === MAP_H - 1 || x === MAP_W - 1) {
        terrain = x <= 11 ? (r > 0.35 ? 'mountain' : 'forest') : 'mountain';
        elevation = terrain === 'mountain' ? 2.4 : 0.7;
      }

      // Winding Azurstrom river dividing west & east
      const riverCenter = 11 + Math.round(Math.sin((y / MAP_H) * Math.PI * 1.9) * 1.15);
      const isRiver =
        y > 0 &&
        y < MAP_H - 1 &&
        (x === riverCenter || (y % 4 === 0 && x === riverCenter + 1 && y !== 4 && y !== 9));

      const isBridge = (y === 4 && x === riverCenter) || (y === 9 && x === riverCenter);

      if (isRiver && !isBridge) {
        terrain = 'water';
        elevation = -0.8;
      } else if (isBridge) {
        terrain = 'grass';
        elevation = 0.05;
      } else if (terrain === 'grass') {
        // Regional biomes
        if (x >= 16) {
          // Eastern Aschenpakt frontier: snow ridges north, scorched sand/ruins around citadel
          if (y <= 3) {
            terrain = r > 0.72 ? 'mountain' : 'snow';
            elevation = terrain === 'mountain' ? 2.3 : 0.5;
          } else if (y >= 10) {
            terrain = r > 0.7 ? 'ruins' : 'swamp';
            elevation = 0.1;
          } else {
            terrain = r > 0.68 ? 'hills' : r > 0.42 ? 'sand' : 'ruins';
            elevation = terrain === 'hills' ? 1.1 : 0.15;
          }
        } else if (x > riverCenter) {
          // Central borderlands
          if (y <= 2) {
            terrain = r > 0.45 ? 'snow' : 'hills';
            elevation = 0.7;
          } else if (y >= 10) {
            terrain = r > 0.5 ? 'swamp' : 'forest';
            elevation = 0.1;
          } else {
            terrain = r > 0.66 ? 'forest' : r > 0.44 ? 'hills' : 'grass';
            elevation = terrain === 'hills' ? 1.0 : 0;
          }
        } else {
          // Western Wellenreich homeland: lush meadows, layered woods, golden hills
          if (y <= 2 && x >= 5 && x <= 9) {
            terrain = r > 0.4 ? 'forest' : 'hills';
            elevation = terrain === 'hills' ? 1.1 : 0.15;
          } else if (y >= 10 && x >= 4 && x <= 8) {
            terrain = r > 0.52 ? 'swamp' : 'forest';
            elevation = 0.05;
          } else if (r > 0.79 && x >= 2 && x <= 10) {
            terrain = 'forest';
            elevation = 0.1;
          } else if (r < 0.12 && x >= 4 && x <= 10 && y >= 2 && y <= 11) {
            terrain = 'hills';
            elevation = 0.9;
          }
        }
      }

      // Scattered natural mountain barriers (never blocking roads/key sites)
      if (
        (x === 6 && y === 6) ||
        (x === 7 && y === 5) ||
        (x === 14 && y === 7) ||
        (x === 15 && y === 7) ||
        (x === 17 && y === 3) ||
        (x === 18 && y === 9) ||
        (x === 19 && y === 9)
      ) {
        terrain = 'mountain';
        elevation = 2.5;
      }

      // Keep starting peninsula and town seats open & lush
      if (hexDistance({ x, y }, { x: 3, y: 6 }) <= 2 && terrain !== 'water') {
        terrain = x === 3 && y === 6 ? 'grass' : (y === 5 && x === 2 ? 'forest' : 'grass');
        elevation = 0;
      }
      if (hexDistance({ x, y }, { x: 20, y: 6 }) <= 2) {
        terrain = y === 5 && x === 21 ? 'hills' : 'sand';
        elevation = 0.15;
      }

      row.push({
        x,
        y,
        terrain,
        elevation,
        road: isBridge,
        bridge: isBridge,
        explored: false,
        visible: false,
        variant: r,
      });
    }
    map.push(row);
  }

  // Ensure key sites are always clear grass/hills/ruins before carving roads
  const clearSite = (x: number, y: number, t: Tile['terrain'] = 'grass') => {
    map[y][x].terrain = t;
    map[y][x].elevation = t === 'hills' ? 0.65 : t === 'ruins' ? 0.15 : 0;
    map[y][x].bridge = false;
  };

  // Structures — authentic Eldoria Warlords objects
  const sites: Array<{ x: number; y: number; terrain?: Tile['terrain']; structure: NonNullable<Tile['structure']> }> = [
    // Towns
    {
      x: 3, y: 6, terrain: 'grass',
      structure: { id: 'town_perlennest', type: 'town', name: 'Perlennest', owner: 'player', factionId: 'wellenreich', townId: 'perlennest', description: 'Hauptstadt des Wellenreichs.' },
    },
    {
      x: 20, y: 6, terrain: 'sand',
      structure: {
        id: 'town_pfuhlherz', type: 'town', name: 'Pfuhlherz', owner: 'enemy', factionId: 'aschenpakt', townId: 'pfuhlherz',
        guards: [
          { creatureId: 'ash_imp', count: 32 },
          { creatureId: 'ash_sulfurblade', count: 16 },
          { creatureId: 'ash_hound', count: 9 },
          { creatureId: 'ash_succubus', count: 5 },
        ],
        xpReward: 950,
        description: 'Befestigte Zitadelle des Aschenpakts. Belagerung mit 5 Mauerabschnitten!',
      },
    },
    // Forts (Area of Control — auto-capture nearby mines!)
    {
      x: 8, y: 4, terrain: 'grass',
      structure: {
        id: 'fort_west', type: 'fort', name: 'Brückenwacht', owner: 'neutral',
        guards: [{ creatureId: 'ash_imp', count: 16 }, { creatureId: 'ash_sulfurblade', count: 6 }],
        xpReward: 320,
        description: 'Strategische Festung. Ihr Einflussbereich übernimmt automatisch angrenzende Minen.',
      },
    },
    {
      x: 15, y: 4, terrain: 'hills',
      structure: {
        id: 'fort_east', type: 'fort', name: 'Aschenwacht', owner: 'enemy', factionId: 'aschenpakt',
        guards: [{ creatureId: 'ash_sulfurblade', count: 12 }, { creatureId: 'ash_hound', count: 6 }],
        xpReward: 460,
        description: 'Vorposten des Aschenpakts jenseits des Azurstroms.',
      },
    },
    // All 6 authentic Mines
    {
      x: 2, y: 4, terrain: 'hills',
      structure: { id: 'mine_gold_w', type: 'mine', name: 'Goldmine der Ahnen', owner: 'player', resourceType: 'gold', dailyIncome: 750, description: '+750 Gold pro Tag.' },
    },
    {
      x: 5, y: 4, terrain: 'forest',
      structure: { id: 'mine_wood_w', type: 'mine', name: 'Küsten-Sägewerk', owner: 'player', resourceType: 'wood', dailyIncome: 2, description: '+2 Holz pro Tag.' },
    },
    {
      x: 7, y: 2, terrain: 'hills',
      structure: {
        id: 'mine_ore_w', type: 'mine', name: 'Eisenstollen', owner: 'neutral', resourceType: 'ore', dailyIncome: 2,
        guards: [{ creatureId: 'ash_imp', count: 12 }],
        xpReward: 160,
        description: '+2 Erz pro Tag.',
      },
    },
    {
      x: 9, y: 8, terrain: 'hills',
      structure: {
        id: 'mine_crystal_c', type: 'mine', name: 'Kristallkaverne', owner: 'neutral', resourceType: 'crystal', dailyIncome: 1,
        guards: [{ creatureId: 'ash_sulfurblade', count: 8 }, { creatureId: 'ash_imp', count: 10 }],
        xpReward: 220,
        description: '+1 Kristall pro Tag.',
      },
    },
    {
      x: 16, y: 2, terrain: 'snow',
      structure: {
        id: 'mine_gems_e', type: 'mine', name: 'Edelsteinbruch', owner: 'neutral', resourceType: 'gems', dailyIncome: 1,
        guards: [{ creatureId: 'ash_hound', count: 6 }],
        xpReward: 280,
        description: '+1 Edelstein pro Tag.',
      },
    },
    {
      x: 17, y: 10, terrain: 'ruins',
      structure: {
        id: 'mine_aether_e', type: 'mine', name: 'Ätherquelle', owner: 'enemy', resourceType: 'aether', dailyIncome: 1,
        guards: [{ creatureId: 'ash_succubus', count: 3 }, { creatureId: 'ash_hound', count: 5 }],
        xpReward: 340,
        description: '+1 Äther pro Tag.',
      },
    },
    // Windmill, Shrine, Bank, Chests, Artifacts, Piles, Guards
    {
      x: 4, y: 8, terrain: 'grass',
      structure: { id: 'windmill_1', type: 'windmill', name: 'Alte Gezeitenmühle', owner: 'neutral', reward: { gold: 500, wood: 3, ore: 2 }, description: 'Liefert einmal pro Woche Vorräte.' },
    },
    {
      x: 6, y: 9, terrain: 'grass',
      structure: { id: 'shrine_tears', type: 'shrine', name: 'Schrein der Tränen', owner: 'neutral', shrineAlign: 'tears', reward: { crystal: 2 }, xpReward: 150, description: 'Gewährt +15 Tränen-Ausrichtung und +2 Kristall.' },
    },
    {
      x: 14, y: 10, terrain: 'swamp',
      structure: { id: 'shrine_blood', type: 'shrine', name: 'Altar des Blutes', owner: 'neutral', shrineAlign: 'blood', reward: { gems: 2 }, xpReward: 200, description: 'Gewährt +15 Blut-Ausrichtung und +2 Edelsteine.' },
    },
    {
      x: 5, y: 7, terrain: 'grass',
      structure: { id: 'chest_1', type: 'chest', name: 'Strandtruhe', owner: 'neutral', reward: { gold: 1000 }, xpReward: 250, description: 'Gold und Erfahrung für deinen Helden.' },
    },
    {
      x: 9, y: 5, terrain: 'grass',
      structure: { id: 'pile_1', type: 'pile', name: 'Kristallader', owner: 'neutral', reward: { crystal: 4, gold: 400 }, description: 'Reiche Rohstoffvorkommen am Wegesrand.' },
    },
    {
      x: 13, y: 5, terrain: 'grass',
      structure: { id: 'artifact_boots', type: 'artifact', name: 'Stiefel des Küstenwinds', owner: 'neutral', artifactId: 'wind_boots', xpReward: 200, description: 'Artefakt: +3 Bewegungspunkte pro Tag.' },
    },
    {
      x: 18, y: 4, terrain: 'hills',
      structure: {
        id: 'artifact_crown', type: 'artifact', name: 'Diadem der Tiefsee', owner: 'neutral', artifactId: 'crown_tide',
        guards: [{ creatureId: 'ash_hound', count: 5 }, { creatureId: 'ash_sulfurblade', count: 8 }],
        xpReward: 340,
        description: 'Artefakt: +3 Zauberkunst, +25 max. Mana.',
      },
    },
    {
      x: 13, y: 9, terrain: 'ruins',
      structure: {
        id: 'bank_ruin', type: 'bank', name: 'Versunkene Schatzkammer', owner: 'neutral',
        guards: [{ creatureId: 'ash_sulfurblade', count: 10 }, { creatureId: 'ash_imp', count: 15 }],
        reward: { gold: 2800, gems: 3, aether: 1 },
        xpReward: 420,
        description: 'Bewachte Ruinenkammer voller Reichtümer.',
      },
    },
    // Guards watching the bridges
    {
      x: 9, y: 4, terrain: 'grass',
      structure: {
        id: 'guard_n_bridge', type: 'guard', name: 'Brückenplünderer', owner: 'enemy',
        guards: [{ creatureId: 'ash_imp', count: 14 }, { creatureId: 'ash_sulfurblade', count: 5 }],
        reward: { gold: 650, ore: 4 },
        xpReward: 260,
        description: 'Späher des Aschenpakts blockieren die Nordbrücke.',
      },
    },
    {
      x: 8, y: 9, terrain: 'grass',
      structure: {
        id: 'guard_s_bridge', type: 'guard', name: 'Schwefelwache', owner: 'enemy',
        guards: [{ creatureId: 'ash_sulfurblade', count: 8 }, { creatureId: 'ash_hound', count: 4 }],
        reward: { gold: 800, crystal: 2 },
        xpReward: 310,
        description: 'Wachtrupp an der südlichen Perlbrücke.',
      },
    },
    // Tear of Asha — Instant victory relic!
    {
      x: 20, y: 11, terrain: 'ruins',
      structure: {
        id: 'tear_of_asha', type: 'tear', name: 'Träne der Ascha', owner: 'neutral',
        guards: [{ creatureId: 'ash_pitlord', count: 1 }, { creatureId: 'ash_succubus', count: 5 }, { creatureId: 'ash_hound', count: 7 }],
        reward: { gold: 5000, aether: 5 },
        xpReward: 900,
        description: 'Das heilige Relikt von Eldoria. Seine Bergung entscheidet den Krieg sofort!',
      },
    },
  ];

  for (const s of sites) {
    if (s.terrain) clearSite(s.x, s.y, s.terrain);
    map[s.y][s.x].structure = s.structure;
  }

  // Carve smooth cobblestone Königsstraße & side roads via A*
  const roadPairs: Array<[[number, number], [number, number]]> = [
    [[3, 6], [5, 7]],
    [[5, 7], [8, 4]],
    [[8, 4], [11, 4]],
    [[11, 4], [15, 4]],
    [[15, 4], [18, 6]],
    [[18, 6], [20, 6]],
    // Southern trade route over Perlbrücke
    [[3, 6], [4, 8]],
    [[4, 8], [6, 9]],
    [[6, 9], [8, 9]],
    [[8, 9], [11, 9]],
    [[11, 9], [13, 9]],
    [[13, 9], [17, 10]],
    [[17, 10], [20, 11]],
    // Mine branches
    [[3, 6], [2, 4]],
    [[5, 7], [5, 4]],
    [[8, 4], [7, 2]],
    [[8, 9], [9, 8]],
    [[15, 4], [16, 2]],
    [[15, 4], [18, 4]],
  ];

  // Make sure bridge coordinates are explicitly roads
  const nBridgeX = 11 + Math.round(Math.sin((4 / MAP_H) * Math.PI * 1.9) * 1.15);
  const sBridgeX = 11 + Math.round(Math.sin((9 / MAP_H) * Math.PI * 1.9) * 1.15);
  roadPairs[2] = [[8, 4], [nBridgeX, 4]];
  roadPairs[3] = [[nBridgeX, 4], [15, 4]];
  roadPairs[9] = [[8, 9], [sBridgeX, 9]];
  roadPairs[10] = [[sBridgeX, 9], [13, 9]];

  for (const [from, to] of roadPairs) {
    const res = findPath(map, { x: from[0], y: from[1] }, { x: to[0], y: to[1] });
    if (res) {
      map[from[1]][from[0]].road = true;
      for (const h of res.path) {
        map[h.y][h.x].road = true;
      }
    }
  }

  // Initial Territory Borders (Area of Control)
  recomputeTerritories(map);

  // Reveal generous initial Western Wellenreich area around Perlennest & Nerissa
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const dStart = hexDistance({ x, y }, { x: 3, y: 6 });
      const dHero = hexDistance({ x, y }, { x: 3, y: 7 });
      if (dStart <= 6 || dHero <= 5 || (x <= 8 && y >= 3 && y <= 9)) {
        map[y][x].explored = true;
        map[y][x].visible = dHero <= 5;
      }
    }
  }

  return map;
}

/**
 * Recomputes HoMM6 Area-of-Control territory borders from Towns & Forts.
 */
export function recomputeTerritories(map: Tile[][]): void {
  const h = map.length;
  const w = map[0]?.length ?? 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      map[y][x].territory = undefined;
    }
  }

  const anchors: Array<{ x: number; y: number; owner: 'player' | 'enemy'; radius: number }> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const st = map[y][x].structure;
      if (!st) continue;
      if (st.type === 'town' && (st.owner === 'player' || st.owner === 'enemy')) {
        anchors.push({ x, y, owner: st.owner, radius: 3 });
      } else if (st.type === 'fort' && (st.owner === 'player' || st.owner === 'enemy')) {
        anchors.push({ x, y, owner: st.owner, radius: 2 });
      }
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let bestOwner: 'player' | 'enemy' | undefined;
      let bestDist = Infinity;
      for (const a of anchors) {
        const d = hexDistance({ x, y }, { x: a.x, y: a.y });
        if (d <= a.radius && d < bestDist) {
          bestDist = d;
          bestOwner = a.owner;
        }
      }
      map[y][x].territory = bestOwner;
    }
  }
}

export function creaturePower(c: CreatureDef): number {
  return Math.max(
    4,
    Math.round(((c.damageMin + c.damageMax) / 2) * 2 + c.attack + c.defense + c.hp / 5 + c.initiative)
  );
}
