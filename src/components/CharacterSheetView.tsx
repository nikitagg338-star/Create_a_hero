import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Dices,
  Download,
  Heart,
  Link2,
  Moon,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { WEAPONS_CATALOG, findWeaponWeight, isLikelyNonPhysicalAttack } from '../data/classProgression';
import {
  ABILITIES,
  ARMORS,
  BACKGROUNDS,
  CLASSES,
  CONDITIONS,
  QUICK_SPELL_LIBRARY,
  RACES,
  SKILLS,
} from '../data/dnd5e';
import {
  addAttackSynced,
  addInventoryItemSynced,
  computeAC,
  computeCarryWeight,
  computeClassResources,
  computeInitiative,
  computePassivePerception,
  computeSaveBonus,
  computeSkillBonus,
  computeSpellSlotsMax,
  computeSpellStats,
  describeAC,
  formatMod,
  getAbilityMod,
  getExperienceForLevel,
  getExperienceProgress,
  getLevelFromExperience,
  getProficiencyBonus,
  getTotalAbilityScore,
  makeId,
  removeAttackSynced,
  removeInventoryItemSynced,
  syncClassProgressionFeatures,
  updateAttackSynced,
  updateInventoryItemSynced,
} from '../lib/dndCalc';
import { AbilityKey, AttackItem, Character, FeatureItem, InventoryItem, SpellItem } from '../types/dnd';
import { PortraitFrame } from './PortraitFrame';
import { PrintPreviewModal } from './PrintPreviewModal';

interface CharacterSheetViewProps {
  character: Character;
  onChange: (next: Character) => void;
  onBack: () => void;
  onOpenConstructor: () => void;
  onExportJson: () => void;
  onRoll: (formula: string, label: string, mode?: 'normal' | 'advantage' | 'disadvantage') => void;
}

type SheetTab = 'overview' | 'spells' | 'gear' | 'story';

export function CharacterSheetView({
  character,
  onChange,
  onBack,
  onOpenConstructor,
  onExportJson,
  onRoll,
}: CharacterSheetViewProps) {
  const [tab, setTab] = useState<SheetTab>('overview');
  const [printOpen, setPrintOpen] = useState(false);
  const [hpDelta, setHpDelta] = useState('5');
  const [showAttackForm, setShowAttackForm] = useState(false);
  const [newAttack, setNewAttack] = useState<Omit<AttackItem, 'id'>>({
    name: '',
    ability: 'str',
    bonus: 0,
    damage: '1d6',
    damageType: 'рубящий',
    proficient: true,
    notes: '',
  });
  const [newAttackWeight, setNewAttackWeight] = useState<number>(2);
  const [newAttackQty, setNewAttackQty] = useState<number>(1);
  const [linkAttackToInventory, setLinkAttackToInventory] = useState<boolean>(true);
  const [editingAttackId, setEditingAttackId] = useState<string | null>(null);
  const [editAttackDraft, setEditAttackDraft] = useState<Omit<AttackItem, 'id'>>({
    name: '',
    ability: 'str',
    bonus: 0,
    damage: '1d6',
    damageType: 'рубящий',
    proficient: true,
    notes: '',
  });
  const [editAttackWeight, setEditAttackWeight] = useState<number>(2);
  const [editAttackQty, setEditAttackQty] = useState<number>(1);

  const [showSpellForm, setShowSpellForm] = useState(false);
  const [newSpell, setNewSpell] = useState<Omit<SpellItem, 'id'>>({
    name: '',
    level: 1,
    school: 'Воплощение',
    castingTime: '1 действие',
    range: '60 фт.',
    components: 'В, С',
    duration: 'Мгновенная',
    prepared: true,
    concentration: false,
    ritual: false,
    description: '',
  });
  const [showItemForm, setShowItemForm] = useState(false);
  const [newItem, setNewItem] = useState<Omit<InventoryItem, 'id'>>({
    name: '',
    qty: 1,
    weight: 1,
    category: 'gear',
    notes: '',
    equipped: false,
  });
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemDraft, setEditItemDraft] = useState<Omit<InventoryItem, 'id'>>({
    name: '',
    qty: 1,
    weight: 1,
    category: 'gear',
    notes: '',
    equipped: false,
  });
  const [showFeatureForm, setShowFeatureForm] = useState(false);
  const [newFeature, setNewFeature] = useState<Omit<FeatureItem, 'id'>>({
    name: '',
    source: '',
    description: '',
  });
  const [restNotice, setRestNotice] = useState<string | null>(null);
  const [xpDelta, setXpDelta] = useState('100');
  const [acEditorOpen, setAcEditorOpen] = useState(false);
  const [editingAbilities, setEditingAbilities] = useState(false);
  const [poolStepMap, setPoolStepMap] = useState<Record<string, string>>({});

  const race = useMemo(() => RACES.find((r) => r.id === character.raceId) ?? RACES[0], [character.raceId]);
  const cls = useMemo(() => CLASSES.find((c) => c.id === character.classId) ?? CLASSES[0], [character.classId]);
  const bg = useMemo(() => BACKGROUNDS.find((b) => b.id === character.backgroundId), [character.backgroundId]);

  const ac = computeAC(character);
  const init = computeInitiative(character);
  const pb = getProficiencyBonus(character.level);
  const passive = computePassivePerception(character);
  const spellStats = computeSpellStats(character);
  const spellSlotsMax = computeSpellSlotsMax(character.classId, character.level);
  const classResources = computeClassResources(character);
  const carryWeight = computeCarryWeight(character.inventory);
  const maxCarry = getTotalAbilityScore(character, 'str') * 15;
  const hitDiceRemaining = Math.max(0, character.level - character.hitDiceSpent);
  const hpPct = Math.max(0, Math.min(100, Math.round((character.hpCurrent / Math.max(1, character.hpMax)) * 100)));
  const xpProgress = getExperienceProgress(character.experience, character.level);

  const notifyRest = (msg: string) => {
    setRestNotice(msg);
    setTimeout(() => setRestNotice((prev) => (prev === msg ? null : prev)), 3200);
  };

  const setExperienceValue = (rawXp: number) => {
    const nextXp = Math.max(0, Math.min(1000000, Math.floor(Number.isFinite(rawXp) ? rawXp : 0)));
    const nextLevel = getLevelFromExperience(nextXp);
    const prevLevel = character.level;
    const syncedFeatures = syncClassProgressionFeatures(
      character.features,
      character.classId,
      character.subclassName,
      nextLevel,
    );
    onChange({
      ...character,
      experience: nextXp,
      level: nextLevel,
      hitDiceSpent: Math.min(character.hitDiceSpent, nextLevel),
      features: syncedFeatures,
    });
    if (nextLevel > prevLevel) {
      notifyRest(
        `Повышение уровня! ${prevLevel} → ${nextLevel} ур. (опыт: ${nextXp.toLocaleString('ru-RU')} XP), умения обновлены.`,
      );
    } else if (nextLevel < prevLevel) {
      notifyRest(`Уровень изменён по опыту: ${prevLevel} → ${nextLevel} ур., умения обновлены.`);
    }
  };

  const adjustExperience = (sign: 1 | -1) => {
    const amount = Math.max(0, parseInt(xpDelta || '0', 10));
    if (!amount) return;
    setExperienceValue(character.experience + sign * amount);
  };

  const setLevelValue = (rawLevel: number) => {
    const nextLevel = Math.max(1, Math.min(20, Math.round(Number.isFinite(rawLevel) ? rawLevel : 1)));
    const currentFromXp = getLevelFromExperience(character.experience);
    const nextXp = currentFromXp === nextLevel ? character.experience : getExperienceForLevel(nextLevel);
    const syncedFeatures = syncClassProgressionFeatures(
      character.features,
      character.classId,
      character.subclassName,
      nextLevel,
    );
    onChange({
      ...character,
      level: nextLevel,
      experience: nextXp,
      hitDiceSpent: Math.min(character.hitDiceSpent, nextLevel),
      features: syncedFeatures,
    });
    if (nextLevel !== character.level) {
      notifyRest(
        `Уровень изменён: ${character.level} → ${nextLevel} ур. (опыт: ${nextXp.toLocaleString('ru-RU')} XP), умения обновлены.`,
      );
    }
  };

  const setSubclassValue = (nextSubclass: string) => {
    const syncedFeatures = syncClassProgressionFeatures(
      character.features,
      character.classId,
      nextSubclass,
      character.level,
    );
    onChange({
      ...character,
      subclassName: nextSubclass,
      features: syncedFeatures,
    });
  };

  const setTotalAbilityScore = (key: AbilityKey, nextTotalRaw: number) => {
    const safeTotal = Math.max(1, Math.min(30, Math.round(Number.isFinite(nextTotalRaw) ? nextTotalRaw : 10)));
    const racial = character.racialBonuses[key] || 0;
    const nextBase = Math.max(1, Math.min(30, safeTotal - racial));
    onChange({
      ...character,
      baseAbilities: {
        ...character.baseAbilities,
        [key]: nextBase,
      },
    });
  };

  const applyDamage = () => {
    const amount = Math.max(0, parseInt(hpDelta || '0', 10));
    if (!amount) return;
    let remaining = amount;
    let nextTemp = character.hpTemp;
    if (nextTemp > 0) {
      const absorbed = Math.min(nextTemp, remaining);
      nextTemp -= absorbed;
      remaining -= absorbed;
    }
    const nextHp = Math.max(0, character.hpCurrent - remaining);
    onChange({ ...character, hpCurrent: nextHp, hpTemp: nextTemp });
  };

  const applyHeal = () => {
    const amount = Math.max(0, parseInt(hpDelta || '0', 10));
    if (!amount) return;
    const nextHp = Math.min(character.hpMax, character.hpCurrent + amount);
    onChange({
      ...character,
      hpCurrent: nextHp,
      deathSaves: nextHp > 0 ? { successes: 0, failures: 0 } : character.deathSaves,
    });
  };

  const setResourceSpent = (resId: string, nextSpent: number, max: number) => {
    const clamped = Math.max(0, Math.min(max, Math.round(nextSpent)));
    onChange({
      ...character,
      resourceSpent: {
        ...(character.resourceSpent || {}),
        [resId]: clamped,
      },
    });
  };

  const doLongRest = () => {
    const recoveredDice = Math.max(1, Math.floor(character.level / 2));
    const nextSpent: Record<string, number> = { ...(character.resourceSpent || {}) };
    classResources.forEach((res) => {
      if (res.resetOn !== 'Особый') {
        delete nextSpent[res.id];
      }
    });
    onChange({
      ...character,
      hpCurrent: character.hpMax,
      hpTemp: 0,
      hitDiceSpent: Math.max(0, character.hitDiceSpent - recoveredDice),
      spellSlotsUsed: {},
      resourceSpent: nextSpent,
      deathSaves: { successes: 0, failures: 0 },
    });
    notifyRest('Продолжительный отдых завершён: хиты, ячейки и классовые ресурсы восстановлены.');
  };

  const doShortRestHitDie = () => {
    if (hitDiceRemaining <= 0) {
      notifyRest('Свободных костей хитов не осталось.');
      return;
    }
    const conMod = getAbilityMod(getTotalAbilityScore(character, 'con'));
    const formula = `1d${cls.hitDie}${conMod >= 0 ? `+${conMod}` : conMod}`;
    onRoll(formula, `Короткий отдых (кость хитов d${cls.hitDie})`);
    const rolled = 1 + Math.floor(Math.random() * cls.hitDie);
    const heal = Math.max(1, rolled + conMod);
    const resetPact = cls.casterType === 'pact' ? {} : character.spellSlotsUsed;
    const nextSpent: Record<string, number> = { ...(character.resourceSpent || {}) };
    classResources.forEach((res) => {
      if (res.resetOn === 'КО' || res.resetOn === 'КО / ДО') {
        delete nextSpent[res.id];
      }
    });
    onChange({
      ...character,
      hpCurrent: Math.min(character.hpMax, character.hpCurrent + heal),
      hitDiceSpent: character.hitDiceSpent + 1,
      spellSlotsUsed: resetPact,
      resourceSpent: nextSpent,
    });
    notifyRest(
      `Потрачена 1 кость хитов d${cls.hitDie} (бросок ${rolled} ${formatMod(conMod)} = +${heal} хитов). Ресурсы КО восстановлены.`,
    );
  };

  const toggleSaveProf = (key: AbilityKey) => {
    const has = character.savingThrowProficiencies.includes(key);
    onChange({
      ...character,
      savingThrowProficiencies: has
        ? character.savingThrowProficiencies.filter((k) => k !== key)
        : [...character.savingThrowProficiencies, key],
    });
  };

  const toggleSkillProf = (skillId: string) => {
    const has = character.skillProficiencies.includes(skillId);
    const isExp = character.skillExpertise.includes(skillId);
    if (!has) {
      onChange({ ...character, skillProficiencies: [...character.skillProficiencies, skillId] });
    } else if (!isExp) {
      onChange({ ...character, skillExpertise: [...character.skillExpertise, skillId] });
    } else {
      onChange({
        ...character,
        skillProficiencies: character.skillProficiencies.filter((s) => s !== skillId),
        skillExpertise: character.skillExpertise.filter((s) => s !== skillId),
      });
    }
  };

  const toggleCondition = (cond: string) => {
    const has = character.conditions.includes(cond);
    onChange({
      ...character,
      conditions: has
        ? character.conditions.filter((c) => c !== cond)
        : [...character.conditions, cond].slice(0, 15),
    });
  };

  const toggleSpellSlot = (level: number, slotIndex: number) => {
    const key = String(level);
    const used = character.spellSlotsUsed[key] ?? 0;
    const max = spellSlotsMax[level] ?? 0;
    const nextUsed = slotIndex < used ? slotIndex : Math.min(max, slotIndex + 1);
    onChange({
      ...character,
      spellSlotsUsed: { ...character.spellSlotsUsed, [key]: nextUsed },
    });
  };

  const handleSelectAttackPreset = (weaponName: string) => {
    const preset = WEAPONS_CATALOG.find((w) => w.name === weaponName);
    if (!preset) return;
    setNewAttack({
      name: preset.name,
      ability: preset.ability,
      bonus: 0,
      damage: preset.damage,
      damageType: preset.damageType,
      proficient: true,
      notes: preset.notes,
    });
    setNewAttackWeight(preset.weight);
    setNewAttackQty(preset.defaultQty ?? 1);
    setLinkAttackToInventory(true);
  };

  const handleAddAttack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAttack.name.trim()) return;
    const nextChar = addAttackSynced(
      character,
      { ...newAttack, name: newAttack.name.trim() },
      {
        qty: newAttackQty,
        weight: newAttackWeight,
        linkToInventory: linkAttackToInventory,
      },
    );
    onChange(nextChar);
    setNewAttack({ name: '', ability: 'str', bonus: 0, damage: '1d6', damageType: 'рубящий', proficient: true, notes: '' });
    setNewAttackWeight(2);
    setNewAttackQty(1);
    setLinkAttackToInventory(true);
    setShowAttackForm(false);
  };

  const startEditAttack = (atk: AttackItem) => {
    const linked = character.inventory.find((i) => i.id === atk.linkedItemId || i.linkedAttackId === atk.id);
    setEditingAttackId(atk.id);
    setEditAttackDraft({
      name: atk.name,
      ability: atk.ability,
      bonus: atk.bonus,
      damage: atk.damage,
      damageType: atk.damageType,
      proficient: atk.proficient,
      notes: atk.notes,
    });
    setEditAttackWeight(linked?.weight ?? atk.weight ?? findWeaponWeight(atk.name));
    setEditAttackQty(linked?.qty ?? 1);
  };

  const saveEditAttack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAttackId || !editAttackDraft.name.trim()) return;
    const nextChar = updateAttackSynced(
      character,
      editingAttackId,
      { ...editAttackDraft, name: editAttackDraft.name.trim(), weight: editAttackWeight },
      editAttackQty,
    );
    onChange(nextChar);
    setEditingAttackId(null);
  };

  const handleAddSpell = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpell.name.trim()) return;
    onChange({
      ...character,
      spells: [...character.spells, { ...newSpell, id: makeId('sp'), name: newSpell.name.trim() }].slice(0, 80),
    });
    setNewSpell({
      name: '',
      level: 1,
      school: 'Воплощение',
      castingTime: '1 действие',
      range: '60 фт.',
      components: 'В, С',
      duration: 'Мгновенная',
      prepared: true,
      concentration: false,
      ritual: false,
      description: '',
    });
    setShowSpellForm(false);
  };

  const handleSelectItemWeaponPreset = (weaponName: string) => {
    const preset = WEAPONS_CATALOG.find((w) => w.name === weaponName);
    if (!preset) return;
    setNewItem({
      name: preset.name,
      qty: preset.defaultQty ?? 1,
      weight: preset.weight,
      category: 'weapon',
      notes: preset.notes,
      equipped: true,
    });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.name.trim()) return;
    const nextChar = addInventoryItemSynced(character, { ...newItem, name: newItem.name.trim() });
    onChange(nextChar);
    setNewItem({ name: '', qty: 1, weight: 1, category: 'gear', notes: '', equipped: false });
    setShowItemForm(false);
  };

  const startEditItem = (item: InventoryItem) => {
    setEditingItemId(item.id);
    setEditItemDraft({
      name: item.name,
      qty: item.qty,
      weight: item.weight,
      category: item.category,
      notes: item.notes,
      equipped: item.equipped,
    });
  };

  const saveEditItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItemId || !editItemDraft.name.trim()) return;
    const nextChar = updateInventoryItemSynced(character, editingItemId, {
      ...editItemDraft,
      name: editItemDraft.name.trim(),
    });
    onChange(nextChar);
    setEditingItemId(null);
  };

  const handleAddFeature = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFeature.name.trim()) return;
    onChange({
      ...character,
      features: [...character.features, { ...newFeature, id: makeId('ft'), name: newFeature.name.trim() }].slice(0, 60),
    });
    setNewFeature({ name: '', source: '', description: '' });
    setShowFeatureForm(false);
  };

  const groupedSpells = useMemo(() => {
    const map: Record<number, SpellItem[]> = {};
    character.spells.forEach((sp) => {
      if (!map[sp.level]) map[sp.level] = [];
      map[sp.level].push(sp);
    });
    return Object.keys(map)
      .map(Number)
      .sort((a, b) => a - b)
      .map((lvl) => ({ level: lvl, items: map[lvl] }));
  }, [character.spells]);

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-10 py-6 lg:py-8 space-y-6">
      {/* Archival Dossier Header */}
      <header className="pb-6 border-b border-rule space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="flex items-start gap-5 min-w-0">
            <div className="w-24 h-32 sm:w-28 sm:h-36 p-1 border border-rule-strong bg-surface shrink-0">
              <PortraitFrame
                portraitKey={character.portraitKey}
                customSrc={character.customPortrait}
                name={character.name}
                className="w-full h-full"
              />
            </div>
            <div className="min-w-0 space-y-2 pt-0.5">
              <div className="flex items-center gap-3 text-xs text-ink-muted no-print">
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 hover:text-ink transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Архив героев
                </button>
                <span aria-hidden="true" className="text-rule-strong">·</span>
                <span className="text-ink-subtle truncate">
                  Лист персонажа D&amp;D 5e
                </span>
              </div>
              <h1 className="font-serif text-4xl sm:text-5xl font-bold text-ink leading-[1.02] tracking-tight truncate">
                {character.name}
              </h1>
              <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                <span>{race.name}{character.subraceName ? ` (${character.subraceName})` : ''}</span>
                <span aria-hidden="true" className="mx-2 text-rule-strong">·</span>
                <span className="text-ink font-medium">{cls.name}{character.subclassName ? ` (${character.subclassName})` : ''}</span>
                <span aria-hidden="true" className="mx-2 text-rule-strong">·</span>
                <span className="font-mono tabular-nums text-brass font-semibold">{character.level} ур.</span>
                {bg && (
                  <>
                    <span aria-hidden="true" className="mx-2 text-rule-strong">·</span>
                    <span>{bg.name}</span>
                  </>
                )}
                {character.alignment && (
                  <>
                    <span aria-hidden="true" className="mx-2 text-rule-strong">·</span>
                    <span>{character.alignment}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print shrink-0 lg:pt-1">
            <button
              type="button"
              onClick={() => onChange({ ...character, inspiration: !character.inspiration })}
              className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                character.inspiration
                  ? 'border-brass bg-brass-soft text-brass'
                  : 'border-rule bg-surface text-ink-muted hover:text-ink hover:border-rule-strong'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Вдохновение{character.inspiration ? ': есть' : ''}
            </button>
            <button
              type="button"
              onClick={doShortRestHitDie}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-rule bg-surface text-xs font-medium text-ink hover:border-rule-strong transition-colors whitespace-nowrap shrink-0"
            >
              <Sun className="w-3.5 h-3.5 text-brass" />
              Короткий отдых
            </button>
            <button
              type="button"
              onClick={doLongRest}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-rule bg-surface text-xs font-medium text-ink hover:border-rule-strong transition-colors whitespace-nowrap shrink-0"
            >
              <Moon className="w-3.5 h-3.5 text-ink-muted" />
              Долгий отдых
            </button>
            <button
              type="button"
              onClick={onOpenConstructor}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-rule bg-surface text-xs font-medium text-ink hover:border-crimson hover:text-crimson-text transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Конструктор
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="p-2 border border-rule bg-surface text-ink-muted hover:text-ink hover:border-rule-strong transition-colors shrink-0"
              title="Экспорт JSON"
              aria-label="Экспорт JSON"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-crimson bg-crimson text-white text-xs font-medium hover:bg-crimson-hover transition-colors whitespace-nowrap shrink-0"
              title="Предпросмотр и печать / PDF"
              aria-label="Печать листа"
            >
              <Printer className="w-4 h-4" />
              Печать / PDF
            </button>
          </div>
        </div>

        {/* Integrated Level & Experience Ledger */}
        <div className="pt-4 border-t border-rule/70 no-print space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-ink-muted">Уровень</span>
              <div className="inline-flex items-center border border-rule bg-surface">
                <button
                  type="button"
                  onClick={() => setLevelValue(character.level - 1)}
                  disabled={character.level <= 1}
                  className="px-2.5 py-1 text-xs font-mono text-ink-muted hover:text-ink hover:bg-surface-muted disabled:opacity-35 transition-colors"
                  aria-label="Уменьшить уровень"
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={character.level}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val)) setLevelValue(val);
                  }}
                  aria-label="Уровень персонажа"
                  className="w-10 py-1 bg-transparent font-mono text-sm font-bold text-ink text-center tabular-nums focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setLevelValue(character.level + 1)}
                  disabled={character.level >= 20}
                  className="px-2.5 py-1 text-xs font-mono text-ink-muted hover:text-ink hover:bg-surface-muted disabled:opacity-35 transition-colors"
                  aria-label="Повысить уровень"
                >
                  +
                </button>
              </div>
              <span className="text-xs text-ink-subtle font-mono tabular-nums">/ 20</span>
            </div>

            <div className="hidden md:flex items-center gap-3 flex-1 max-w-md">
              <div className="h-1.5 flex-1 bg-surface-muted overflow-hidden">
                <div
                  className="h-full bg-brass transition-all duration-300"
                  style={{ width: `${xpProgress.pct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono text-ink-muted tabular-nums whitespace-nowrap">
                {xpProgress.nextLevelXp !== null
                  ? `До ${character.level + 1} ур.: ${xpProgress.remaining.toLocaleString('ru-RU')} XP (${xpProgress.pct}%)`
                  : 'Макс. уровень'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-ink-muted">
                <span>Опыт:</span>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  step={50}
                  value={character.experience}
                  onChange={(e) => {
                    const val = parseInt(e.target.value || '0', 10);
                    setExperienceValue(Number.isNaN(val) ? 0 : val);
                  }}
                  aria-label="Текущий опыт персонажа"
                  className="w-24 px-2 py-1 border border-rule bg-surface font-mono text-xs font-semibold text-ink text-right tabular-nums focus:outline-none focus:border-brass"
                />
                <span className="font-mono text-xs text-ink-subtle tabular-nums">
                  {xpProgress.nextLevelXp !== null
                    ? `/ ${xpProgress.nextLevelXp.toLocaleString('ru-RU')}`
                    : '/ макс.'}
                </span>
              </label>

              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={500000}
                  value={xpDelta}
                  onChange={(e) => setXpDelta(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') adjustExperience(1);
                  }}
                  aria-label="Количество начисляемого опыта"
                  className="w-16 px-2 py-1 border border-rule bg-surface font-mono text-xs text-ink text-center tabular-nums focus:outline-none focus:border-brass"
                />
                <button
                  type="button"
                  onClick={() => adjustExperience(1)}
                  className="px-2.5 py-1 bg-brass-soft border border-brass/50 text-brass text-xs font-medium hover:bg-brass/20 transition-colors whitespace-nowrap"
                >
                  + Опыт
                </button>
                <button
                  type="button"
                  onClick={() => adjustExperience(-1)}
                  className="px-2 py-1 border border-rule bg-surface text-ink-muted text-xs font-medium hover:text-ink hover:border-rule-strong transition-colors"
                  title="Вычесть опыт"
                  aria-label="Вычесть опыт"
                >
                  −
                </button>
              </div>
            </div>
          </div>

          <div className="flex md:hidden items-center gap-3">
            <div className="h-1.5 flex-1 bg-surface-muted overflow-hidden">
              <div
                className="h-full bg-brass transition-all duration-300"
                style={{ width: `${xpProgress.pct}%` }}
              />
            </div>
            <span className="text-[11px] font-mono text-ink-muted tabular-nums whitespace-nowrap">
              {xpProgress.nextLevelXp !== null
                ? `До ${character.level + 1} ур.: ${xpProgress.remaining.toLocaleString('ru-RU')} XP`
                : 'Макс. ур.'}
            </span>
          </div>
        </div>
      </header>

      {restNotice && (
        <div className="px-4 py-2.5 border border-forest/40 bg-forest-soft text-sm text-forest-text no-print">
          {restNotice}
        </div>
      )}

      {/* Combat Vitals Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-12 border border-rule bg-surface divide-y lg:divide-y-0 lg:divide-x divide-rule">
        {/* HP Box */}
        <div className="lg:col-span-5 p-5 sm:p-6 space-y-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-crimson-text shrink-0" />
              <h2 className="font-serif text-xl font-bold text-ink">Здоровье</h2>
            </div>
            <span className="text-xs text-ink-muted tabular-nums">
              {character.hpCurrent === 0
                ? 'Без сознания'
                : hpPct <= 50
                ? `Ранен · ${hpPct}%`
                : `В строю · ${hpPct}%`}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-4xl font-bold text-ink tabular-nums">{character.hpCurrent}</span>
              <span className="font-mono text-lg text-ink-subtle tabular-nums">/ {character.hpMax}</span>
              {character.hpTemp > 0 && (
                <span className="font-mono text-sm font-medium text-forest-text tabular-nums">
                  +{character.hpTemp} врем.
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 no-print">
              <input
                type="number"
                min={0}
                max={999}
                value={hpDelta}
                onChange={(e) => setHpDelta(e.target.value)}
                aria-label="Количество урона или лечения"
                className="w-16 px-2 py-1.5 border border-rule bg-paper font-mono text-sm text-center tabular-nums"
              />
              <button
                type="button"
                onClick={applyDamage}
                className="px-3 py-1.5 bg-crimson text-white text-xs font-medium hover:bg-crimson-hover transition-colors whitespace-nowrap"
              >
                − Урон
              </button>
              <button
                type="button"
                onClick={applyHeal}
                className="px-3 py-1.5 bg-forest text-white text-xs font-medium hover:bg-forest/90 transition-colors whitespace-nowrap"
              >
                + Леч.
              </button>
            </div>
          </div>

          <div className="h-2 w-full bg-paper border border-rule/70 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                hpPct === 0 ? 'bg-ink-subtle' : hpPct <= 35 ? 'bg-crimson' : hpPct <= 65 ? 'bg-brass' : 'bg-forest'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-ink-muted pt-1 border-t border-rule/60">
            <label className="inline-flex items-center gap-2">
              <span>Временные хиты:</span>
              <input
                type="number"
                min={0}
                max={999}
                value={character.hpTemp}
                onChange={(e) =>
                  onChange({ ...character, hpTemp: Math.max(0, Math.min(999, parseInt(e.target.value || '0', 10))) })
                }
                className="w-14 px-1.5 py-0.5 border border-rule bg-paper font-mono text-xs text-ink text-center tabular-nums"
              />
            </label>
            <span className="font-mono tabular-nums">
              Кости хитов: <strong className="text-ink">{hitDiceRemaining}</strong>/{character.level} d{cls.hitDie}
            </span>
          </div>
        </div>

        {/* Core Numeric Vitals */}
        <div className="lg:col-span-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 divide-x divide-y divide-rule text-center">
          <button
            type="button"
            onClick={() => setAcEditorOpen((v) => !v)}
            className={`p-4 flex flex-col justify-center items-center transition-colors group ${
              acEditorOpen ? 'bg-crimson-soft/60 ring-1 ring-inset ring-crimson/60' : 'hover:bg-paper/80'
            }`}
            title="Нажмите, чтобы изменить доспех, щит, бонус или КД"
          >
            <span className="text-[11px] text-ink-subtle group-hover:text-crimson-text inline-flex items-center gap-1 transition-colors">
              <Shield className="w-3 h-3" /> Класс доспеха
            </span>
            <span className="font-mono text-3xl font-bold text-ink mt-1 tabular-nums">{ac}</span>
            <span className="text-[10px] text-ink-muted mt-0.5 truncate max-w-full px-1">
              {character.acOverride > 0
                ? 'вручную'
                : `${ARMORS.find((a) => a.id === character.equippedArmorId)?.name ?? 'Без доспеха'}${character.shieldEquipped ? ' + щит' : ''}${character.acBonus ? ` ${formatMod(character.acBonus)}` : ''}`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onRoll(`1d20${init >= 0 ? `+${init}` : init}`, 'Бросок инициативы')}
            className="p-4 flex flex-col justify-center items-center hover:bg-paper/80 transition-colors group"
            title="Бросить инициативу"
          >
            <span className="text-[11px] text-ink-subtle group-hover:text-crimson-text inline-flex items-center gap-1 transition-colors">
              <Dices className="w-3 h-3 opacity-60 group-hover:opacity-100" /> Инициатива
            </span>
            <span className="font-mono text-3xl font-bold text-ink mt-1 tabular-nums group-hover:text-crimson-text">
              {formatMod(init)}
            </span>
            <span className="text-[10px] text-ink-subtle mt-0.5">d20 бросок</span>
          </button>
          <button
            type="button"
            onClick={() => setAcEditorOpen((v) => !v)}
            className="p-4 flex flex-col justify-center items-center hover:bg-paper/80 transition-colors group"
            title="Изменить скорость и боевые параметры"
          >
            <span className="text-[11px] text-ink-subtle group-hover:text-crimson-text transition-colors">
              Скорость
            </span>
            <span className="font-mono text-2xl font-bold text-ink mt-1 tabular-nums">{character.speed} фт.</span>
          </button>
          <div className="p-4 flex flex-col justify-center items-center">
            <span className="text-[11px] text-ink-subtle">Бонус мастерства</span>
            <span className="font-mono text-2xl font-bold text-brass mt-1 tabular-nums">+{pb}</span>
          </div>
        </div>

        {/* Death Saves */}
        <div className="lg:col-span-3 p-5 sm:p-6 flex flex-col justify-between gap-3">
          <h2 className="font-serif text-xl font-bold text-ink">Спасброски от смерти</h2>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Успехи</span>
              <div className="flex items-center gap-2">
                {[0, 1, 2].map((idx) => {
                  const filled = idx < character.deathSaves.successes;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...character,
                          deathSaves: {
                            ...character.deathSaves,
                            successes: filled ? idx : idx + 1,
                          },
                        })
                      }
                      aria-label={`Успех спасброска от смерти ${idx + 1}`}
                      className={`w-5 h-5 border transition-colors ${
                        filled ? 'bg-forest border-forest' : 'border-rule-strong bg-paper hover:border-forest'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Провалы</span>
              <div className="flex items-center gap-2">
                {[0, 1, 2].map((idx) => {
                  const filled = idx < character.deathSaves.failures;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...character,
                          deathSaves: {
                            ...character.deathSaves,
                            failures: filled ? idx : idx + 1,
                          },
                        })
                      }
                      aria-label={`Провал спасброска от смерти ${idx + 1}`}
                      className={`w-5 h-5 border transition-colors ${
                        filled ? 'bg-crimson border-crimson' : 'border-rule-strong bg-paper hover:border-crimson'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-ink-subtle">Пасс. внимательность: <span className="font-mono font-semibold text-ink tabular-nums">{passive}</span></p>
        </div>
      </section>

      {/* Expandable Inline AC & Combat Parameters Editor */}
      {acEditorOpen && (
        <section className="border border-rule-strong bg-surface p-5 space-y-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-rule">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-ink">Настройка КД и защиты</p>
              <p className="text-xs font-mono text-ink-muted tabular-nums">
                Расчёт: {describeAC(character)} = <span className="text-ink font-bold">{ac}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAcEditorOpen(false)}
              className="px-3 py-1 border border-rule bg-paper text-xs text-ink-muted hover:text-ink transition-colors"
            >
              Готово
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-[11px] text-ink-muted">Доспех</span>
              <select
                value={character.equippedArmorId}
                onChange={(e) => onChange({ ...character, equippedArmorId: e.target.value })}
                className="w-full px-3 py-2 border border-rule bg-paper text-xs text-ink focus:outline-none focus:border-crimson"
              >
                {ARMORS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} (база {a.baseAc}
                    {a.maxDex === null ? ' + ЛОВ' : a.maxDex > 0 ? ` + ЛОВ макс.${a.maxDex}` : ''})
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="block text-[11px] text-ink-muted">Щит (+2 КД)</span>
              <button
                type="button"
                onClick={() => onChange({ ...character, shieldEquipped: !character.shieldEquipped })}
                className={`w-full px-3 py-2 border text-xs font-medium transition-colors whitespace-nowrap ${
                  character.shieldEquipped
                    ? 'border-crimson bg-crimson-soft text-crimson-text'
                    : 'border-rule bg-paper text-ink-muted hover:text-ink'
                }`}
              >
                Щит: {character.shieldEquipped ? 'Надет (+2)' : 'Снят'}
              </button>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] text-ink-muted">Бонус к КД (маг./эффекты)</span>
              <div className="flex items-center border border-rule bg-paper">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...character,
                      acBonus: Math.max(-10, (character.acBonus || 0) - 1),
                    })
                  }
                  className="px-2.5 py-2 text-xs font-mono text-ink-muted hover:text-ink"
                  aria-label="Уменьшить бонус к КД"
                >
                  −
                </button>
                <input
                  type="number"
                  min={-10}
                  max={20}
                  value={character.acBonus || 0}
                  onChange={(e) => {
                    const val = parseInt(e.target.value || '0', 10);
                    onChange({
                      ...character,
                      acBonus: Math.max(-10, Math.min(20, Number.isNaN(val) ? 0 : val)),
                    });
                  }}
                  aria-label="Дополнительный бонус к КД"
                  className="w-full py-2 bg-transparent font-mono text-xs font-semibold text-ink text-center tabular-nums focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...character,
                      acBonus: Math.min(20, (character.acBonus || 0) + 1),
                    })
                  }
                  className="px-2.5 py-2 text-xs font-mono text-ink-muted hover:text-ink"
                  aria-label="Увеличить бонус к КД"
                >
                  +
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] text-ink-muted">Ручной КД (0 = авто)</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={character.acOverride}
                  onChange={(e) => {
                    const val = parseInt(e.target.value || '0', 10);
                    onChange({
                      ...character,
                      acOverride: Math.max(0, Math.min(40, Number.isNaN(val) ? 0 : val)),
                    });
                  }}
                  aria-label="Ручной класс доспеха"
                  className="w-full px-2.5 py-2 border border-rule bg-paper font-mono text-xs font-semibold text-ink text-center tabular-nums focus:outline-none focus:border-crimson"
                />
                {character.acOverride > 0 && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...character, acOverride: 0 })}
                    className="px-2 py-2 border border-rule bg-paper text-[11px] text-ink-muted hover:text-ink whitespace-nowrap"
                    title="Вернуться к автоматическому расчёту КД"
                  >
                    Авто
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 pt-2 border-t border-rule/70 items-end">
            {(
              [
                'dex',
                ...(character.equippedArmorId === 'none' && character.classId === 'barbarian' ? (['con'] as const) : []),
                ...(character.equippedArmorId === 'none' && character.classId === 'monk' ? (['wis'] as const) : []),
              ] as AbilityKey[]
            ).map((key) => {
              const ab = ABILITIES.find((a) => a.key === key)!;
              const score = getTotalAbilityScore(character, key);
              const mod = getAbilityMod(score);
              return (
                <div key={key} className="space-y-1">
                  <span className="block text-[11px] text-ink-muted">
                    {ab.label} ({formatMod(mod)})
                  </span>
                  <div className="flex items-center border border-rule bg-paper">
                    <button
                      type="button"
                      onClick={() => setTotalAbilityScore(key, score - 1)}
                      className="px-2.5 py-1.5 text-xs font-mono text-ink-muted hover:text-ink"
                      aria-label={`Уменьшить ${ab.label}`}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={score}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!Number.isNaN(val)) setTotalAbilityScore(key, val);
                      }}
                      aria-label={`Значение ${ab.label}`}
                      className="w-full py-1.5 bg-transparent font-mono text-xs font-semibold text-ink text-center tabular-nums focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setTotalAbilityScore(key, score + 1)}
                      className="px-2.5 py-1.5 text-xs font-mono text-ink-muted hover:text-ink"
                      aria-label={`Увеличить ${ab.label}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}

            <label className="space-y-1 block">
              <span className="block text-[11px] text-ink-muted">Скорость (фт.)</span>
              <input
                type="number"
                min={0}
                max={200}
                step={5}
                value={character.speed}
                onChange={(e) =>
                  onChange({
                    ...character,
                    speed: Math.max(0, Math.min(200, parseInt(e.target.value || '0', 10) || 0)),
                  })
                }
                className="w-full px-2.5 py-1.5 border border-rule bg-paper font-mono text-xs text-ink text-center tabular-nums"
              />
            </label>

            <label className="space-y-1 block">
              <span className="block text-[11px] text-ink-muted">Бонус инициативы</span>
              <input
                type="number"
                min={-10}
                max={20}
                value={character.initiativeBonus}
                onChange={(e) => {
                  const val = parseInt(e.target.value || '0', 10);
                  onChange({
                    ...character,
                    initiativeBonus: Math.max(-10, Math.min(20, Number.isNaN(val) ? 0 : val)),
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-rule bg-paper font-mono text-xs text-ink text-center tabular-nums"
              />
            </label>

            <label className="space-y-1 block">
              <span className="block text-[11px] text-ink-muted">Макс. хиты</span>
              <input
                type="number"
                min={1}
                max={999}
                value={character.hpMax}
                onChange={(e) => {
                  const nextMax = Math.max(1, Math.min(999, parseInt(e.target.value || '1', 10) || 1));
                  onChange({
                    ...character,
                    hpMax: nextMax,
                    hpCurrent: Math.min(character.hpCurrent, nextMax),
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-rule bg-paper font-mono text-xs text-ink text-center tabular-nums"
              />
            </label>
          </div>
        </section>
      )}

      {/* Sheet Navigation Tabs */}
      <nav className="flex items-center gap-6 border-b border-rule overflow-x-auto no-print" aria-label="Разделы листа">
        {(
          [
            { id: 'overview', label: 'Обзор и бой' },
            { id: 'spells', label: `Заклинания (${character.spells.length})` },
            { id: 'gear', label: `Снаряжение (${character.inventory.length})` },
            { id: 'story', label: 'Черты и история' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-3 text-sm font-medium border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              tab === t.id
                ? 'border-crimson text-ink font-semibold'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: OVERVIEW & COMBAT */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Abilities + Saving Throws */}
          <div className="lg:col-span-3 space-y-6">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="font-serif text-xl font-bold text-ink">Характеристики</h2>
                <button
                  type="button"
                  onClick={() => setEditingAbilities((v) => !v)}
                  className="text-xs text-crimson-text hover:underline underline-offset-2 no-print"
                >
                  {editingAbilities ? 'Готово' : 'Изменить'}
                </button>
              </div>
              <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5">
                {ABILITIES.map((ab) => {
                  const score = getTotalAbilityScore(character, ab.key);
                  const mod = getAbilityMod(score);
                  if (editingAbilities) {
                    return (
                      <div key={ab.key} className="p-3 border border-rule-strong bg-surface text-center space-y-1.5">
                        <p className="text-[11px] font-medium text-ink-muted">{ab.label}</p>
                        <p className="font-mono text-lg font-bold text-crimson-text tabular-nums leading-none">
                          {formatMod(mod)}
                        </p>
                        <div className="flex items-center border border-rule bg-paper">
                          <button
                            type="button"
                            onClick={() => setTotalAbilityScore(ab.key, score - 1)}
                            className="px-2 py-1 text-xs font-mono text-ink-muted hover:text-ink"
                            aria-label={`Уменьшить ${ab.label}`}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={score}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              if (!Number.isNaN(val)) setTotalAbilityScore(ab.key, val);
                            }}
                            aria-label={`Значение ${ab.label}`}
                            className="w-full py-1 bg-transparent font-mono text-xs font-semibold text-ink text-center tabular-nums focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setTotalAbilityScore(ab.key, score + 1)}
                            className="px-2 py-1 text-xs font-mono text-ink-muted hover:text-ink"
                            aria-label={`Увеличить ${ab.label}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <button
                      key={ab.key}
                      type="button"
                      onClick={() => onRoll(`1d20${mod >= 0 ? `+${mod}` : mod}`, `Проверка: ${ab.label}`)}
                      className="p-3 border border-rule bg-surface hover:border-crimson transition-colors text-center group flex flex-col items-center"
                      title={`Бросить проверку ${ab.label}`}
                    >
                      <p className="text-[11px] font-medium text-ink-muted group-hover:text-crimson-text transition-colors">
                        {ab.label}
                      </p>
                      <p className="font-mono text-3xl font-bold text-ink mt-1 leading-none tabular-nums">
                        {formatMod(mod)}
                      </p>
                      <span className="mt-2 px-2.5 py-0.5 border border-rule bg-paper font-mono text-xs font-semibold text-ink-muted tabular-nums">
                        {score}
                      </span>
                    </button>
                  );
                })}
              </section>
            </div>

            <section className="border border-rule bg-surface p-5 space-y-3">
              <h2 className="font-serif text-xl font-bold text-ink border-b border-rule pb-2">Спасброски</h2>
              <ul className="divide-y divide-rule">
                {ABILITIES.map((ab) => {
                  const isProf = character.savingThrowProficiencies.includes(ab.key);
                  const bonus = computeSaveBonus(character, ab.key);
                  return (
                    <li key={ab.key} className="py-2 flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleSaveProf(ab.key)}
                          className={`w-4 h-4 border flex items-center justify-center transition-colors ${
                            isProf ? 'bg-crimson border-crimson text-white' : 'border-rule-strong bg-paper'
                          }`}
                          aria-label={`Владение спасброском ${ab.label}`}
                        >
                          {isProf && <Check className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRoll(`1d20${bonus >= 0 ? `+${bonus}` : bonus}`, `Спасбросок: ${ab.label}`)}
                          className={`hover:text-crimson-text transition-colors ${isProf ? 'font-semibold text-ink' : 'text-ink-muted'}`}
                        >
                          {ab.label}
                        </button>
                      </div>
                      <span className="font-mono text-sm font-semibold text-ink tabular-nums">{formatMod(bonus)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* Skills */}
          <section className="lg:col-span-4 border border-rule bg-surface p-5 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2 border-b border-rule pb-2">
              <h2 className="font-serif text-xl font-bold text-ink">Навыки</h2>
              <span className="text-[11px] text-ink-subtle">Нажмите для броска d20</span>
            </div>
            <div className="space-y-3">
              {ABILITIES.map((ab) => {
                const groupSkills = SKILLS.filter((sk) => sk.ability === ab.key);
                if (groupSkills.length === 0) return null;
                const abMod = getAbilityMod(getTotalAbilityScore(character, ab.key));

                return (
                  <div key={ab.key}>
                    <div className="flex items-baseline justify-between px-2 py-1 mb-1 bg-paper border-y border-rule">
                      <span className="text-[11px] font-semibold tracking-wide text-crimson-text">
                        {ab.label} <span className="font-mono text-ink-subtle font-normal">({ab.short})</span>
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
                        {formatMod(abMod)}
                      </span>
                    </div>
                    <ul className="divide-y divide-rule/50">
                      {groupSkills.map((sk) => {
                        const isProf = character.skillProficiencies.includes(sk.id);
                        const isExp = character.skillExpertise.includes(sk.id);
                        const bonus = computeSkillBonus(character, sk.id);

                        return (
                          <li key={sk.id} className="py-1.5 px-1 flex items-center justify-between gap-2 text-sm hover:bg-paper/50 transition-colors">
                            <div className="flex items-center gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={() => toggleSkillProf(sk.id)}
                                title="Переключить: нет / владение / компетентность"
                                aria-label={`Владение навыком ${sk.name}`}
                                className={`w-4 h-4 border flex items-center justify-center shrink-0 transition-colors ${
                                  isExp
                                    ? 'bg-brass border-brass text-[#121110] text-[9px] font-bold'
                                    : isProf
                                    ? 'bg-crimson border-crimson text-white'
                                    : 'border-rule-strong bg-paper'
                                }`}
                              >
                                {isExp ? '2' : isProf ? <Check className="w-3 h-3" /> : null}
                              </button>
                              <button
                                type="button"
                                onClick={() => onRoll(`1d20${bonus >= 0 ? `+${bonus}` : bonus}`, `Навык: ${sk.name}`)}
                                className={`truncate hover:text-crimson-text transition-colors text-left ${
                                  isProf ? 'font-semibold text-ink' : 'text-ink-muted'
                                }`}
                              >
                                {sk.name}
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRoll(`1d20${bonus >= 0 ? `+${bonus}` : bonus}`, `Навык: ${sk.name}`)}
                              className="font-mono text-sm font-semibold text-ink hover:text-crimson-text tabular-nums shrink-0 w-9 text-right"
                            >
                              {formatMod(bonus)}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Attacks & Conditions */}
          <div className="lg:col-span-5 space-y-6">
            <section className="border border-rule bg-surface p-5 space-y-3.5">
              <div className="flex items-baseline justify-between gap-2 border-b border-rule pb-2">
                <h2 className="font-serif text-xl font-bold text-ink">Атаки и оружие</h2>
                <button
                  type="button"
                  onClick={() => setShowAttackForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-crimson-text hover:text-[#F2A5A8] no-print"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Добавить
                </button>
              </div>

              {showAttackForm && (
                <form onSubmit={handleAddAttack} className="p-4 border border-rule bg-paper space-y-3 text-xs">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-ink-muted">Быстрый выбор оружия (PHB)</label>
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleSelectAttackPreset(e.target.value);
                      }}
                      className="w-full px-2.5 py-1.5 border border-rule bg-surface text-ink"
                    >
                      <option value="">Выбрать оружие из каталога (или введите вручную)…</option>
                      {WEAPONS_CATALOG.map((w) => (
                        <option key={w.name} value={w.name}>
                          {w.name} ({w.damage} {w.damageType}, {w.weight} фнт.)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Название (напр. Длинный меч)"
                      value={newAttack.name}
                      onChange={(e) => {
                        const nameVal = e.target.value;
                        setNewAttack({ ...newAttack, name: nameVal });
                        if (isLikelyNonPhysicalAttack(nameVal)) {
                          setLinkAttackToInventory(false);
                          setNewAttackWeight(0);
                        } else {
                          setNewAttackWeight(findWeaponWeight(nameVal));
                        }
                      }}
                      className="px-2.5 py-1.5 border border-rule bg-surface text-ink"
                    />
                    <select
                      value={newAttack.ability}
                      onChange={(e) => setNewAttack({ ...newAttack, ability: e.target.value as AbilityKey })}
                      className="px-2.5 py-1.5 border border-rule bg-surface text-ink"
                    >
                      {ABILITIES.map((a) => (
                        <option key={a.key} value={a.key}>
                          Характеристика: {a.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Урон (напр. 1d8)"
                      value={newAttack.damage}
                      onChange={(e) => setNewAttack({ ...newAttack, damage: e.target.value })}
                      className="px-2.5 py-1.5 border border-rule bg-surface font-mono text-ink"
                    />
                    <input
                      type="text"
                      placeholder="Тип урона"
                      value={newAttack.damageType}
                      onChange={(e) => setNewAttack({ ...newAttack, damageType: e.target.value })}
                      className="px-2.5 py-1.5 border border-rule bg-surface text-ink"
                    />
                    <input
                      type="text"
                      placeholder="Свойства / заметка"
                      value={newAttack.notes}
                      onChange={(e) => setNewAttack({ ...newAttack, notes: e.target.value })}
                      className="px-2.5 py-1.5 border border-rule bg-surface text-ink sm:col-span-2"
                    />
                    {linkAttackToInventory && (
                      <>
                        <label className="block space-y-1">
                          <span className="text-[11px] text-ink-muted">Вес (фнт.)</span>
                          <input
                            type="number"
                            min={0}
                            step={0.1}
                            value={newAttackWeight}
                            onChange={(e) => setNewAttackWeight(Math.max(0, parseFloat(e.target.value || '0')))}
                            className="w-full px-2.5 py-1.5 border border-rule bg-surface font-mono text-ink"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] text-ink-muted">Кол-во в инвентаре</span>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={newAttackQty}
                            onChange={(e) => setNewAttackQty(Math.max(1, parseInt(e.target.value || '1', 10)))}
                            className="w-full px-2.5 py-1.5 border border-rule bg-surface font-mono text-ink"
                          />
                        </label>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 text-ink-muted">
                        <input
                          type="checkbox"
                          checked={newAttack.proficient}
                          onChange={(e) => setNewAttack({ ...newAttack, proficient: e.target.checked })}
                        />
                        Владение (+{pb})
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-ink-muted">
                        <input
                          type="checkbox"
                          checked={linkAttackToInventory}
                          onChange={(e) => setLinkAttackToInventory(e.target.checked)}
                        />
                        Добавить в инвентарь
                      </label>
                    </div>
                    <button type="submit" className="px-3 py-1.5 bg-crimson text-white font-medium">
                      Сохранить
                    </button>
                  </div>
                </form>
              )}

              {character.attacks.length === 0 ? (
                <p className="text-sm text-ink-muted py-3">Атаки пока не добавлены.</p>
              ) : (
                <div className="divide-y divide-rule">
                  {character.attacks.map((atk) => {
                    const abMod = getAbilityMod(getTotalAbilityScore(character, atk.ability));
                    const hitBonus = abMod + (atk.proficient ? pb : 0) + (atk.bonus || 0);
                    const dmgMod = abMod + (atk.bonus || 0);
                    const dmgFormula = `${atk.damage}${dmgMod === 0 ? '' : dmgMod > 0 ? `+${dmgMod}` : dmgMod}`;
                    const linkedInv = character.inventory.find(
                      (i) => i.id === atk.linkedItemId || i.linkedAttackId === atk.id,
                    );

                    if (editingAttackId === atk.id) {
                      return (
                        <form key={atk.id} onSubmit={saveEditAttack} className="py-3 space-y-2.5 text-xs bg-paper/70 px-2.5 border border-rule">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              required
                              value={editAttackDraft.name}
                              onChange={(e) => setEditAttackDraft({ ...editAttackDraft, name: e.target.value })}
                              className="px-2 py-1.5 border border-rule bg-surface text-ink"
                              placeholder="Название"
                            />
                            <select
                              value={editAttackDraft.ability}
                              onChange={(e) =>
                                setEditAttackDraft({ ...editAttackDraft, ability: e.target.value as AbilityKey })
                              }
                              className="px-2 py-1.5 border border-rule bg-surface text-ink"
                            >
                              {ABILITIES.map((a) => (
                                <option key={a.key} value={a.key}>
                                  {a.label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={editAttackDraft.damage}
                              onChange={(e) => setEditAttackDraft({ ...editAttackDraft, damage: e.target.value })}
                              className="px-2 py-1.5 border border-rule bg-surface font-mono text-ink"
                              placeholder="Урон (1d8)"
                            />
                            <input
                              type="text"
                              value={editAttackDraft.damageType}
                              onChange={(e) => setEditAttackDraft({ ...editAttackDraft, damageType: e.target.value })}
                              className="px-2 py-1.5 border border-rule bg-surface text-ink"
                              placeholder="Тип урона"
                            />
                            <input
                              type="text"
                              value={editAttackDraft.notes}
                              onChange={(e) => setEditAttackDraft({ ...editAttackDraft, notes: e.target.value })}
                              className="px-2 py-1.5 border border-rule bg-surface text-ink sm:col-span-2"
                              placeholder="Свойства / заметка"
                            />
                            <label className="block space-y-1">
                              <span className="text-[11px] text-ink-muted">Доп. бонус (+маг.)</span>
                              <input
                                type="number"
                                min={-5}
                                max={10}
                                value={editAttackDraft.bonus}
                                onChange={(e) =>
                                  setEditAttackDraft({
                                    ...editAttackDraft,
                                    bonus: parseInt(e.target.value || '0', 10) || 0,
                                  })
                                }
                                className="w-full px-2 py-1 border border-rule bg-surface font-mono text-ink"
                              />
                            </label>
                            {linkedInv && (
                              <div className="grid grid-cols-2 gap-2">
                                <label className="block space-y-1">
                                  <span className="text-[11px] text-ink-muted">Вес (фнт.)</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step={0.1}
                                    value={editAttackWeight}
                                    onChange={(e) =>
                                      setEditAttackWeight(Math.max(0, parseFloat(e.target.value || '0')))
                                    }
                                    className="w-full px-2 py-1 border border-rule bg-surface font-mono text-ink"
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="text-[11px] text-ink-muted">Кол-во</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={999}
                                    value={editAttackQty}
                                    onChange={(e) =>
                                      setEditAttackQty(Math.max(0, parseInt(e.target.value || '0', 10)))
                                    }
                                    className="w-full px-2 py-1 border border-rule bg-surface font-mono text-ink"
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-ink-muted">
                              <input
                                type="checkbox"
                                checked={editAttackDraft.proficient}
                                onChange={(e) =>
                                  setEditAttackDraft({ ...editAttackDraft, proficient: e.target.checked })
                                }
                              />
                              Владение (+{pb})
                            </label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingAttackId(null)}
                                className="px-2.5 py-1 border border-rule text-ink-muted hover:text-ink"
                              >
                                Отмена
                              </button>
                              <button type="submit" className="px-3 py-1 bg-crimson text-white font-medium">
                                Сохранить
                              </button>
                            </div>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div key={atk.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-semibold text-ink">{atk.name}</p>
                            {linkedInv && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px] font-mono text-ink-subtle"
                                title="Синхронизировано с инвентарём"
                              >
                                <Link2 className="w-2.5 h-2.5" />
                                {linkedInv.qty > 1 ? `${linkedInv.qty} шт., ` : ''}
                                {linkedInv.weight} фнт.
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted">
                            {atk.damageType}
                            {atk.notes ? ` · ${atk.notes}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onRoll(`1d20${hitBonus >= 0 ? `+${hitBonus}` : hitBonus}`, `Атака: ${atk.name}`)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-rule bg-paper font-mono text-xs font-semibold text-ink hover:border-crimson hover:text-crimson-text transition-colors tabular-nums"
                          >
                            <Dices className="w-3 h-3" />
                            {formatMod(hitBonus)}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRoll(dmgFormula, `Урон: ${atk.name}`)}
                            className="px-2.5 py-1 border border-rule bg-paper font-mono text-xs text-crimson-text hover:border-crimson transition-colors tabular-nums"
                          >
                            {dmgFormula}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditAttack(atk)}
                            className="p-1.5 text-ink-subtle hover:text-ink no-print"
                            aria-label={`Редактировать атаку ${atk.name}`}
                            title="Редактировать"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onChange(removeAttackSynced(character, atk.id))}
                            className="p-1.5 text-ink-subtle hover:text-crimson-text no-print"
                            aria-label={`Удалить атаку ${atk.name}`}
                            title="Удалить"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Dynamic Class Resources Tracker */}
            {classResources.length > 0 && (
              <section className="border border-rule bg-surface p-5 space-y-3">
                <div className="flex items-baseline justify-between gap-2 border-b border-rule pb-2">
                  <h2 className="font-serif text-xl font-bold text-ink">Классовые ресурсы</h2>
                  <span className="text-[11px] font-mono text-ink-subtle tabular-nums">
                    {cls.name} · {character.level} ур.
                  </span>
                </div>
                <div className="divide-y divide-rule">
                  {classResources.map((res) => {
                    if (res.kind === 'pool') {
                      const pct = res.max > 0 ? Math.round((res.remaining / res.max) * 100) : 0;
                      const stepStr = poolStepMap[res.id] ?? (res.id === 'pal_loh' ? '5' : '1');
                      const stepAmt = Math.max(1, parseInt(stepStr || '1', 10) || 1);
                      return (
                        <div key={res.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                          <div className="flex items-baseline justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-ink">{res.name}</p>
                              <p className="text-[11px] text-ink-subtle">Восстановление: {res.resetOn}</p>
                            </div>
                            <p className="font-mono text-base font-bold text-crimson-text tabular-nums">
                              {res.remaining} <span className="text-xs font-normal text-ink-muted">/ {res.max} {res.unitLabel}</span>
                            </p>
                          </div>
                          <div className="h-1.5 w-full bg-paper overflow-hidden border border-rule">
                            <div className="h-full bg-crimson transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 no-print">
                            <input
                              type="number"
                              min={1}
                              max={res.max}
                              value={stepStr}
                              onChange={(e) =>
                                setPoolStepMap((prev) => ({ ...prev, [res.id]: e.target.value }))
                              }
                              aria-label={`Количество для ${res.name}`}
                              className="w-16 px-2 py-1 border border-rule bg-paper font-mono text-xs text-ink text-center tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => setResourceSpent(res.id, res.spent + stepAmt, res.max)}
                              disabled={res.remaining <= 0}
                              className="px-2.5 py-1 border border-rule bg-paper text-xs text-ink hover:border-crimson hover:text-crimson-text disabled:opacity-40 transition-colors"
                            >
                              − Списать
                            </button>
                            <button
                              type="button"
                              onClick={() => setResourceSpent(res.id, res.spent - stepAmt, res.max)}
                              disabled={res.spent <= 0}
                              className="px-2.5 py-1 border border-rule bg-paper text-xs text-ink hover:border-forest disabled:opacity-40 transition-colors"
                            >
                              + Восст.
                            </button>
                            {res.spent > 0 && (
                              <button
                                type="button"
                                onClick={() => setResourceSpent(res.id, 0, res.max)}
                                className="ml-auto inline-flex items-center gap-1 px-2 py-1 text-[11px] text-ink-muted hover:text-ink"
                                title="Восстановить полностью"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Полн.
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={res.id} className="py-3 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">{res.name}</p>
                          <p className="text-[11px] text-ink-subtle">
                            {res.unlimited
                              ? `Без ограничений · ${res.resetOn}`
                              : `Осталось ${res.remaining} из ${res.max} · ${res.resetOn}`}
                          </p>
                        </div>
                        {res.unlimited ? (
                          <span className="px-2.5 py-1 border border-forest/40 bg-forest-soft text-xs font-mono text-forest-text">
                            ∞ Неогр.
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {Array.from({ length: res.max }).map((_, idx) => {
                              const isSpent = idx < res.spent;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    setResourceSpent(res.id, isSpent ? idx : idx + 1, res.max)
                                  }
                                  aria-label={`${res.name}: заряд ${idx + 1}`}
                                  title={isSpent ? 'Потрачен (нажмите, чтобы восстановить)' : 'Доступен (нажмите, чтобы потратить)'}
                                  className={`w-6 h-6 border flex items-center justify-center text-xs font-mono transition-colors ${
                                    isSpent
                                      ? 'border-rule bg-paper text-ink-subtle'
                                      : 'border-crimson bg-crimson text-white'
                                  }`}
                                >
                                  {isSpent ? '×' : '✓'}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Conditions */}
            <section className="border border-rule bg-surface p-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2 border-b border-rule pb-2">
                <h2 className="font-serif text-xl font-bold text-ink">Состояния</h2>
                <span className="text-xs text-ink-subtle tabular-nums">
                  {character.conditions.length > 0 ? `Активно: ${character.conditions.length}` : 'Нет активных'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {CONDITIONS.map((cond) => {
                  const active = character.conditions.includes(cond);
                  return (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => toggleCondition(cond)}
                      className={`px-2.5 py-1.5 text-xs border text-left truncate transition-colors ${
                        active
                          ? 'border-crimson bg-crimson text-white font-medium'
                          : 'border-rule bg-paper text-ink-muted hover:text-ink hover:border-rule-strong'
                      }`}
                    >
                      {cond}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: SPELLS */}
      {tab === 'spells' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 md:grid-cols-12 border border-rule bg-surface divide-y md:divide-y-0 md:divide-x divide-rule">
            <div className="md:col-span-4 p-5 flex items-center justify-around text-center">
              <div>
                <p className="text-[11px] text-ink-subtle">Баз. хар.</p>
                <p className="font-mono text-xl font-bold text-ink mt-0.5">
                  {spellStats.ability ? ABILITIES.find((a) => a.key === spellStats.ability)?.short : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-ink-subtle">СЛ спасброска</p>
                <p className="font-mono text-2xl font-bold text-crimson-text mt-0.5 tabular-nums">
                  {spellStats.ability ? spellStats.dc : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-ink-subtle">Бонус атаки</p>
                <p className="font-mono text-2xl font-bold text-ink mt-0.5 tabular-nums">
                  {spellStats.ability ? formatMod(spellStats.attackBonus) : '—'}
                </p>
              </div>
            </div>

            <div className="md:col-span-8 p-5 space-y-2.5">
              <p className="text-xs font-semibold text-ink">
                Ячейки заклинаний ({cls.name} {character.level} ур.)
              </p>
              {Object.keys(spellSlotsMax).length === 0 ? (
                <p className="text-xs text-ink-muted">
                  Для этого класса и уровня ячейки заклинаний не предусмотрены базовой таблицей.
                </p>
              ) : (
                <div className="flex flex-wrap gap-5">
                  {Object.entries(spellSlotsMax).map(([lvlStr, max]) => {
                    const lvl = Number(lvlStr);
                    const used = character.spellSlotsUsed[lvlStr] ?? 0;
                    return (
                      <div key={lvl} className="space-y-1">
                        <p className="text-[11px] text-ink-muted font-mono tabular-nums">
                          {lvl} круг · {max - used}/{max}
                        </p>
                        <div className="flex items-center gap-1.5">
                          {Array.from({ length: max }).map((_, idx) => {
                            const isUsed = idx < used;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => toggleSpellSlot(lvl, idx)}
                                title={isUsed ? 'Восстановить ячейку' : 'Потратить ячейку'}
                                className={`w-5 h-5 border transition-colors ${
                                  isUsed ? 'bg-surface-muted border-rule-strong' : 'bg-crimson border-crimson'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSpellForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-crimson text-white text-xs font-medium hover:bg-crimson-hover transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить заклинание
              </button>
              <select
                defaultValue=""
                onChange={(e) => {
                  const chosen = QUICK_SPELL_LIBRARY.find((s) => s.name === e.target.value);
                  if (!chosen) return;
                  onChange({
                    ...character,
                    spells: [...character.spells, { ...chosen, id: makeId('sp'), prepared: true }].slice(0, 80),
                  });
                  e.target.value = '';
                }}
                aria-label="Быстро добавить из справочника"
                className="px-3 py-2 border border-rule bg-surface text-xs text-ink"
              >
                <option value="">Быстро добавить из списка…</option>
                {QUICK_SPELL_LIBRARY.map((sp) => (
                  <option key={sp.name} value={sp.name}>
                    {sp.level === 0 ? 'Заг.' : `${sp.level} кр.`} — {sp.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showSpellForm && (
            <form onSubmit={handleAddSpell} className="border border-rule bg-surface p-5 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Название заклинания"
                  value={newSpell.name}
                  onChange={(e) => setNewSpell({ ...newSpell, name: e.target.value })}
                  className="px-3 py-2 border border-rule bg-paper text-ink"
                />
                <select
                  value={newSpell.level}
                  onChange={(e) => setNewSpell({ ...newSpell, level: parseInt(e.target.value, 10) })}
                  className="px-3 py-2 border border-rule bg-paper text-ink"
                >
                  <option value={0}>0 круг (Заговор)</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
                    <option key={l} value={l}>
                      {l} круг
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Школа магии"
                  value={newSpell.school}
                  onChange={(e) => setNewSpell({ ...newSpell, school: e.target.value })}
                  className="px-3 py-2 border border-rule bg-paper text-ink"
                />
                <input
                  type="text"
                  placeholder="Время накладывания"
                  value={newSpell.castingTime}
                  onChange={(e) => setNewSpell({ ...newSpell, castingTime: e.target.value })}
                  className="px-3 py-2 border border-rule bg-paper text-ink"
                />
                <input
                  type="text"
                  placeholder="Дистанция"
                  value={newSpell.range}
                  onChange={(e) => setNewSpell({ ...newSpell, range: e.target.value })}
                  className="px-3 py-2 border border-rule bg-paper text-ink"
                />
                <input
                  type="text"
                  placeholder="Длительность"
                  value={newSpell.duration}
                  onChange={(e) => setNewSpell({ ...newSpell, duration: e.target.value })}
                  className="px-3 py-2 border border-rule bg-paper text-ink"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Краткое описание эффекта"
                value={newSpell.description}
                onChange={(e) => setNewSpell({ ...newSpell, description: e.target.value })}
                className="w-full px-3 py-2 border border-rule bg-paper text-ink"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs text-ink-muted">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newSpell.concentration}
                      onChange={(e) => setNewSpell({ ...newSpell, concentration: e.target.checked })}
                    />
                    Концентрация
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newSpell.ritual}
                      onChange={(e) => setNewSpell({ ...newSpell, ritual: e.target.checked })}
                    />
                    Ритуал
                  </label>
                </div>
                <button type="submit" className="px-4 py-2 bg-crimson text-white text-xs font-medium">
                  Сохранить заклинание
                </button>
              </div>
            </form>
          )}

          {groupedSpells.length === 0 ? (
            <div className="border border-rule bg-surface p-10 text-center text-sm text-ink-muted">
              Книга заклинаний пуста. Добавьте заклинания вручную или выберите из быстрого списка выше.
            </div>
          ) : (
            <div className="space-y-6">
              {groupedSpells.map((group) => (
                <section key={group.level} className="border border-rule bg-surface p-5 space-y-3">
                  <h3 className="font-serif text-xl font-bold text-ink border-b border-rule pb-2">
                    {group.level === 0 ? 'Заговоры (0 круг)' : `${group.level} круг`}
                  </h3>
                  <ul className="divide-y divide-rule">
                    {group.items.map((sp) => (
                      <li key={sp.id} className="py-3 flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              onChange({
                                ...character,
                                spells: character.spells.map((s) =>
                                  s.id === sp.id ? { ...s, prepared: !s.prepared } : s,
                                ),
                              })
                            }
                            title={sp.prepared ? 'Подготовлено' : 'Не подготовлено'}
                            className={`mt-1 w-4 h-4 border flex items-center justify-center shrink-0 transition-colors ${
                              sp.prepared ? 'bg-crimson border-crimson text-white' : 'border-rule-strong bg-paper'
                            }`}
                          >
                            {sp.prepared && <Check className="w-3 h-3" />}
                          </button>
                          <div className="space-y-1 min-w-0">
                            <p className="text-sm font-semibold text-ink">
                              {sp.name}
                              {sp.concentration && <span className="ml-2 text-[11px] font-normal text-brass">Концентрация</span>}
                              {sp.ritual && <span className="ml-2 text-[11px] font-normal text-forest-text">Ритуал</span>}
                            </p>
                            <p className="text-xs text-ink-subtle">
                              {sp.school} · {sp.castingTime} · {sp.range} · {sp.components} · {sp.duration}
                            </p>
                            {sp.description && <p className="text-xs text-ink-muted leading-relaxed">{sp.description}</p>}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...character,
                              spells: character.spells.filter((s) => s.id !== sp.id),
                            })
                          }
                          className="p-1.5 text-ink-subtle hover:text-crimson-text no-print shrink-0"
                          aria-label={`Удалить заклинание ${sp.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GEAR & CURRENCY */}
      {tab === 'gear' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 border border-rule bg-surface p-5 space-y-3">
              <h2 className="font-serif text-xl font-bold text-ink">Кошелёк</h2>
              <div className="grid grid-cols-5 gap-2">
                {(
                  [
                    { key: 'cp', label: 'ММ' },
                    { key: 'sp', label: 'СМ' },
                    { key: 'ep', label: 'ЭМ' },
                    { key: 'gp', label: 'ЗМ' },
                    { key: 'pp', label: 'ПМ' },
                  ] as const
                ).map((coin) => (
                  <label key={coin.key} className="block space-y-1 text-center">
                    <span className="text-[11px] font-medium text-ink-muted">{coin.label}</span>
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      value={character.currency[coin.key]}
                      onChange={(e) =>
                        onChange({
                          ...character,
                          currency: {
                            ...character.currency,
                            [coin.key]: Math.max(0, Math.min(1000000, parseInt(e.target.value || '0', 10))),
                          },
                        })
                      }
                      className="w-full px-2 py-2 border border-rule bg-paper font-mono text-sm font-semibold text-ink text-center tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="lg:col-span-6 border border-rule bg-surface p-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-serif text-xl font-bold text-ink">Защита и переносимый вес</h2>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {carryWeight} / {maxCarry} фнт.
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-[11px] text-ink-muted">Активный доспех</span>
                  <select
                    value={character.equippedArmorId}
                    onChange={(e) => onChange({ ...character, equippedArmorId: e.target.value })}
                    className="w-full px-3 py-2 border border-rule bg-paper text-sm text-ink"
                  >
                    {ARMORS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (база {a.baseAc}
                        {a.maxDex === null ? ' + ЛОВ' : a.maxDex > 0 ? ` + ЛОВ макс.${a.maxDex}` : ', без ЛОВ'})
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => onChange({ ...character, shieldEquipped: !character.shieldEquipped })}
                  className={`px-3 py-2 border text-xs font-medium transition-colors whitespace-nowrap ${
                    character.shieldEquipped
                      ? 'border-crimson bg-crimson-soft text-crimson-text'
                      : 'border-rule bg-paper text-ink-muted hover:text-ink'
                  }`}
                >
                  Щит: {character.shieldEquipped ? 'Надет (+2)' : 'Снят'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="block space-y-1">
                  <span className="text-[11px] text-ink-muted">Бонус к КД (маг. / укрытие / закл.)</span>
                  <input
                    type="number"
                    min={-10}
                    max={20}
                    value={character.acBonus || 0}
                    onChange={(e) => {
                      const val = parseInt(e.target.value || '0', 10);
                      onChange({
                        ...character,
                        acBonus: Math.max(-10, Math.min(20, Number.isNaN(val) ? 0 : val)),
                      });
                    }}
                    className="w-full px-3 py-1.5 border border-rule bg-paper font-mono text-xs text-ink tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-ink-muted">Ручной КД (0 = авторасчёт)</span>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={character.acOverride}
                    onChange={(e) => {
                      const val = parseInt(e.target.value || '0', 10);
                      onChange({
                        ...character,
                        acOverride: Math.max(0, Math.min(40, Number.isNaN(val) ? 0 : val)),
                      });
                    }}
                    className="w-full px-3 py-1.5 border border-rule bg-paper font-mono text-xs text-ink tabular-nums"
                  />
                </label>
              </div>
              <p className="text-[11px] font-mono text-ink-subtle tabular-nums">
                Итого КД: {ac} ({describeAC(character)})
              </p>
            </section>
          </div>

          <section className="border border-rule bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-serif text-xl font-bold text-ink">Инвентарь</h2>
              <button
                type="button"
                onClick={() => setShowItemForm((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-crimson-text hover:text-[#F2A5A8] no-print"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить предмет
              </button>
            </div>

            {showItemForm && (
              <form onSubmit={handleAddItem} className="p-4 border border-rule bg-paper space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                  <select
                    value={newItem.category}
                    onChange={(e) => {
                      const cat = e.target.value as InventoryItem['category'];
                      setNewItem({ ...newItem, category: cat, equipped: cat === 'weapon' ? true : newItem.equipped });
                    }}
                    className="sm:col-span-2 px-3 py-2 border border-rule bg-surface text-ink"
                  >
                    <option value="gear">Снаряжение</option>
                    <option value="weapon">Оружие (синхр. с Атаками)</option>
                    <option value="armor">Доспех / щит</option>
                    <option value="magic">Маг. предмет</option>
                    <option value="consumable">Расходник</option>
                  </select>
                  {newItem.category === 'weapon' ? (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleSelectItemWeaponPreset(e.target.value);
                      }}
                      className="sm:col-span-4 px-3 py-2 border border-rule bg-surface text-ink"
                    >
                      <option value="">Быстрый выбор оружия из каталога (или введите ниже)…</option>
                      {WEAPONS_CATALOG.map((w) => (
                        <option key={w.name} value={w.name}>
                          {w.name} ({w.damage} {w.damageType}, {w.weight} фнт.)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="sm:col-span-4 hidden sm:block" />
                  )}
                  <input
                    type="text"
                    required
                    placeholder="Название предмета"
                    value={newItem.name}
                    onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                    className="sm:col-span-2 px-3 py-2 border border-rule bg-surface text-ink"
                  />
                  <input
                    type="number"
                    min={1}
                    max={999}
                    placeholder="Кол-во"
                    value={newItem.qty}
                    onChange={(e) => setNewItem({ ...newItem, qty: Math.max(1, parseInt(e.target.value || '1', 10)) })}
                    className="px-3 py-2 border border-rule bg-surface font-mono text-ink"
                  />
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    placeholder="Вес (фнт.)"
                    value={newItem.weight}
                    onChange={(e) => setNewItem({ ...newItem, weight: Math.max(0, parseFloat(e.target.value || '0')) })}
                    className="px-3 py-2 border border-rule bg-surface font-mono text-ink"
                  />
                  <input
                    type="text"
                    placeholder="Заметка / свойства"
                    value={newItem.notes}
                    onChange={(e) => setNewItem({ ...newItem, notes: e.target.value })}
                    className="px-3 py-2 border border-rule bg-surface text-ink"
                  />
                  <button type="submit" className="px-3 py-2 bg-crimson text-white font-medium">
                    Добавить
                  </button>
                </div>
              </form>
            )}

            {character.inventory.length === 0 ? (
              <p className="text-sm text-ink-muted py-4">Инвентарь пуст.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-rule text-left text-xs text-ink-subtle">
                      <th className="py-2 pr-3 font-medium">Предмет</th>
                      <th className="py-2 px-3 font-medium text-right">Кол-во</th>
                      <th className="py-2 px-3 font-medium text-right">Вес</th>
                      <th className="py-2 pl-3 font-medium text-right no-print">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {character.inventory.map((item) => {
                      const isLinkedWeapon = Boolean(
                        item.linkedAttackId || character.attacks.some((a) => a.linkedItemId === item.id),
                      );
                      if (editingItemId === item.id) {
                        return (
                          <tr key={item.id} className="bg-paper/70">
                            <td colSpan={4} className="p-3">
                              <form onSubmit={saveEditItem} className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs items-center">
                                <input
                                  type="text"
                                  required
                                  value={editItemDraft.name}
                                  onChange={(e) => setEditItemDraft({ ...editItemDraft, name: e.target.value })}
                                  className="sm:col-span-2 px-2.5 py-1.5 border border-rule bg-surface text-ink"
                                  placeholder="Название"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  max={999}
                                  value={editItemDraft.qty}
                                  onChange={(e) =>
                                    setEditItemDraft({
                                      ...editItemDraft,
                                      qty: Math.max(0, parseInt(e.target.value || '0', 10)),
                                    })
                                  }
                                  className="px-2.5 py-1.5 border border-rule bg-surface font-mono text-ink"
                                  placeholder="Кол-во"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  step={0.1}
                                  value={editItemDraft.weight}
                                  onChange={(e) =>
                                    setEditItemDraft({
                                      ...editItemDraft,
                                      weight: Math.max(0, parseFloat(e.target.value || '0')),
                                    })
                                  }
                                  className="px-2.5 py-1.5 border border-rule bg-surface font-mono text-ink"
                                  placeholder="Вес (фнт.)"
                                />
                                <input
                                  type="text"
                                  value={editItemDraft.notes}
                                  onChange={(e) => setEditItemDraft({ ...editItemDraft, notes: e.target.value })}
                                  className="sm:col-span-2 px-2.5 py-1.5 border border-rule bg-surface text-ink"
                                  placeholder="Заметка"
                                />
                                <div className="sm:col-span-6 flex items-center justify-between gap-2 pt-1">
                                  <label className="inline-flex items-center gap-1.5 text-ink-muted">
                                    <input
                                      type="checkbox"
                                      checked={editItemDraft.equipped}
                                      onChange={(e) =>
                                        setEditItemDraft({ ...editItemDraft, equipped: e.target.checked })
                                      }
                                    />
                                    Надето / экипировано
                                  </label>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingItemId(null)}
                                      className="px-2.5 py-1 border border-rule text-ink-muted hover:text-ink"
                                    >
                                      Отмена
                                    </button>
                                    <button type="submit" className="px-3 py-1 bg-crimson text-white font-medium">
                                      Сохранить
                                    </button>
                                  </div>
                                </div>
                              </form>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={item.id} className="hover:bg-paper/60 transition-colors">
                          <td className="py-2.5 pr-3">
                            <p className="font-medium text-ink flex items-center gap-2 flex-wrap">
                              <span>{item.name}</span>
                              {item.equipped && <span className="text-[11px] font-normal text-forest-text">надето</span>}
                              {isLinkedWeapon && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[10px] font-mono text-crimson-text"
                                  title="Связано с блоком «Атаки и оружие»"
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  оружие
                                </span>
                              )}
                            </p>
                            {item.notes && <p className="text-xs text-ink-muted">{item.notes}</p>}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onChange(updateInventoryItemSynced(character, item.id, { qty: Math.max(0, item.qty - 1) }))
                                }
                                className="w-6 h-6 border border-rule text-xs hover:bg-surface-muted no-print"
                              >
                                −
                              </button>
                              <span className="w-6 text-center">{item.qty}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onChange(updateInventoryItemSynced(character, item.id, { qty: item.qty + 1 }))
                                }
                                className="w-6 h-6 border border-rule text-xs hover:bg-surface-muted no-print"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-ink-muted tabular-nums">
                            {Math.round(item.qty * item.weight * 10) / 10} фнт.
                          </td>
                          <td className="py-2.5 pl-3 text-right no-print whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => startEditItem(item)}
                              className="p-1.5 text-ink-subtle hover:text-ink"
                              aria-label={`Редактировать ${item.name}`}
                              title="Редактировать"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onChange(removeInventoryItemSynced(character, item.id))}
                              className="p-1.5 text-ink-subtle hover:text-crimson-text"
                              aria-label={`Удалить ${item.name}`}
                              title="Удалить"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: FEATURES & STORY */}
      {tab === 'story' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 border border-rule bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-ink">Умения и черты</h2>
              <div className="flex items-center gap-3 no-print">
                <select
                  value={cls.subclasses.includes(character.subclassName) ? character.subclassName : ''}
                  onChange={(e) => setSubclassValue(e.target.value)}
                  aria-label="Выбор подкласса"
                  className="px-2.5 py-1 border border-rule bg-paper text-xs text-ink focus:outline-none focus:border-crimson"
                >
                  <option value="">Без подкласса</option>
                  {cls.subclasses.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowFeatureForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-crimson-text hover:text-[#F2A5A8]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Добавить
                </button>
              </div>
            </div>

            {showFeatureForm && (
              <form onSubmit={handleAddFeature} className="p-4 border border-rule bg-paper space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Название умения или черты"
                    value={newFeature.name}
                    onChange={(e) => setNewFeature({ ...newFeature, name: e.target.value })}
                    className="px-3 py-2 border border-rule bg-surface text-ink"
                  />
                  <input
                    type="text"
                    placeholder="Источник (напр. Черта)"
                    value={newFeature.source}
                    onChange={(e) => setNewFeature({ ...newFeature, source: e.target.value })}
                    className="px-3 py-2 border border-rule bg-surface text-ink"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder="Описание эффекта"
                  value={newFeature.description}
                  onChange={(e) => setNewFeature({ ...newFeature, description: e.target.value })}
                  className="w-full px-3 py-2 border border-rule bg-surface text-ink"
                />
                <button type="submit" className="px-4 py-1.5 bg-crimson text-white font-medium">
                  Сохранить
                </button>
              </form>
            )}

            <ul className="divide-y divide-rule">
              {character.features.map((ft) => (
                <li key={ft.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-ink">
                      {ft.name}
                      {ft.source && <span className="ml-2 text-xs font-normal text-ink-subtle">{ft.source}</span>}
                    </p>
                    <p className="text-xs text-ink-muted leading-relaxed">{ft.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ ...character, features: character.features.filter((f) => f.id !== ft.id) })
                    }
                    className="p-1 text-ink-subtle hover:text-crimson-text no-print shrink-0"
                    aria-label={`Удалить ${ft.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>

            <div className="pt-4 border-t border-rule space-y-2 text-xs">
              <p className="font-semibold text-ink">Языки</p>
              <p className="text-ink-muted">{character.languages.join(', ') || 'Не указаны'}</p>
              <p className="font-semibold text-ink pt-2">Прочие владения</p>
              <p className="text-ink-muted">{character.otherProficiencies || 'Не указаны'}</p>
            </div>
          </section>

          <section className="lg:col-span-6 border border-rule bg-surface p-5 space-y-4">
            <h2 className="font-serif text-xl font-bold text-ink">Личность и заметки</h2>
            {(
              [
                { key: 'traits', label: 'Черты характера', rows: 2, max: 1000 },
                { key: 'ideals', label: 'Идеалы', rows: 2, max: 1000 },
                { key: 'bonds', label: 'Привязанности', rows: 2, max: 1000 },
                { key: 'flaws', label: 'Слабости', rows: 2, max: 1000 },
                { key: 'backstory', label: 'Биография', rows: 4, max: 4000 },
                { key: 'notes', label: 'Заметки по кампании', rows: 4, max: 4000 },
              ] as const
            ).map((field) => (
              <label key={field.key} className="block space-y-1">
                <span className="text-xs font-medium text-ink-muted">{field.label}</span>
                <textarea
                  rows={field.rows}
                  maxLength={field.max}
                  value={character[field.key]}
                  onChange={(e) => onChange({ ...character, [field.key]: e.target.value })}
                  className="w-full px-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                />
              </label>
            ))}
          </section>
        </div>
      )}
      {printOpen && (
        <PrintPreviewModal
          character={character}
          onClose={() => setPrintOpen(false)}
        />
      )}
    </div>
  );
}
