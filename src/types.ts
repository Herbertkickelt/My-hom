export type ResourceType = 'gold' | 'wood' | 'ore' | 'crystal' | 'gems' | 'aether';

export type Resources = Record<ResourceType, number>;

export type FactionId = 'wellenreich' | 'aschenpakt' | 'neutral';

export type TerrainType =
  | 'grass'
  | 'forest'
  | 'hills'
  | 'mountain'
  | 'water'
  | 'swamp'
  | 'sand'
  | 'snow'
  | 'ruins';

export type StructureType =
  | 'town'
  | 'fort'
  | 'mine'
  | 'pile'
  | 'chest'
  | 'artifact'
  | 'guard'
  | 'bank'
  | 'shrine'
  | 'windmill'
  | 'tear';

export interface Hex {
  x: number;
  y: number;
}

export interface TileStructure {
  id: string;
  type: StructureType;
  name: string;
  owner?: 'player' | 'enemy' | 'neutral';
  factionId?: FactionId;
  resourceType?: ResourceType;
  dailyIncome?: number;
  reward?: Partial<Resources>;
  xpReward?: number;
  artifactId?: string;
  townId?: string;
  guards?: ArmyStack[];
  shrineAlign?: 'tears' | 'blood';
  collected?: boolean;
  visitedWeek?: number;
  description?: string;
}

export interface Tile {
  x: number;
  y: number;
  terrain: TerrainType;
  elevation: number;
  road: boolean;
  bridge: boolean;
  explored: boolean;
  visible: boolean;
  territory?: 'player' | 'enemy';
  variant: number;
  structure?: TileStructure;
}

export type CreatureTrait = 'shooter' | 'flying' | 'no_retaliation' | 'double_strike';
export type CreatureAbility = 'heal_self' | 'stun_target' | 'poison_dot' | 'breaks_shield';

export interface CreatureDef {
  id: string;
  name: string;
  factionId: FactionId;
  tier: number;
  cost: Partial<Resources>;
  attack: number;
  defense: number;
  damageMin: number;
  damageMax: number;
  hp: number;
  speed: number;
  initiative: number;
  shots: number;
  growth: number;
  upgradesTo?: string;
  traits: CreatureTrait[];
  abilities: CreatureAbility[];
  description: string;
}

export interface ArmyStack {
  creatureId: string;
  count: number;
}

export interface ArtifactDef {
  id: string;
  name: string;
  slot: 'weapon' | 'armor' | 'helmet' | 'ring' | 'boots';
  bonuses: Partial<Record<'attack' | 'defense' | 'magic' | 'knowledge' | 'movement' | 'mana', number>>;
  description: string;
}

export interface SpellDef {
  id: string;
  name: string;
  manaCost: number;
  target: 'enemy' | 'ally' | 'aoe_enemy' | 'mass_ally';
  power: number;
  school: 'water' | 'light' | 'fire' | 'shadow';
  description: string;
}

export type WarMachineId = 'ballista' | 'tent' | 'catapult';

export interface Hero {
  id: string;
  name: string;
  title: string;
  factionId: FactionId;
  owner: 'player' | 'enemy';
  className: string;
  biography: string;
  portrait: string;
  level: number;
  exp: number;
  maxExp: number;
  attack: number;
  defense: number;
  magic: number;
  knowledge: number;
  movementPoints: number;
  maxMovement: number;
  mana: number;
  maxMana: number;
  tears: number;
  blood: number;
  x: number;
  y: number;
  facing: 1 | -1;
  alive: boolean;
  army: ArmyStack[];
  artifacts: string[];
  spells: string[];
  warMachines: WarMachineId[];
  skills: Record<string, number>;
  pendingLevelUp?: boolean;
}

export interface TownBuildingDef {
  id: string;
  name: string;
  description: string;
  cost: Partial<Resources>;
  prereqs: string[];
  creatureId?: string;
  goldBonus?: number;
  manaBonus?: number;
  isMarket?: boolean;
  isMageGuild?: boolean;
  teachesSpells?: string[];
  category: 'core' | 'dwelling' | 'magic' | 'economy';
}

export interface Town {
  id: string;
  name: string;
  x: number;
  y: number;
  owner: 'player' | 'enemy';
  factionId: FactionId;
  baseIncome: number;
  buildings: string[];
  builtToday: boolean;
  availableRecruits: Record<string, number>;
  garrison: ArmyStack[];
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  reward: Partial<Resources>;
  completed: boolean;
  kind: 'main' | 'side';
}

export interface FloatingText {
  id: number;
  text: string;
  color: string;
  hx: number;
  hy: number;
}

export interface BattleStack {
  id: number;
  creatureId: string;
  side: 'player' | 'enemy';
  x: number;
  y: number;
  count: number;
  initialCount: number;
  currentHp: number;
  maxHp: number;
  shotsLeft: number;
  retaliated: boolean;
  defending: boolean;
  waited: boolean;
  acted: boolean;
  stunned: boolean;
  poisonTurns: number;
  armorBroken: boolean;
  blessedTurns: number;
  facing: 1 | -1;
}

export interface BattleState {
  id: number;
  title: string;
  tileX: number;
  tileY: number;
  isSiege: boolean;
  isCoastal: boolean;
  enemyName: string;
  enemyPortrait: string;
  enemyHeroId?: string;
  townId?: string;
  round: number;
  stacks: BattleStack[];
  queue: number[];
  activeStackId: number | null;
  walls: number[]; // 5 segments (index 2 = gate)
  wallMaxHp: number[];
  heroCastThisRound: boolean;
  selectedSpellId: string | null;
  winner: 'player' | 'enemy' | null;
  fled: boolean;
  log: string[];
  xpReward: number;
  loot?: Partial<Resources>;
  artifactId?: string;
  isTear?: boolean;
  nextStackId: number;
}

export type ScreenMode = 'TITLE' | 'MAP' | 'TOWN' | 'COMBAT' | 'HERO' | 'QUESTS' | 'LOG' | 'SAVE' | 'VICTORY' | 'DEFEAT';

export interface GameSnapshot {
  day: number;
  week: number;
  resources: Resources;
  map: Tile[][];
  towns: Town[];
  heroes: Hero[];
  quests: Quest[];
  selectedHeroId: string;
  logs: string[];
  dynastyPoints: number;
}
