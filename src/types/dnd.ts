export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export type AbilityMethod = 'pointbuy' | 'standard' | 'manual';

export type AppView = 'library' | 'constructor' | 'sheet';

export interface AbilitiesMap {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export interface CurrencyMap {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
}

export interface DeathSavesMap {
  successes: number;
  failures: number;
}

export interface AttackItem {
  id: string;
  name: string;
  ability: AbilityKey;
  bonus: number;
  damage: string;
  damageType: string;
  proficient: boolean;
  notes: string;
  weight?: number;
  linkedItemId?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  qty: number;
  weight: number;
  category: 'weapon' | 'armor' | 'gear' | 'magic' | 'consumable';
  notes: string;
  equipped: boolean;
  linkedAttackId?: string;
}

export interface SpellItem {
  id: string;
  name: string;
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  prepared: boolean;
  concentration: boolean;
  ritual: boolean;
  description: string;
}

export interface FeatureItem {
  id: string;
  name: string;
  source: string;
  description: string;
}

export interface Character {
  id: string;
  ownerId: string;
  name: string;
  playerName: string;
  raceId: string;
  subraceName: string;
  classId: string;
  subclassName: string;
  backgroundId: string;
  alignment: string;
  level: number;
  experience: number;
  portraitKey: string;
  customPortrait?: string;
  abilityMethod: AbilityMethod;
  baseAbilities: AbilitiesMap;
  racialBonuses: AbilitiesMap;
  hpMax: number;
  hpCurrent: number;
  hpTemp: number;
  hitDiceSpent: number;
  acOverride: number;
  acBonus?: number;
  equippedArmorId: string;
  shieldEquipped: boolean;
  speed: number;
  initiativeBonus: number;
  inspiration: boolean;
  deathSaves: DeathSavesMap;
  savingThrowProficiencies: AbilityKey[];
  skillProficiencies: string[];
  skillExpertise: string[];
  languages: string[];
  otherProficiencies: string;
  attacks: AttackItem[];
  inventory: InventoryItem[];
  currency: CurrencyMap;
  spells: SpellItem[];
  spellSlotsUsed: Record<string, number>;
  resourceSpent?: Record<string, number>;
  features: FeatureItem[];
  traits: string;
  ideals: string;
  bonds: string;
  flaws: string;
  backstory: string;
  appearance: string;
  notes: string;
  conditions: string[];
  updatedAtMs?: number;
}

export interface ClassProgressionFeature {
  id: string;
  level: number;
  name: string;
  source: string;
  description: string;
  subclassName?: string;
}

export interface ClassResourceState {
  id: string;
  name: string;
  kind: 'pool' | 'charges';
  max: number;
  spent: number;
  remaining: number;
  resetOn: 'КО' | 'ДО' | 'КО / ДО' | 'Особый';
  unitLabel?: string;
  unlimited?: boolean;
}

export interface SkillDef {
  id: string;
  name: string;
  ability: AbilityKey;
}

export interface RaceSubrace {
  name: string;
  bonuses: Partial<AbilitiesMap>;
  speed?: number;
  traits: FeatureItem[];
}

export interface RaceDef {
  id: string;
  name: string;
  description: string;
  speed: number;
  size: string;
  bonuses: Partial<AbilitiesMap>;
  languages: string[];
  traits: FeatureItem[];
  subraces?: RaceSubrace[];
  recommendedPortrait: string;
}

export interface ClassDef {
  id: string;
  name: string;
  description: string;
  hitDie: number;
  primaryAbilities: AbilityKey[];
  savingThrows: AbilityKey[];
  armorProficiencies: string;
  weaponProficiencies: string;
  skillChoicesCount: number;
  skillChoices: string[];
  subclasses: string[];
  spellcastingAbility?: AbilityKey;
  casterType?: 'full' | 'half' | 'half_artificer' | 'pact' | 'none';
  defaultArmorId: string;
  defaultShield: boolean;
  defaultAttacks: Omit<AttackItem, 'id'>[];
  defaultGear: Omit<InventoryItem, 'id'>[];
  features: FeatureItem[];
  defaultSpells?: Omit<SpellItem, 'id'>[];
  recommendedPortrait: string;
}

export interface BackgroundDef {
  id: string;
  name: string;
  description: string;
  skills: string[];
  extraLanguages: number;
  tools: string;
  gold: number;
  gear: Omit<InventoryItem, 'id'>[];
  feature: FeatureItem;
}

export interface ArmorDef {
  id: string;
  name: string;
  category: 'none' | 'light' | 'medium' | 'heavy';
  baseAc: number;
  maxDex: number | null;
  weight: number;
}

export interface PortraitPreset {
  key: string;
  label: string;
  src: string;
}

export interface DiceRollEntry {
  id: string;
  label: string;
  formula: string;
  rolls: number[];
  modifier: number;
  total: number;
  mode: 'normal' | 'advantage' | 'disadvantage';
  discarded?: number;
  timestamp: string;
}
