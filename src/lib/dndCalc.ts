import { CLASS_PROGRESSION, findWeaponWeight, isLikelyNonPhysicalAttack, WEAPONS_CATALOG } from '../data/classProgression';
import { ARMORS, CLASSES, PORTRAIT_PRESETS, RACES, SKILLS } from '../data/dnd5e';
import {
  AbilitiesMap,
  AbilityKey,
  AttackItem,
  Character,
  ClassDef,
  ClassResourceState,
  DiceRollEntry,
  FeatureItem,
  InventoryItem,
} from '../types/dnd';

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

export const POINT_BUY_BUDGET = 27;

export const POINT_BUY_COST: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

export const EXTENDED_POINT_BUY_COST: Record<number, number> = {
  3: -9,
  4: -6,
  5: -4,
  6: -2,
  7: -1,
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
  16: 12,
  17: 15,
  18: 19,
};

export interface PointBuyRules {
  budget: number;
  minScore: number;
  maxScore: number;
  costs: Record<number, number>;
  allowOverBudget: boolean;
}

export const DEFAULT_POINT_BUY_RULES: PointBuyRules = {
  budget: POINT_BUY_BUDGET,
  minScore: 8,
  maxScore: 15,
  costs: { ...EXTENDED_POINT_BUY_COST },
  allowOverBudget: false,
};

export interface PointBuyPreset {
  id: string;
  label: string;
  scores: [number, number, number, number, number, number];
  hint: string;
}

export const POINT_BUY_PRESETS: PointBuyPreset[] = [
  { id: 'standard', label: '15 / 14 / 13 / 12 / 10 / 8', scores: [15, 14, 13, 12, 10, 8], hint: 'Стандартный набор' },
  { id: 'minimax', label: '15 / 15 / 15 / 8 / 8 / 8', scores: [15, 15, 15, 8, 8, 8], hint: 'Три максимума' },
  { id: 'tri_hero', label: '15 / 15 / 14 / 10 / 8 / 8', scores: [15, 15, 14, 10, 8, 8], hint: 'Боевой акцент' },
  { id: 'dual_focus', label: '15 / 14 / 14 / 10 / 10 / 8', scores: [15, 14, 14, 10, 10, 8], hint: 'Гибкий фокус' },
  { id: 'triple_14', label: '14 / 14 / 14 / 10 / 10 / 10', scores: [14, 14, 14, 10, 10, 10], hint: 'Без штрафов' },
  { id: 'balanced', label: '13 / 13 / 13 / 12 / 12 / 12', scores: [13, 13, 13, 12, 12, 12], hint: 'Ровный баланс' },
];

export const FULL_CASTER_SLOTS: Record<number, number[]> = {
  1: [2],
  2: [3],
  3: [4, 2],
  4: [4, 3],
  5: [4, 3, 2],
  6: [4, 3, 3],
  7: [4, 3, 3, 1],
  8: [4, 3, 3, 2],
  9: [4, 3, 3, 3, 1],
  10: [4, 3, 3, 3, 2],
  11: [4, 3, 3, 3, 2, 1],
  12: [4, 3, 3, 3, 2, 1],
  13: [4, 3, 3, 3, 2, 1, 1],
  14: [4, 3, 3, 3, 2, 1, 1],
  15: [4, 3, 3, 3, 2, 1, 1, 1],
  16: [4, 3, 3, 3, 2, 1, 1, 1],
  17: [4, 3, 3, 3, 2, 1, 1, 1, 1],
  18: [4, 3, 3, 3, 3, 1, 1, 1, 1],
  19: [4, 3, 3, 3, 3, 2, 1, 1, 1],
  20: [4, 3, 3, 3, 3, 2, 2, 1, 1],
};

export const HALF_CASTER_SLOTS: Record<number, number[]> = {
  1: [],
  2: [2],
  3: [3],
  4: [3],
  5: [4, 2],
  6: [4, 2],
  7: [4, 3],
  8: [4, 3],
  9: [4, 3, 2],
  10: [4, 3, 2],
  11: [4, 3, 3],
  12: [4, 3, 3],
  13: [4, 3, 3, 1],
  14: [4, 3, 3, 1],
  15: [4, 3, 3, 2],
  16: [4, 3, 3, 2],
  17: [4, 3, 3, 3, 1],
  18: [4, 3, 3, 3, 1],
  19: [4, 3, 3, 3, 2],
  20: [4, 3, 3, 3, 2],
};

export const PACT_SLOTS: Record<number, { level: number; count: number }> = {
  1: { level: 1, count: 1 },
  2: { level: 1, count: 2 },
  3: { level: 2, count: 2 },
  4: { level: 2, count: 2 },
  5: { level: 3, count: 2 },
  6: { level: 3, count: 2 },
  7: { level: 4, count: 2 },
  8: { level: 4, count: 2 },
  9: { level: 5, count: 2 },
  10: { level: 5, count: 2 },
  11: { level: 5, count: 3 },
  12: { level: 5, count: 3 },
  13: { level: 5, count: 3 },
  14: { level: 5, count: 3 },
  15: { level: 5, count: 3 },
  16: { level: 5, count: 3 },
  17: { level: 5, count: 4 },
  18: { level: 5, count: 4 },
  19: { level: 5, count: 4 },
  20: { level: 5, count: 4 },
};

export function getAbilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatMod(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function getProficiencyBonus(level: number): number {
  return Math.ceil(Math.max(1, Math.min(20, level)) / 4) + 1;
}

export function getTotalAbilityScore(character: Character, key: AbilityKey): number {
  const base = character.baseAbilities[key] ?? 10;
  const bonus = character.racialBonuses[key] ?? 0;
  return Math.max(1, Math.min(30, base + bonus));
}

export function getTotalAbilities(character: Character): AbilitiesMap {
  return {
    str: getTotalAbilityScore(character, 'str'),
    dex: getTotalAbilityScore(character, 'dex'),
    con: getTotalAbilityScore(character, 'con'),
    int: getTotalAbilityScore(character, 'int'),
    wis: getTotalAbilityScore(character, 'wis'),
    cha: getTotalAbilityScore(character, 'cha'),
  };
}

export function getScorePointCost(score: number, costs: Record<number, number> = EXTENDED_POINT_BUY_COST): number {
  if (score in costs) return costs[score];
  return POINT_BUY_COST[score] ?? 0;
}

export function getPointBuySpent(
  base: AbilitiesMap,
  costs: Record<number, number> = EXTENDED_POINT_BUY_COST,
): number {
  return (Object.keys(base) as AbilityKey[]).reduce((sum, key) => {
    const val = base[key];
    return sum + getScorePointCost(val, costs);
  }, 0);
}

export function getClassDef(classId: string): ClassDef | undefined {
  return CLASSES.find((c) => c.id === classId);
}

export function getRaceDef(raceId: string) {
  return RACES.find((r) => r.id === raceId);
}

/** Official D&D 5e (2014 PHB) XP thresholds for levels 1–20 */
export const XP_THRESHOLDS: Record<number, number> = {
  1: 0,
  2: 300,
  3: 900,
  4: 2700,
  5: 6500,
  6: 14000,
  7: 23000,
  8: 34000,
  9: 48000,
  10: 64000,
  11: 85000,
  12: 100000,
  13: 120000,
  14: 140000,
  15: 165000,
  16: 195000,
  17: 225000,
  18: 265000,
  19: 305000,
  20: 355000,
};

export function getExperienceForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(20, Math.round(level)));
  return XP_THRESHOLDS[clamped] ?? 0;
}

export function getNextLevelExperience(level: number): number | null {
  const clamped = Math.max(1, Math.min(20, Math.round(level)));
  if (clamped >= 20) return null;
  return XP_THRESHOLDS[clamped + 1] ?? null;
}

export function getLevelFromExperience(xp: number): number {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  let result = 1;
  for (let lvl = 2; lvl <= 20; lvl += 1) {
    if (safeXp >= XP_THRESHOLDS[lvl]) {
      result = lvl;
    } else {
      break;
    }
  }
  return result;
}

export function getExperienceProgress(xp: number, level: number): {
  currentLevelXp: number;
  nextLevelXp: number | null;
  remaining: number;
  pct: number;
} {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  const currentLevelXp = getExperienceForLevel(level);
  const nextLevelXp = getNextLevelExperience(level);
  if (nextLevelXp === null) {
    return { currentLevelXp, nextLevelXp: null, remaining: 0, pct: 100 };
  }
  const span = Math.max(1, nextLevelXp - currentLevelXp);
  const rawPct = ((safeXp - currentLevelXp) / span) * 100;
  return {
    currentLevelXp,
    nextLevelXp,
    remaining: Math.max(0, nextLevelXp - safeXp),
    pct: Math.max(0, Math.min(100, Math.round(rawPct))),
  };
}

export function getPortraitSrc(key: string, customPortrait?: string): string | null {
  if (customPortrait && /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(customPortrait)) {
    return customPortrait;
  }
  if (!key) return null;
  return PORTRAIT_PRESETS.find((p) => p.key === key)?.src ?? null;
}

export function computeAC(character: Character): number {
  if (character.acOverride > 0) return character.acOverride;
  const dexMod = getAbilityMod(getTotalAbilityScore(character, 'dex'));
  const conMod = getAbilityMod(getTotalAbilityScore(character, 'con'));
  const wisMod = getAbilityMod(getTotalAbilityScore(character, 'wis'));
  const armor = ARMORS.find((a) => a.id === character.equippedArmorId) ?? ARMORS[0];
  let ac = 10 + dexMod;

  if (armor.id === 'none') {
    if (character.classId === 'barbarian') {
      ac = 10 + dexMod + conMod;
    } else if (character.classId === 'monk' && !character.shieldEquipped) {
      ac = 10 + dexMod + wisMod;
    } else {
      ac = 10 + dexMod;
    }
  } else {
    const effectiveDex =
      armor.category === 'heavy' || armor.maxDex === 0
        ? 0
        : armor.maxDex === null
          ? dexMod
          : Math.min(dexMod, armor.maxDex);
    ac = armor.baseAc + effectiveDex;
  }

  if (character.shieldEquipped) {
    ac += 2;
  }
  ac += character.acBonus || 0;
  return Math.max(1, ac);
}

export function describeAC(character: Character): string {
  if (character.acOverride > 0) {
    return `Задано вручную: ${character.acOverride}`;
  }
  const dexMod = getAbilityMod(getTotalAbilityScore(character, 'dex'));
  const conMod = getAbilityMod(getTotalAbilityScore(character, 'con'));
  const wisMod = getAbilityMod(getTotalAbilityScore(character, 'wis'));
  const armor = ARMORS.find((a) => a.id === character.equippedArmorId) ?? ARMORS[0];
  const parts: string[] = [];

  if (armor.id === 'none') {
    parts.push('10');
    parts.push(`ЛОВ (${formatMod(dexMod)})`);
    if (character.classId === 'barbarian') {
      parts.push(`ТЕЛ (${formatMod(conMod)})`);
    } else if (character.classId === 'monk' && !character.shieldEquipped) {
      parts.push(`МУД (${formatMod(wisMod)})`);
    }
  } else {
    parts.push(`${armor.name} (${armor.baseAc})`);
    if (armor.maxDex === null) {
      parts.push(`ЛОВ (${formatMod(dexMod)})`);
    } else if (armor.maxDex > 0) {
      const capped = Math.min(dexMod, armor.maxDex);
      parts.push(`ЛОВ (${formatMod(capped)}, макс. +${armor.maxDex})`);
    }
  }

  if (character.shieldEquipped) {
    parts.push('Щит (+2)');
  }
  if (character.acBonus) {
    parts.push(`Бонус (${formatMod(character.acBonus)})`);
  }
  return parts.join(' + ');
}

export function computeInitiative(character: Character): number {
  return getAbilityMod(getTotalAbilityScore(character, 'dex')) + (character.initiativeBonus || 0);
}

export function computeSaveBonus(character: Character, key: AbilityKey): number {
  const mod = getAbilityMod(getTotalAbilityScore(character, key));
  const prof = character.savingThrowProficiencies.includes(key) ? getProficiencyBonus(character.level) : 0;
  return mod + prof;
}

export function computeSkillBonus(character: Character, skillId: string): number {
  const skill = SKILLS.find((s) => s.id === skillId);
  if (!skill) return 0;
  const mod = getAbilityMod(getTotalAbilityScore(character, skill.ability));
  const pb = getProficiencyBonus(character.level);
  const isProf = character.skillProficiencies.includes(skillId);
  const isExp = character.skillExpertise.includes(skillId);
  return mod + (isExp ? pb * 2 : isProf ? pb : 0);
}

export function computePassivePerception(character: Character): number {
  return 10 + computeSkillBonus(character, 'perception');
}

export function computeSpellSlotsMax(classId: string, level: number): Record<number, number> {
  const cls = getClassDef(classId);
  const lvl = Math.max(1, Math.min(20, level));
  const result: Record<number, number> = {};
  if (!cls || !cls.casterType || cls.casterType === 'none') return result;

  if (cls.casterType === 'pact') {
    const pact = PACT_SLOTS[lvl];
    if (pact) result[pact.level] = pact.count;
    return result;
  }

  const ARTIFICER_SLOTS: Record<number, number[]> = {
    1: [2], 2: [2], 3: [3], 4: [3], 5: [4, 2], 6: [4, 2], 7: [4, 3], 8: [4, 3],
    9: [4, 3, 2], 10: [4, 3, 2], 11: [4, 3, 3], 12: [4, 3, 3],
    13: [4, 3, 3, 1], 14: [4, 3, 3, 1], 15: [4, 3, 3, 2], 16: [4, 3, 3, 2],
    17: [4, 3, 3, 3, 1], 18: [4, 3, 3, 3, 1], 19: [4, 3, 3, 3, 2], 20: [4, 3, 3, 3, 2],
  };

  const arr =
    cls.casterType === 'full'
      ? FULL_CASTER_SLOTS[lvl]
      : cls.casterType === 'half_artificer'
      ? ARTIFICER_SLOTS[lvl]
      : HALF_CASTER_SLOTS[lvl];
  (arr || []).forEach((count, idx) => {
    if (count > 0) result[idx + 1] = count;
  });
  return result;
}

export function computeSpellStats(character: Character): {
  ability: AbilityKey | null;
  dc: number;
  attackBonus: number;
} {
  const cls = getClassDef(character.classId);
  if (!cls?.spellcastingAbility) {
    return { ability: null, dc: 0, attackBonus: 0 };
  }
  const mod = getAbilityMod(getTotalAbilityScore(character, cls.spellcastingAbility));
  const pb = getProficiencyBonus(character.level);
  return {
    ability: cls.spellcastingAbility,
    dc: 8 + pb + mod,
    attackBonus: pb + mod,
  };
}

export function suggestHpMax(classId: string, level: number, conScore: number, isHillDwarf = false): number {
  const cls = getClassDef(classId);
  const hd = cls?.hitDie ?? 8;
  const conMod = getAbilityMod(conScore);
  const lvl = Math.max(1, Math.min(20, level));
  const perLevelAvg = Math.floor(hd / 2) + 1;
  const base = hd + conMod + (lvl - 1) * (perLevelAvg + conMod);
  const dwarfBonus = isHillDwarf ? lvl : 0;
  return Math.max(lvl, base + dwarfBonus);
}

export function computeCarryWeight(inventory: InventoryItem[]): number {
  return Math.round(inventory.reduce((sum, item) => sum + item.qty * item.weight, 0) * 10) / 10;
}

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function rollDiceFormula(
  formula: string,
  label: string,
  mode: 'normal' | 'advantage' | 'disadvantage' = 'normal',
): DiceRollEntry {
  const clean = formula.trim().toLowerCase().replace(/\s+/g, '');
  const match = clean.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  let count = 1;
  let sides = 20;
  let modifier = 0;

  if (match) {
    count = Math.max(1, Math.min(20, parseInt(match[1] || '1', 10)));
    sides = Math.max(2, Math.min(100, parseInt(match[2], 10)));
    modifier = match[3] ? parseInt(match[3], 10) : 0;
  }

  let rolls: number[] = [];
  let discarded: number | undefined;

  if (count === 1 && sides === 20 && mode !== 'normal') {
    const r1 = 1 + Math.floor(Math.random() * 20);
    const r2 = 1 + Math.floor(Math.random() * 20);
    if (mode === 'advantage') {
      rolls = [Math.max(r1, r2)];
      discarded = Math.min(r1, r2);
    } else {
      rolls = [Math.min(r1, r2)];
      discarded = Math.max(r1, r2);
    }
  } else {
    for (let i = 0; i < count; i += 1) {
      rolls.push(1 + Math.floor(Math.random() * sides));
    }
  }

  const total = rolls.reduce((a, b) => a + b, 0) + modifier;
  const now = new Date();
  const timestamp = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return {
    id: makeId('roll'),
    label,
    formula: `${count}d${sides}${modifier === 0 ? '' : modifier > 0 ? `+${modifier}` : modifier}`,
    rolls,
    modifier,
    total,
    mode: count === 1 && sides === 20 ? mode : 'normal',
    discarded,
    timestamp,
  };
}

function clampInt(val: number, min: number, max: number): number {
  const n = Number.isFinite(val) ? Math.round(val) : min;
  return Math.max(min, Math.min(max, n));
}

function safeStr(val: string | undefined, max: number): string {
  return (val ?? '').slice(0, max);
}

function safeSlug(val: string | undefined, fallback: string, max = 40): string {
  const cleaned = (val ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, max);
  return cleaned || fallback;
}

/**
 * Normalizes character fields and enforces safe bounds on import/save.
 */
export function sanitizeCharacterPayload(char: Character, ownerId: string) {
  const safeId = (char.id || makeId('char')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || makeId('char');
  const safeOwner = ownerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const spellSlotsUsed: Record<string, number> = {};
  for (let i = 1; i <= 9; i += 1) {
    const key = String(i);
    if (key in (char.spellSlotsUsed || {})) {
      spellSlotsUsed[key] = clampInt(char.spellSlotsUsed[key] ?? 0, 0, 10);
    }
  }

  return {
    id: safeId,
    ownerId: safeOwner,
    name: safeStr(char.name.trim(), 80) || 'Безымянный герой',
    playerName: safeStr(char.playerName, 60),
    raceId: safeSlug(char.raceId, 'human', 40),
    subraceName: safeStr(char.subraceName, 60),
    classId: safeSlug(char.classId, 'fighter', 40),
    subclassName: safeStr(char.subclassName, 60),
    backgroundId: safeSlug(char.backgroundId, 'soldier', 40),
    alignment: safeStr(char.alignment, 40),
    level: clampInt(char.level, 1, 20),
    experience: clampInt(char.experience, 0, 1000000),
    portraitKey: (char.portraitKey ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40),
    customPortrait:
      typeof char.customPortrait === 'string' &&
      /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(char.customPortrait) &&
      char.customPortrait.length <= 600_000
        ? char.customPortrait
        : undefined,
    abilityMethod: (['pointbuy', 'standard', 'manual'].includes(char.abilityMethod) ? char.abilityMethod : 'standard') as 'pointbuy' | 'standard' | 'manual',
    baseAbilities: {
      str: clampInt(char.baseAbilities.str, 1, 30),
      dex: clampInt(char.baseAbilities.dex, 1, 30),
      con: clampInt(char.baseAbilities.con, 1, 30),
      int: clampInt(char.baseAbilities.int, 1, 30),
      wis: clampInt(char.baseAbilities.wis, 1, 30),
      cha: clampInt(char.baseAbilities.cha, 1, 30),
    },
    racialBonuses: {
      str: clampInt(char.racialBonuses.str, -5, 10),
      dex: clampInt(char.racialBonuses.dex, -5, 10),
      con: clampInt(char.racialBonuses.con, -5, 10),
      int: clampInt(char.racialBonuses.int, -5, 10),
      wis: clampInt(char.racialBonuses.wis, -5, 10),
      cha: clampInt(char.racialBonuses.cha, -5, 10),
    },
    hpMax: clampInt(char.hpMax, 1, 999),
    hpCurrent: clampInt(char.hpCurrent, 0, 999),
    hpTemp: clampInt(char.hpTemp, 0, 999),
    hitDiceSpent: clampInt(char.hitDiceSpent, 0, 20),
    acOverride: clampInt(char.acOverride, 0, 40),
    acBonus: clampInt(char.acBonus ?? 0, -10, 20),
    equippedArmorId: safeStr(char.equippedArmorId || 'none', 40),
    shieldEquipped: Boolean(char.shieldEquipped),
    speed: clampInt(char.speed, 0, 200),
    initiativeBonus: clampInt(char.initiativeBonus, -10, 20),
    inspiration: Boolean(char.inspiration),
    deathSaves: {
      successes: clampInt(char.deathSaves?.successes ?? 0, 0, 3),
      failures: clampInt(char.deathSaves?.failures ?? 0, 0, 3),
    },
    savingThrowProficiencies: (char.savingThrowProficiencies || []).slice(0, 6).map((s) => safeStr(s, 10)),
    skillProficiencies: (char.skillProficiencies || []).slice(0, 18).map((s) => safeStr(s, 30)),
    skillExpertise: (char.skillExpertise || []).slice(0, 18).map((s) => safeStr(s, 30)),
    languages: (char.languages || []).slice(0, 20).map((s) => safeStr(s, 40)),
    otherProficiencies: safeStr(char.otherProficiencies, 1000),
    attacks: (char.attacks || []).slice(0, 20).map((a) => ({
      id: safeStr(a.id || makeId('atk'), 64),
      name: safeStr(a.name, 80),
      ability: a.ability,
      bonus: clampInt(a.bonus, -10, 20),
      damage: safeStr(a.damage, 30),
      damageType: safeStr(a.damageType, 40),
      proficient: Boolean(a.proficient),
      notes: safeStr(a.notes, 200),
      weight: typeof a.weight === 'number' && Number.isFinite(a.weight) ? Math.max(0, Math.min(1000, a.weight)) : undefined,
      linkedItemId: a.linkedItemId ? safeStr(a.linkedItemId, 64) : undefined,
    })),
    inventory: (char.inventory || []).slice(0, 80).map((i) => ({
      id: safeStr(i.id || makeId('inv'), 64),
      name: safeStr(i.name, 80),
      qty: clampInt(i.qty, 0, 9999),
      weight: Number.isFinite(i.weight) ? Math.max(0, Math.min(10000, i.weight)) : 0,
      category: i.category,
      notes: safeStr(i.notes, 200),
      equipped: Boolean(i.equipped),
      linkedAttackId: i.linkedAttackId ? safeStr(i.linkedAttackId, 64) : undefined,
    })),
    currency: {
      cp: clampInt(char.currency?.cp ?? 0, 0, 1000000),
      sp: clampInt(char.currency?.sp ?? 0, 0, 1000000),
      ep: clampInt(char.currency?.ep ?? 0, 0, 1000000),
      gp: clampInt(char.currency?.gp ?? 0, 0, 1000000),
      pp: clampInt(char.currency?.pp ?? 0, 0, 1000000),
    },
    spells: (char.spells || []).slice(0, 80).map((sp) => ({
      id: safeStr(sp.id || makeId('sp'), 64),
      name: safeStr(sp.name, 80),
      level: clampInt(sp.level, 0, 9),
      school: safeStr(sp.school, 40),
      castingTime: safeStr(sp.castingTime, 50),
      range: safeStr(sp.range, 50),
      components: safeStr(sp.components, 30),
      duration: safeStr(sp.duration, 50),
      prepared: Boolean(sp.prepared),
      concentration: Boolean(sp.concentration),
      ritual: Boolean(sp.ritual),
      description: safeStr(sp.description, 1000),
    })),
    spellSlotsUsed,
    resourceSpent: Object.fromEntries(
      Object.entries(char.resourceSpent || {})
        .slice(0, 20)
        .map(([k, v]) => [safeStr(k, 40), clampInt(v ?? 0, 0, 500)]),
    ),
    features: (char.features || []).slice(0, 80).map((f) => ({
      id: safeStr(f.id || makeId('ft'), 64),
      name: safeStr(f.name, 80),
      source: safeStr(f.source, 60),
      description: safeStr(f.description, 1200),
    })),
    traits: safeStr(char.traits, 1000),
    ideals: safeStr(char.ideals, 1000),
    bonds: safeStr(char.bonds, 1000),
    flaws: safeStr(char.flaws, 1000),
    backstory: safeStr(char.backstory, 4000),
    appearance: safeStr(char.appearance, 1000),
    notes: safeStr(char.notes, 4000),
    conditions: (char.conditions || []).slice(0, 15).map((c) => safeStr(c, 40)),
  };
}

/**
 * Computes dynamic class resources (pools & charge checkboxes) strictly from class, level, and modifiers.
 */
export function computeClassResources(character: Character): ClassResourceState[] {
  const lvl = clampInt(character.level, 1, 20);
  const chaMod = getAbilityMod(getTotalAbilityScore(character, 'cha'));
  const intMod = getAbilityMod(getTotalAbilityScore(character, 'int'));
  const wisMod = getAbilityMod(getTotalAbilityScore(character, 'wis'));
  const spentMap = character.resourceSpent || {};

  const makePool = (
    id: string,
    name: string,
    max: number,
    resetOn: ClassResourceState['resetOn'],
    unitLabel = 'хитов',
  ): ClassResourceState => {
    const spent = Math.max(0, Math.min(max, spentMap[id] ?? 0));
    return { id, name, kind: 'pool', max, spent, remaining: Math.max(0, max - spent), resetOn, unitLabel };
  };

  const makeCharges = (
    id: string,
    name: string,
    max: number,
    resetOn: ClassResourceState['resetOn'],
    unlimited = false,
  ): ClassResourceState => {
    const safeMax = Math.max(1, max);
    const spent = unlimited ? 0 : Math.max(0, Math.min(safeMax, spentMap[id] ?? 0));
    return { id, name, kind: 'charges', max: safeMax, spent, remaining: Math.max(0, safeMax - spent), resetOn, unlimited };
  };

  switch (character.classId) {
    case 'paladin': {
      const list: ClassResourceState[] = [
        makePool('pal_loh', 'Наложение рук', lvl * 5, 'ДО', 'хитов'),
        makeCharges('pal_sense', 'Божественное чувство', Math.max(1, 1 + chaMod), 'ДО'),
      ];
      if (lvl >= 3) {
        const cdMax = lvl >= 18 ? 3 : lvl >= 6 ? 2 : 1;
        list.push(makeCharges('pal_cd', 'Божественный канал', cdMax, 'КО / ДО'));
      }
      if (lvl >= 14) {
        list.push(makeCharges('pal_cleanse', 'Очищающее касание', Math.max(1, chaMod), 'ДО'));
      }
      return list;
    }
    case 'barbarian': {
      const rages = lvl >= 20 ? 99 : lvl >= 17 ? 6 : lvl >= 12 ? 5 : lvl >= 6 ? 4 : lvl >= 3 ? 3 : 2;
      return [makeCharges('bar_rage', 'Ярость', rages, 'ДО', lvl >= 20)];
    }
    case 'bard': {
      const die = lvl >= 15 ? 'd12' : lvl >= 10 ? 'd10' : lvl >= 5 ? 'd8' : 'd6';
      return [
        makeCharges('brd_insp', `Вдохновение барда (${die})`, Math.max(1, chaMod), lvl >= 5 ? 'КО / ДО' : 'ДО'),
      ];
    }
    case 'fighter': {
      const list: ClassResourceState[] = [makeCharges('ftr_wind', 'Второе дыхание', 1, 'КО')];
      if (lvl >= 2) {
        list.push(makeCharges('ftr_surge', 'Всплеск действий', lvl >= 17 ? 2 : 1, 'КО'));
      }
      if (lvl >= 9) {
        list.push(makeCharges('ftr_indom', 'Непоколебимый', lvl >= 17 ? 3 : lvl >= 13 ? 2 : 1, 'ДО'));
      }
      if (character.subclassName === 'Мастер боевых искусств' && lvl >= 3) {
        list.push(makeCharges('ftr_sup', lvl >= 15 ? 'Кости превосходства (d10/d12)' : 'Кости превосходства', lvl >= 15 ? 6 : lvl >= 7 ? 5 : 4, 'КО'));
      }
      return list;
    }
    case 'cleric': {
      const list: ClassResourceState[] = [];
      if (lvl >= 2) {
        const cdMax = lvl >= 18 ? 3 : lvl >= 6 ? 2 : 1;
        list.push(makeCharges('clr_cd', 'Божественный канал', cdMax, 'КО / ДО'));
      }
      if (lvl >= 10) {
        list.push(makeCharges('clr_int', 'Божественное вмешательство', 1, 'Особый'));
      }
      return list;
    }
    case 'druid': {
      if (lvl < 2) return [];
      return [makeCharges('drd_ws', 'Дикий облик', lvl >= 20 ? 99 : 2, 'КО', lvl >= 20)];
    }
    case 'monk': {
      if (lvl < 2) return [];
      return [makePool('mnk_ki', 'Очки ци (Ки)', lvl, 'КО', 'ци')];
    }
    case 'sorcerer': {
      if (lvl < 2) return [];
      return [makePool('sor_pts', 'Единицы чародейства', lvl, 'ДО', 'ед.')];
    }
    case 'wizard': {
      const list: ClassResourceState[] = [
        makePool('wiz_rec', 'Магическое восстановление (круги)', Math.ceil(lvl / 2), 'ДО', 'кр.'),
      ];
      if (character.subclassName === 'Школа Прорицания' && lvl >= 2) {
        list.push(makeCharges('wiz_port', 'Знамение (кубики)', lvl >= 14 ? 3 : 2, 'ДО'));
      }
      return list;
    }
    case 'artificer': {
      const list: ClassResourceState[] = [];
      if (lvl >= 7) {
        list.push(makeCharges('art_flash', 'Вспышка гениальности', Math.max(1, intMod), 'ДО'));
      }
      return list;
    }
    case 'warlock': {
      if (lvl < 11) return [];
      const arcCount = (lvl >= 17 ? 1 : 0) + (lvl >= 15 ? 1 : 0) + (lvl >= 13 ? 1 : 0) + 1;
      return [makeCharges('wlk_arc', 'Мистический арканум (6–9 кр.)', arcCount, 'ДО')];
    }
    case 'ranger': {
      if (lvl < 3) return [];
      return [makeCharges('rng_sense', 'Первозданная осведомлённость', Math.max(1, wisMod), 'ДО')];
    }
    case 'rogue': {
      if (lvl < 20) return [];
      return [makeCharges('rog_luck', 'Удар удачи', 1, 'КО / ДО')];
    }
    case 'blood_hunter': {
      const bmMax = lvl >= 17 ? 4 : lvl >= 13 ? 3 : lvl >= 6 ? 2 : 1;
      return [makeCharges('bh_mal', 'Кровавое проклятие', bmMax, 'КО / ДО')];
    }
    default:
      return [];
  }
}

const ALL_MANAGED_CLASS_FEATURE_IDS = new Set<string>([
  ...CLASSES.flatMap((c) => c.features.map((f) => f.id)),
  ...Object.values(CLASS_PROGRESSION).flatMap((list) => list.map((f) => f.id)),
]);

/**
 * Synchronizes class & subclass features in `features` according to classId, subclassName, and level.
 * Preserves race, subrace, background, and any manually added features.
 */
export function syncClassProgressionFeatures(
  existingFeatures: FeatureItem[],
  classId: string,
  subclassName: string,
  level: number,
): FeatureItem[] {
  const safeLevel = clampInt(level, 1, 20);
  const cls = CLASSES.find((c) => c.id === classId) ?? CLASSES[0];
  const nonClassFeatures = (existingFeatures || []).filter(
    (f) => !ALL_MANAGED_CLASS_FEATURE_IDS.has(f.id) && !f.id.startsWith('prog_'),
  );

  const lvl1Features: FeatureItem[] = cls.features.map((f) => ({ ...f }));
  const progressionList = (CLASS_PROGRESSION[classId] || []).filter(
    (pf) => pf.level <= safeLevel && (!pf.subclassName || pf.subclassName === subclassName),
  );

  // If the user selected a subclass that has no custom entries in CLASS_PROGRESSION at its unlock level,
  // still ensure a subclass milestone entry appears once unlocked.
  const hasExplicitSubclassEntries = (CLASS_PROGRESSION[classId] || []).some(
    (pf) => pf.subclassName === subclassName,
  );
  const subclassUnlockLevel = ['cleric', 'sorcerer', 'warlock'].includes(classId)
    ? 1
    : ['wizard', 'druid'].includes(classId)
      ? 2
      : 3;
  const fallbackSubclassFeature: FeatureItem[] =
    subclassName && !hasExplicitSubclassEntries && safeLevel >= subclassUnlockLevel
      ? [
          {
            id: `prog_sub_generic_${classId}`,
            name: `Специализация: ${subclassName}`,
            source: `${subclassName} ${subclassUnlockLevel} ур.`,
            description: `Активные умения и дары выбранного подкласса «${subclassName}» (уровень ${safeLevel}).`,
          },
        ]
      : [];

  const unlockedProgression: FeatureItem[] = progressionList.map((pf) => ({
    id: pf.id,
    name: pf.name,
    source: pf.source,
    description: pf.description,
  }));

  return [...nonClassFeatures, ...lvl1Features, ...unlockedProgression, ...fallbackSubclassFeature];
}

/**
 * Links existing or starter weapons between Attacks and Inventory, creating missing inventory weapon rows.
 */
export function reconcileWeaponLinks(
  attacks: AttackItem[],
  inventory: InventoryItem[],
): { attacks: AttackItem[]; inventory: InventoryItem[] } {
  const nextInventory = inventory.map((i) => ({ ...i }));
  const nextAttacks = attacks.map((a) => {
    if (isLikelyNonPhysicalAttack(a.name)) {
      return { ...a, weight: a.weight ?? 0 };
    }

    // Already linked and counterpart exists?
    if (a.linkedItemId) {
      const linked = nextInventory.find((i) => i.id === a.linkedItemId);
      if (linked) {
        if (!linked.linkedAttackId) linked.linkedAttackId = a.id;
        return { ...a, weight: a.weight ?? linked.weight };
      }
    }

    // Check by linkedAttackId
    const backLinked = nextInventory.find((i) => i.linkedAttackId === a.id);
    if (backLinked) {
      return { ...a, linkedItemId: backLinked.id, weight: a.weight ?? backLinked.weight };
    }

    // Try pairing with an unlinked weapon row in inventory by name
    const lowName = a.name.trim().toLowerCase();
    const candidate = nextInventory.find(
      (i) =>
        !i.linkedAttackId &&
        i.category === 'weapon' &&
        (i.name.trim().toLowerCase() === lowName || i.name.trim().toLowerCase().includes(lowName)),
    );
    if (candidate) {
      candidate.linkedAttackId = a.id;
      return { ...a, linkedItemId: candidate.id, weight: a.weight ?? candidate.weight };
    }

    // Otherwise auto-create a matching weapon row in inventory!
    const weight = a.weight ?? findWeaponWeight(a.name);
    const catalogPreset = WEAPONS_CATALOG.find((w) => w.name.toLowerCase() === lowName);
    const newItemId = makeId('inv');
    nextInventory.push({
      id: newItemId,
      name: a.name,
      qty: catalogPreset?.defaultQty ?? 1,
      weight,
      category: 'weapon',
      notes: a.notes || `${a.damage} ${a.damageType}`,
      equipped: true,
      linkedAttackId: a.id,
    });
    return { ...a, linkedItemId: newItemId, weight };
  });

  return { attacks: nextAttacks, inventory: nextInventory };
}

export function addAttackSynced(
  character: Character,
  attackInput: Omit<AttackItem, 'id'>,
  options: { qty?: number; weight?: number; linkToInventory?: boolean } = {},
): Character {
  const atkId = makeId('atk');
  const shouldLink =
    options.linkToInventory !== undefined ? options.linkToInventory : !isLikelyNonPhysicalAttack(attackInput.name);
  const weight = options.weight ?? attackInput.weight ?? (shouldLink ? findWeaponWeight(attackInput.name) : 0);
  const qty = Math.max(1, options.qty ?? 1);

  if (!shouldLink) {
    const newAtk: AttackItem = { ...attackInput, id: atkId, weight: 0 };
    return {
      ...character,
      attacks: [...character.attacks, newAtk].slice(0, 20),
    };
  }

  const itemId = makeId('inv');
  const newAtk: AttackItem = {
    ...attackInput,
    id: atkId,
    weight,
    linkedItemId: itemId,
  };
  const newItem: InventoryItem = {
    id: itemId,
    name: attackInput.name,
    qty,
    weight,
    category: 'weapon',
    notes: attackInput.notes || `${attackInput.damage} ${attackInput.damageType}`,
    equipped: true,
    linkedAttackId: atkId,
  };

  return {
    ...character,
    attacks: [...character.attacks, newAtk].slice(0, 20),
    inventory: [...character.inventory, newItem].slice(0, 80),
  };
}

export function updateAttackSynced(
  character: Character,
  attackId: string,
  updates: Partial<AttackItem>,
  qty?: number,
): Character {
  const current = character.attacks.find((a) => a.id === attackId);
  if (!current) return character;
  const merged: AttackItem = { ...current, ...updates };
  const nextAttacks = character.attacks.map((a) => (a.id === attackId ? merged : a));

  const nextInventory = character.inventory.map((item) => {
    if (item.id === current.linkedItemId || item.linkedAttackId === attackId) {
      return {
        ...item,
        name: merged.name,
        weight: merged.weight ?? item.weight,
        qty: qty !== undefined ? Math.max(0, qty) : item.qty,
        notes: merged.notes || `${merged.damage} ${merged.damageType}`,
        linkedAttackId: attackId,
      };
    }
    return item;
  });

  return { ...character, attacks: nextAttacks, inventory: nextInventory };
}

export function removeAttackSynced(character: Character, attackId: string): Character {
  const target = character.attacks.find((a) => a.id === attackId);
  return {
    ...character,
    attacks: character.attacks.filter((a) => a.id !== attackId),
    inventory: character.inventory.filter(
      (i) => i.id !== target?.linkedItemId && i.linkedAttackId !== attackId,
    ),
  };
}

export function addInventoryItemSynced(
  character: Character,
  itemInput: Omit<InventoryItem, 'id'>,
): Character {
  const itemId = makeId('inv');
  if (itemInput.category !== 'weapon') {
    return {
      ...character,
      inventory: [...character.inventory, { ...itemInput, id: itemId }].slice(0, 80),
    };
  }

  const preset = WEAPONS_CATALOG.find(
    (w) => w.name.toLowerCase() === itemInput.name.trim().toLowerCase(),
  );
  const atkId = makeId('atk');
  const newItem: InventoryItem = { ...itemInput, id: itemId, linkedAttackId: atkId };
  const newAtk: AttackItem = {
    id: atkId,
    name: itemInput.name,
    ability: preset?.ability ?? 'str',
    bonus: 0,
    damage: preset?.damage ?? '1d6',
    damageType: preset?.damageType ?? 'рубящий',
    proficient: true,
    notes: itemInput.notes || preset?.notes || '',
    weight: itemInput.weight,
    linkedItemId: itemId,
  };

  return {
    ...character,
    inventory: [...character.inventory, newItem].slice(0, 80),
    attacks: [...character.attacks, newAtk].slice(0, 20),
  };
}

export function updateInventoryItemSynced(
  character: Character,
  itemId: string,
  updates: Partial<InventoryItem>,
): Character {
  const current = character.inventory.find((i) => i.id === itemId);
  if (!current) return character;
  const merged: InventoryItem = { ...current, ...updates };
  const nextInventory = character.inventory.map((i) => (i.id === itemId ? merged : i));

  const nextAttacks = character.attacks.map((atk) => {
    if (atk.id === current.linkedAttackId || atk.linkedItemId === itemId) {
      return {
        ...atk,
        name: merged.name,
        weight: merged.weight,
        notes: merged.notes,
        linkedItemId: itemId,
      };
    }
    return atk;
  });

  return { ...character, inventory: nextInventory, attacks: nextAttacks };
}

export function removeInventoryItemSynced(character: Character, itemId: string): Character {
  const target = character.inventory.find((i) => i.id === itemId);
  return {
    ...character,
    inventory: character.inventory.filter((i) => i.id !== itemId),
    attacks: character.attacks.filter(
      (a) => a.id !== target?.linkedAttackId && a.linkedItemId !== itemId,
    ),
  };
}
