import { ChangeEvent, DragEvent, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Dices, RefreshCw, Search, Shield, Sparkles, Upload, X } from 'lucide-react';
import {
  ABILITIES,
  ALIGNMENTS,
  ARMORS,
  BACKGROUNDS,
  CLASSES,
  PORTRAIT_PRESETS,
  RACES,
  SKILLS,
} from '../data/dnd5e';
import {
  computeAC,
  computeInitiative,
  computePassivePerception,
  computeSkillBonus,
  computeSpellStats,
  formatMod,
  getAbilityMod,
  getExperienceForLevel,
  getLevelFromExperience,
  getPointBuySpent,
  getProficiencyBonus,
  getTotalAbilityScore,
  makeId,
  POINT_BUY_BUDGET,
  reconcileWeaponLinks,
  STANDARD_ARRAY,
  suggestHpMax,
  syncClassProgressionFeatures,
} from '../lib/dndCalc';
import { AbilitiesMap, AbilityKey, AbilityMethod, Character } from '../types/dnd';
import { PointBuyPanel } from './PointBuyPanel';
import { PortraitFrame } from './PortraitFrame';

interface ConstructorViewProps {
  initialCharacter: Character;
  isEditing: boolean;
  onSaveAndOpen: (character: Character) => void;
  onCancel: () => void;
}

const STEPS = [
  { id: 0, title: 'Основа' },
  { id: 1, title: 'Раса' },
  { id: 2, title: 'Класс' },
  { id: 3, title: 'Характеристики' },
  { id: 4, title: 'Предыстория' },
  { id: 5, title: 'Образ и итог' },
];

export function ConstructorView({ initialCharacter, isEditing, onSaveAndOpen, onCancel }: ConstructorViewProps) {
  const [draft, setDraft] = useState<Character>(initialCharacter);
  const [step, setStep] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [raceQuery, setRaceQuery] = useState('');
  const [bgQuery, setBgQuery] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const race = useMemo(() => RACES.find((r) => r.id === draft.raceId) ?? RACES[0], [draft.raceId]);
  const filteredRaces = useMemo(() => {
    const q = raceQuery.trim().toLowerCase();
    if (!q) return RACES;
    return RACES.filter(
      (r) => r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q),
    );
  }, [raceQuery]);
  const cls = useMemo(() => CLASSES.find((c) => c.id === draft.classId) ?? CLASSES[0], [draft.classId]);
  const bg = useMemo(() => BACKGROUNDS.find((b) => b.id === draft.backgroundId) ?? BACKGROUNDS[0], [draft.backgroundId]);
  const filteredBackgrounds = useMemo(() => {
    const q = bgQuery.trim().toLowerCase();
    if (!q) return BACKGROUNDS;
    return BACKGROUNDS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        b.feature.name.toLowerCase().includes(q) ||
        b.skills.some((sid) => (SKILLS.find((s) => s.id === sid)?.name || '').toLowerCase().includes(q)),
    );
  }, [bgQuery]);

  const ac = computeAC(draft);
  const init = computeInitiative(draft);
  const pb = getProficiencyBonus(draft.level);
  const passive = computePassivePerception(draft);
  const spellStats = computeSpellStats(draft);
  const isHillDwarf = draft.raceId === 'dwarf' && draft.subraceName === 'Холмовой дварф';

  const flashNote = (msg: string) => {
    setStatusNote(msg);
    setTimeout(() => setStatusNote((prev) => (prev === msg ? null : prev)), 2600);
  };

  const processCustomPhoto = (file: File) => {
    setPhotoError(null);
    if (!file.type.startsWith('image/')) {
      setPhotoError('Выберите файл изображения (JPG, PNG, WebP или GIF).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setPhotoError('Файл слишком большой (максимум 15 МБ).');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setPhotoError('Не удалось прочитать файл изображения.');
    };
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => {
        setPhotoError('Файл повреждён или формат не поддерживается.');
      };
      img.onload = () => {
        const maxW = 480;
        const maxH = 640;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setPhotoError('Не удалось обработать изображение.');
          return;
        }
        ctx.fillStyle = '#23201D';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        if (dataUrl.length > 500_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        }
        setDraft((prev) => ({ ...prev, customPortrait: dataUrl }));
        flashNote('Загружено своё фото героя');
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handlePhotoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) processCustomPhoto(file);
  };

  const handlePhotoDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingPhoto(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processCustomPhoto(file);
  };

  const applyRace = (raceId: string, subraceName?: string) => {
    const nextRace = RACES.find((r) => r.id === raceId) ?? RACES[0];
    const nextSub =
      nextRace.subraces && nextRace.subraces.length > 0
        ? nextRace.subraces.find((s) => s.name === subraceName) ?? nextRace.subraces[0]
        : undefined;

    const bonuses: AbilitiesMap = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    (Object.keys(nextRace.bonuses) as AbilityKey[]).forEach((k) => {
      bonuses[k] += nextRace.bonuses[k] ?? 0;
    });
    if (nextSub) {
      (Object.keys(nextSub.bonuses) as AbilityKey[]).forEach((k) => {
        bonuses[k] += nextSub.bonuses[k] ?? 0;
      });
    }

    const raceSources = new Set([
      ...RACES.map((r) => r.name),
      ...RACES.flatMap((r) => (r.subraces || []).map((s) => s.name)),
      'Дроу',
    ]);
    const keptFeatures = draft.features.filter((f) => !raceSources.has(f.source));
    const newFeatures = [...keptFeatures, ...nextRace.traits, ...(nextSub?.traits || [])];

    const conScore = draft.baseAbilities.con + bonuses.con;
    const hillDwarf = nextRace.id === 'dwarf' && nextSub?.name === 'Холмовой дварф';
    const nextHp = suggestHpMax(draft.classId, draft.level, conScore, hillDwarf);

    setDraft((prev) => ({
      ...prev,
      raceId: nextRace.id,
      subraceName: nextSub?.name || '',
      racialBonuses: bonuses,
      speed: nextSub?.speed ?? nextRace.speed,
      languages: Array.from(new Set([...nextRace.languages.filter((l) => l !== 'На выбор')])),
      features: newFeatures,
      hpMax: isEditing ? prev.hpMax : nextHp,
      hpCurrent: isEditing ? Math.min(prev.hpCurrent, prev.hpMax) : nextHp,
      portraitKey: prev.portraitKey || nextRace.recommendedPortrait,
    }));
  };

  const applyClass = (classId: string, resetKit = false) => {
    const nextCls = CLASSES.find((c) => c.id === classId) ?? CLASSES[0];
    const conScore = draft.baseAbilities.con + draft.racialBonuses.con;
    const nextHp = suggestHpMax(nextCls.id, draft.level, conScore, isHillDwarf);

    const shouldPopulateKit = resetKit || !isEditing;
    setDraft((prev) => {
      const nextSub = nextCls.subclasses[0] || '';
      const keptSkills = prev.skillProficiencies.filter((s) => bg.skills.includes(s));
      const autoSkills = nextCls.skillChoices.slice(0, nextCls.skillChoicesCount);
      const syncedFeatures = syncClassProgressionFeatures(prev.features, nextCls.id, nextSub, prev.level);

      const rawAttacks = shouldPopulateKit
        ? nextCls.defaultAttacks.map((a) => ({ ...a, id: makeId('atk') }))
        : prev.attacks;
      const rawInventory = shouldPopulateKit
        ? [
            ...nextCls.defaultGear.map((g) => ({ ...g, id: makeId('inv') })),
            ...bg.gear.map((g) => ({ ...g, id: makeId('inv') })),
          ]
        : prev.inventory;
      const linked = shouldPopulateKit
        ? reconcileWeaponLinks(rawAttacks, rawInventory)
        : { attacks: rawAttacks, inventory: rawInventory };

      return {
        ...prev,
        classId: nextCls.id,
        subclassName: nextSub,
        savingThrowProficiencies: [...nextCls.savingThrows],
        skillProficiencies: shouldPopulateKit
          ? Array.from(new Set([...bg.skills, ...autoSkills]))
          : Array.from(new Set([...prev.skillProficiencies, ...keptSkills])),
        equippedArmorId: shouldPopulateKit ? nextCls.defaultArmorId : prev.equippedArmorId,
        shieldEquipped: shouldPopulateKit ? nextCls.defaultShield : prev.shieldEquipped,
        otherProficiencies: `${nextCls.armorProficiencies}. Оружие: ${nextCls.weaponProficiencies}.`,
        attacks: linked.attacks,
        inventory: linked.inventory,
        spells: shouldPopulateKit
          ? (nextCls.defaultSpells || []).map((sp) => ({ ...sp, id: makeId('sp') }))
          : prev.spells,
        features: syncedFeatures,
        hpMax: shouldPopulateKit ? nextHp : prev.hpMax,
        hpCurrent: shouldPopulateKit ? nextHp : Math.min(prev.hpCurrent, prev.hpMax),
        portraitKey: shouldPopulateKit && !prev.customPortrait ? nextCls.recommendedPortrait : prev.portraitKey,
      };
    });
    if (resetKit) {
      flashNote(`Применено стартовое снаряжение класса «${nextCls.name}»`);
    }
  };

  const applyBackground = (backgroundId: string) => {
    const nextBg = BACKGROUNDS.find((b) => b.id === backgroundId) ?? BACKGROUNDS[0];
    const bgNames = new Set(BACKGROUNDS.map((b) => b.name));
    setDraft((prev) => {
      const keptFeatures = prev.features.filter((f) => !bgNames.has(f.source));
      return {
        ...prev,
        backgroundId: nextBg.id,
        skillProficiencies: Array.from(new Set([...prev.skillProficiencies, ...nextBg.skills])),
        features: [...keptFeatures, nextBg.feature],
        currency: isEditing ? prev.currency : { ...prev.currency, gp: nextBg.gold },
      };
    });
  };

  const setAbilityMethod = (method: AbilityMethod) => {
    if (method === 'pointbuy') {
      const vals = Object.values(draft.baseAbilities);
      const isAlreadyValid = vals.every((v) => v >= 8 && v <= 15) && getPointBuySpent(draft.baseAbilities) <= POINT_BUY_BUDGET;
      if (isAlreadyValid) {
        setDraft((prev) => ({ ...prev, abilityMethod: 'pointbuy' }));
        return;
      }
      const order: AbilityKey[] = [];
      cls.primaryAbilities.forEach((p) => {
        if (!order.includes(p)) order.push(p);
      });
      (['con', 'dex', 'wis', 'cha', 'int', 'str'] as AbilityKey[]).forEach((k) => {
        if (!order.includes(k)) order.push(k);
      });
      const nextBase: AbilitiesMap = { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 };
      order.forEach((key, idx) => {
        nextBase[key] = STANDARD_ARRAY[idx] ?? 8;
      });
      setDraft((prev) => ({ ...prev, abilityMethod: 'pointbuy', baseAbilities: nextBase }));
    } else if (method === 'standard') {
      autoAssignStandard();
    } else {
      setDraft((prev) => ({ ...prev, abilityMethod: 'manual' }));
    }
  };

  const autoAssignStandard = () => {
    const sorted = [...STANDARD_ARRAY];
    const order: AbilityKey[] = [];
    cls.primaryAbilities.forEach((p) => {
      if (!order.includes(p)) order.push(p);
    });
    (['con', 'dex', 'wis', 'cha', 'int', 'str'] as AbilityKey[]).forEach((k) => {
      if (!order.includes(k)) order.push(k);
    });
    const nextBase: AbilitiesMap = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    order.forEach((key, idx) => {
      nextBase[key] = sorted[idx] ?? 10;
    });
    const nextHp = suggestHpMax(draft.classId, draft.level, nextBase.con + draft.racialBonuses.con, isHillDwarf);
    setDraft((prev) => ({
      ...prev,
      abilityMethod: 'standard',
      baseAbilities: nextBase,
      hpMax: nextHp,
      hpCurrent: nextHp,
    }));
    flashNote('Стандартный набор распределён под выбранный класс');
  };

  const roll4d6DropLowest = () => {
    const rollOne = () => {
      const d = [0, 0, 0, 0].map(() => 1 + Math.floor(Math.random() * 6)).sort((a, b) => a - b);
      return d[1] + d[2] + d[3];
    };
    const nextBase: AbilitiesMap = {
      str: rollOne(),
      dex: rollOne(),
      con: rollOne(),
      int: rollOne(),
      wis: rollOne(),
      cha: rollOne(),
    };
    const nextHp = suggestHpMax(draft.classId, draft.level, nextBase.con + draft.racialBonuses.con, isHillDwarf);
    setDraft((prev) => ({
      ...prev,
      abilityMethod: 'manual',
      baseAbilities: nextBase,
      hpMax: nextHp,
      hpCurrent: nextHp,
    }));
    flashNote('Характеристики сгенерированы броском 4d6 (без наименьшей)');
  };

  const updateAbility = (key: AbilityKey, nextVal: number) => {
    if (draft.abilityMethod === 'pointbuy') {
      const clamped = Math.max(8, Math.min(15, nextVal));
      const candidate = { ...draft.baseAbilities, [key]: clamped };
      if (getPointBuySpent(candidate) > POINT_BUY_BUDGET) return;
      setDraft((prev) => ({ ...prev, baseAbilities: candidate }));
      return;
    }
    const clamped = Math.max(3, Math.min(20, nextVal));
    setDraft((prev) => ({
      ...prev,
      baseAbilities: { ...prev.baseAbilities, [key]: clamped },
    }));
  };

  const toggleSkill = (skillId: string) => {
    setDraft((prev) => {
      const has = prev.skillProficiencies.includes(skillId);
      return {
        ...prev,
        skillProficiencies: has
          ? prev.skillProficiencies.filter((s) => s !== skillId)
          : [...prev.skillProficiencies, skillId],
        skillExpertise: has ? prev.skillExpertise.filter((s) => s !== skillId) : prev.skillExpertise,
      };
    });
  };

  const toggleExpertise = (skillId: string) => {
    setDraft((prev) => {
      if (!prev.skillProficiencies.includes(skillId)) {
        return {
          ...prev,
          skillProficiencies: [...prev.skillProficiencies, skillId],
          skillExpertise: [...prev.skillExpertise, skillId],
        };
      }
      const has = prev.skillExpertise.includes(skillId);
      return {
        ...prev,
        skillExpertise: has
          ? prev.skillExpertise.filter((s) => s !== skillId)
          : [...prev.skillExpertise, skillId],
      };
    });
  };

  const handleFinish = () => {
    const finalName = draft.name.trim() || `${race.name} ${cls.name}`;
    const linked = reconcileWeaponLinks(draft.attacks, draft.inventory);
    const syncedFeatures = syncClassProgressionFeatures(
      draft.features,
      draft.classId,
      draft.subclassName,
      draft.level,
    );
    onSaveAndOpen({
      ...draft,
      name: finalName,
      attacks: linked.attacks,
      inventory: linked.inventory,
      features: syncedFeatures,
      resourceSpent: draft.resourceSpent || {},
      hpCurrent: Math.min(Math.max(0, draft.hpCurrent), Math.max(1, draft.hpMax)),
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-10 py-8 space-y-6">
      {/* Top breadcrumb & stepper */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-rule">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            К архиву
          </button>
          <span className="text-rule-strong" aria-hidden="true">/</span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ink truncate">
            {isEditing ? `Редактирование: ${draft.name || 'Герой'}` : 'Новый персонаж'}
          </h1>
        </div>

        <button
          type="button"
          onClick={handleFinish}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-crimson text-white text-sm font-medium hover:bg-crimson-hover transition-colors whitespace-nowrap shrink-0"
        >
          <Check className="w-4 h-4" />
          Сохранить и открыть лист
        </button>
      </div>

      {/* Stepper Tabs */}
      <nav className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-rule" aria-label="Шаги конструктора">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              step === s.id
                ? 'border-crimson text-crimson-text'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <span className="font-mono text-xs mr-1.5 tabular-nums">0{s.id + 1}</span>
            {s.title}
          </button>
        ))}
      </nav>

      {statusNote && (
        <div className="px-4 py-2.5 border border-forest/30 bg-forest-soft text-sm text-forest-text">
          {statusNote}
        </div>
      )}

      {/* Main 2-column constructor workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 bg-surface border border-rule p-6 lg:p-8 space-y-6">
          {/* STEP 0: BASICS */}
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-serif text-3xl font-bold text-ink">Основа и портрет</h2>
                <p className="text-sm text-ink-muted mt-1">
                  Задайте имя героя, начальный уровень, мировоззрение и выберите иллюстрацию для листа.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Имя персонажа</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Например: Альдрик Ворон"
                    className="w-full px-3.5 py-2.5 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Имя игрока</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={draft.playerName}
                    onChange={(e) => setDraft({ ...draft, playerName: e.target.value })}
                    placeholder="Ваше имя"
                    className="w-full px-3.5 py-2.5 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Уровень (1–20)</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={draft.level}
                    onChange={(e) => {
                      const nextLevel = Math.max(1, Math.min(20, parseInt(e.target.value || '1', 10)));
                      const nextXp =
                        getLevelFromExperience(draft.experience) === nextLevel
                          ? draft.experience
                          : getExperienceForLevel(nextLevel);
                      const nextHp = suggestHpMax(
                        draft.classId,
                        nextLevel,
                        getTotalAbilityScore(draft, 'con'),
                        isHillDwarf,
                      );
                      setDraft((prev) => ({
                        ...prev,
                        level: nextLevel,
                        experience: nextXp,
                        features: syncClassProgressionFeatures(
                          prev.features,
                          prev.classId,
                          prev.subclassName,
                          nextLevel,
                        ),
                        hpMax: isEditing ? prev.hpMax : nextHp,
                        hpCurrent: isEditing ? prev.hpCurrent : nextHp,
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 border border-rule bg-paper font-mono text-sm text-ink tabular-nums focus:outline-none focus:border-crimson"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Опыт (XP)</span>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    step={50}
                    value={draft.experience}
                    onChange={(e) => {
                      const raw = parseInt(e.target.value || '0', 10);
                      const nextXp = Math.max(0, Math.min(1000000, Number.isNaN(raw) ? 0 : raw));
                      const nextLevel = getLevelFromExperience(nextXp);
                      const nextHp = suggestHpMax(
                        draft.classId,
                        nextLevel,
                        getTotalAbilityScore(draft, 'con'),
                        isHillDwarf,
                      );
                      setDraft((prev) => ({
                        ...prev,
                        experience: nextXp,
                        level: nextLevel,
                        features: syncClassProgressionFeatures(
                          prev.features,
                          prev.classId,
                          prev.subclassName,
                          nextLevel,
                        ),
                        hpMax: isEditing ? prev.hpMax : nextHp,
                        hpCurrent: isEditing ? prev.hpCurrent : nextHp,
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 border border-rule bg-paper font-mono text-sm text-ink tabular-nums focus:outline-none focus:border-crimson"
                  />
                </label>

                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-ink-muted">Мировоззрение</span>
                  <select
                    value={draft.alignment}
                    onChange={(e) => setDraft({ ...draft, alignment: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  >
                    <option value="">Не указано</option>
                    {ALIGNMENTS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-muted">Портрет героя</p>
                  <div className="flex items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule bg-surface text-xs font-medium text-ink hover:border-rule-strong transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 text-ink-muted" />
                      {draft.customPortrait ? 'Заменить фото' : 'Загрузить своё фото'}
                    </button>
                    {draft.customPortrait && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraft((prev) => ({ ...prev, customPortrait: undefined }));
                          setPhotoError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-rule text-xs text-ink-muted hover:text-ink hover:border-rule-strong transition-colors"
                        title="Удалить своё фото"
                      >
                        <X className="w-3.5 h-3.5" />
                        Убрать
                      </button>
                    )}
                  </div>
                </div>

                {photoError && (
                  <p className="text-xs text-crimson-light border border-crimson/40 bg-crimson/10 px-3 py-2">
                    {photoError}
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
                  {PORTRAIT_PRESETS.map((p) => {
                    const active = !draft.customPortrait && draft.portraitKey === p.key;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setDraft({ ...draft, portraitKey: p.key, customPortrait: undefined })}
                        className={`text-left border transition-colors ${
                          active ? 'border-crimson ring-1 ring-crimson' : 'border-rule hover:border-rule-strong'
                        }`}
                      >
                        <div className="aspect-[3/4] w-full overflow-hidden bg-[#23201D]">
                          <PortraitFrame portraitKey={p.key} name={p.label} className="w-full h-full" />
                        </div>
                        <p className="p-2 text-[11px] font-medium text-ink truncate">{p.label}</p>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, portraitKey: '', customPortrait: undefined })}
                    className={`text-left border transition-colors ${
                      !draft.customPortrait && draft.portraitKey === ''
                        ? 'border-crimson ring-1 ring-crimson'
                        : 'border-rule hover:border-rule-strong'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden">
                      <PortraitFrame portraitKey="" name={draft.name || 'Герой'} className="w-full h-full" />
                    </div>
                    <p className="p-2 text-[11px] font-medium text-ink truncate">Монограмма</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingPhoto(true);
                    }}
                    onDragLeave={() => setIsDraggingPhoto(false)}
                    onDrop={handlePhotoDrop}
                    className={`text-left border transition-colors relative ${
                      draft.customPortrait
                        ? 'border-crimson ring-1 ring-crimson'
                        : isDraggingPhoto
                          ? 'border-crimson bg-crimson/10'
                          : 'border-dashed border-rule-strong hover:border-ink-muted'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden bg-[#23201D] flex flex-col items-center justify-center text-center">
                      {draft.customPortrait ? (
                        <img
                          src={draft.customPortrait}
                          alt="Своё фото героя"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="px-2 space-y-1.5 text-ink-muted">
                          <Upload className="w-5 h-5 mx-auto opacity-80" />
                          <span className="block text-[10px] leading-tight">
                            {isDraggingPhoto ? 'Отпустите файл' : 'Выбрать или перетащить'}
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="p-2 text-[11px] font-medium text-ink truncate">Своё фото</p>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: RACE */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h2 className="font-serif text-3xl font-bold text-ink">Раса и подраса</h2>
                  <p className="text-sm text-ink-muted mt-1">
                    Доступно {RACES.length} рас. Выбранная раса начисляет бонусы к характеристикам, скорость и черты.
                  </p>
                </div>
                <div className="relative shrink-0">
                  <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={raceQuery}
                    onChange={(e) => setRaceQuery(e.target.value)}
                    placeholder="Найти расу…"
                    aria-label="Поиск расы"
                    className="w-full sm:w-60 pl-9 pr-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[480px] overflow-y-auto pr-1">
                {filteredRaces.map((r) => {
                  const active = draft.raceId === r.id;
                  const bonusText = (Object.entries(r.bonuses) as [AbilityKey, number][])
                    .map(([k, v]) => `${ABILITIES.find((a) => a.key === k)?.short} +${v}`)
                    .join(', ');
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => applyRace(r.id)}
                      className={`p-3.5 text-left border transition-colors flex flex-col justify-between gap-2 ${
                        active
                          ? 'border-crimson bg-crimson-soft/40'
                          : 'border-rule bg-paper hover:border-rule-strong'
                      }`}
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-serif text-xl font-bold text-ink leading-tight">{r.name}</h3>
                          <span className="font-mono text-[11px] text-ink-muted tabular-nums shrink-0">{r.speed} фт.</span>
                        </div>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed">{r.description}</p>
                      </div>
                      <p className="font-mono text-[11px] font-medium text-crimson-text pt-1 tabular-nums">
                        {bonusText}
                      </p>
                    </button>
                  );
                })}
                {filteredRaces.length === 0 && (
                  <p className="col-span-full py-6 text-center text-sm text-ink-muted">
                    По запросу «{raceQuery}» раса не найдена.
                  </p>
                )}
              </div>

              {race.subraces && race.subraces.length > 0 && (
                <div className="pt-4 border-t border-rule space-y-3">
                  <h3 className="text-sm font-semibold text-ink">Подраса ({race.name})</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {race.subraces.map((sub) => {
                      const active = draft.subraceName === sub.name;
                      const bText = (Object.entries(sub.bonuses) as [AbilityKey, number][])
                        .map(([k, v]) => `${ABILITIES.find((a) => a.key === k)?.short} +${v}`)
                        .join(', ');
                      return (
                        <button
                          key={sub.name}
                          type="button"
                          onClick={() => applyRace(race.id, sub.name)}
                          className={`p-3.5 text-left border transition-colors ${
                            active ? 'border-crimson bg-crimson-soft/40' : 'border-rule bg-paper hover:border-rule-strong'
                          }`}
                        >
                          <p className="text-sm font-semibold text-ink">{sub.name}</p>
                          <p className="font-mono text-xs text-crimson-text mt-1 tabular-nums">{bText}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-rule space-y-2">
                <h3 className="text-sm font-semibold text-ink">Активные расовые черты</h3>
                <ul className="divide-y divide-rule">
                  {race.traits.map((t) => (
                    <li key={t.id} className="py-2.5 text-sm">
                      <span className="font-semibold text-ink">{t.name}.</span>{' '}
                      <span className="text-ink-muted">{t.description}</span>
                    </li>
                  ))}
                  {race.subraces
                    ?.find((s) => s.name === draft.subraceName)
                    ?.traits.map((t) => (
                      <li key={t.id} className="py-2.5 text-sm">
                        <span className="font-semibold text-ink">{t.name}.</span>{' '}
                        <span className="text-ink-muted">{t.description}</span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          )}

          {/* STEP 2: CLASS */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h2 className="font-serif text-3xl font-bold text-ink">Класс и архетип</h2>
                  <p className="text-sm text-ink-muted mt-1">
                    Определяет кость хитов, спасброски, владения, боевые приёмы и заклинания.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => applyClass(draft.classId, true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rule bg-paper text-xs font-medium text-ink hover:border-crimson hover:text-crimson-text transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Заполнить стартовый набор
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CLASSES.map((c) => {
                  const active = draft.classId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => applyClass(c.id, false)}
                      className={`p-4 text-left border transition-colors flex flex-col justify-between gap-2 ${
                        active ? 'border-crimson bg-crimson-soft/40' : 'border-rule bg-paper hover:border-rule-strong'
                      }`}
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-serif text-xl font-bold text-ink">{c.name}</h3>
                          <span className="font-mono text-xs text-crimson-text tabular-nums">d{c.hitDie}</span>
                        </div>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed">{c.description}</p>
                      </div>
                      <p className="text-[11px] text-ink-subtle pt-1 tabular-nums">
                        Спасброски: {c.savingThrows.map((k) => ABILITIES.find((a) => a.key === k)?.short).join(', ')}
                        {c.casterType && c.casterType !== 'none' ? ' · Магия' : ''}
                        {' · '}
                        {c.subclasses.length} подкл.
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="pt-5 border-t border-rule space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      Архетип / подкласс ({cls.name} — доступно {cls.subclasses.length})
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Выберите официальный подкласс из списка или оставьте без архетипа для 1–2 уровней.
                    </p>
                  </div>
                  <select
                    value={cls.subclasses.includes(draft.subclassName) ? draft.subclassName : ''}
                    onChange={(e) => {
                      const nextSub = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        subclassName: nextSub,
                        features: syncClassProgressionFeatures(
                          prev.features,
                          prev.classId,
                          nextSub,
                          prev.level,
                        ),
                      }));
                    }}
                    aria-label="Выбор подкласса из списка"
                    className="sm:w-64 px-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  >
                    <option value="">Без архетипа</option>
                    {cls.subclasses.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {cls.subclasses.map((sub) => {
                    const active = draft.subclassName === sub;
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          const nextSub = active ? '' : sub;
                          setDraft((prev) => ({
                            ...prev,
                            subclassName: nextSub,
                            features: syncClassProgressionFeatures(
                              prev.features,
                              prev.classId,
                              nextSub,
                              prev.level,
                            ),
                          }));
                        }}
                        className={`px-3.5 py-2.5 text-left text-xs font-medium border transition-colors ${
                          active
                            ? 'border-crimson bg-crimson-soft text-crimson-text'
                            : 'border-rule bg-paper text-ink-muted hover:text-ink hover:border-rule-strong'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 space-y-1 text-xs">
                  <p className="font-medium text-ink-muted">Владения класса</p>
                  <p className="text-ink">{cls.armorProficiencies}</p>
                  <p className="text-ink-muted">{cls.weaponProficiencies}</p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: ABILITIES */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-serif text-3xl font-bold text-ink">Характеристики</h2>
                <p className="text-sm text-ink-muted mt-1">
                  Калькулятор Point Buy с правилами Таши, пресетами и пользовательскими настройками, либо стандартный набор и бросок 4d6.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 bg-surface-muted border border-rule">
                  {(
                    [
                      { id: 'pointbuy', label: 'Покупка очков (Point Buy)' },
                      { id: 'standard', label: 'Стандартный набор' },
                      { id: 'manual', label: 'Вручную / 4d6' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setAbilityMethod(m.id)}
                      className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        draft.abilityMethod === m.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {draft.abilityMethod !== 'pointbuy' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={autoAssignStandard}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule bg-paper text-xs font-medium text-ink hover:border-crimson hover:text-crimson-text transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Под класс
                    </button>
                    <button
                      type="button"
                      onClick={roll4d6DropLowest}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule bg-paper text-xs font-medium text-ink hover:border-crimson hover:text-crimson-text transition-colors whitespace-nowrap"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      Бросить 4d6
                    </button>
                  </div>
                )}
              </div>

              {draft.abilityMethod === 'pointbuy' ? (
                <PointBuyPanel
                  baseAbilities={draft.baseAbilities}
                  racialBonuses={draft.racialBonuses}
                  race={race}
                  subraceName={draft.subraceName}
                  cls={cls}
                  onChangeBase={(nextBase) => setDraft((prev) => ({ ...prev, baseAbilities: nextBase }))}
                  onChangeRacialBonuses={(nextBonuses) => setDraft((prev) => ({ ...prev, racialBonuses: nextBonuses }))}
                  onSelectRace={(raceId, subraceName) => applyRace(raceId, subraceName)}
                  onNotify={flashNote}
                />
              ) : (
                <div className="divide-y divide-rule border border-rule">
                  {ABILITIES.map((ab) => {
                    const baseVal = draft.baseAbilities[ab.key];
                    const raceBonus = draft.racialBonuses[ab.key];
                    const total = getTotalAbilityScore(draft, ab.key);
                    const mod = getAbilityMod(total);
                    const isPrimary = cls.primaryAbilities.includes(ab.key);

                    return (
                      <div
                        key={ab.key}
                        className="p-4 bg-paper flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-serif text-xl font-bold text-ink">{ab.label}</span>
                            <span className="font-mono text-xs text-ink-subtle">{ab.short}</span>
                            {isPrimary && (
                              <span className="text-[11px] font-medium text-crimson-text">· основная</span>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted mt-0.5">{ab.desc}</p>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          {draft.abilityMethod === 'standard' ? (
                            <select
                              value={baseVal}
                              onChange={(e) => updateAbility(ab.key, parseInt(e.target.value, 10))}
                              aria-label={`Базовая характеристика ${ab.label}`}
                              className="px-3 py-2 border border-rule bg-surface font-mono text-sm text-ink tabular-nums"
                            >
                              {Array.from(new Set([...STANDARD_ARRAY, baseVal]))
                                .sort((a, b) => b - a)
                                .map((v) => (
                                  <option key={v} value={v}>
                                    {v}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <div className="flex items-center border border-rule bg-surface">
                              <button
                                type="button"
                                onClick={() => updateAbility(ab.key, baseVal - 1)}
                                className="w-9 h-9 text-base text-ink hover:bg-surface-muted transition-colors"
                                aria-label={`Уменьшить ${ab.label}`}
                              >
                                −
                              </button>
                              <span className="w-10 text-center font-mono text-sm font-semibold text-ink tabular-nums">
                                {baseVal}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateAbility(ab.key, baseVal + 1)}
                                className="w-9 h-9 text-base text-ink hover:bg-surface-muted transition-colors"
                                aria-label={`Увеличить ${ab.label}`}
                              >
                                +
                              </button>
                            </div>
                          )}

                          <div className="w-16 text-center">
                            <p className="text-[11px] text-ink-subtle">Раса</p>
                            <p className="font-mono text-xs text-ink-muted tabular-nums">
                              {raceBonus >= 0 ? `+${raceBonus}` : raceBonus}
                            </p>
                          </div>

                          <div className="w-14 text-right">
                            <p className="text-[11px] text-ink-subtle">Итог</p>
                            <p className="font-mono text-base font-bold text-ink tabular-nums">{total}</p>
                          </div>

                          <div className="w-12 h-11 border border-rule bg-surface flex items-center justify-center">
                            <span className="font-mono text-base font-semibold text-crimson-text tabular-nums">
                              {formatMod(mod)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* HP Max calculator */}
              <div className="pt-4 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-ink">Максимум хитов</h3>
                  <p className="text-xs text-ink-muted">
                    Кость хитов класса: d{cls.hitDie}, модификатор ТЕЛ: {formatMod(getAbilityMod(getTotalAbilityScore(draft, 'con')))}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={draft.hpMax}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(999, parseInt(e.target.value || '1', 10)));
                      setDraft({ ...draft, hpMax: val, hpCurrent: val });
                    }}
                    className="w-24 px-3 py-2 border border-rule bg-paper font-mono text-sm font-semibold text-ink tabular-nums text-center"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = suggestHpMax(
                        draft.classId,
                        draft.level,
                        getTotalAbilityScore(draft, 'con'),
                        isHillDwarf,
                      );
                      setDraft({ ...draft, hpMax: val, hpCurrent: val });
                      flashNote(`Хиты пересчитаны по среднему правилу: ${val}`);
                    }}
                    className="px-3.5 py-2 border border-rule bg-paper text-xs font-medium text-ink hover:border-crimson hover:text-crimson-text transition-colors whitespace-nowrap"
                  >
                    Посчитать по уровню
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: BACKGROUND & SKILLS */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h2 className="font-serif text-3xl font-bold text-ink">Предыстория и навыки</h2>
                  <p className="text-sm text-ink-muted mt-1">
                    Доступно {BACKGROUNDS.length} предысторий. Классу «{cls.name}» рекомендуется {cls.skillChoicesCount} навыков + 2 от предыстории.
                  </p>
                </div>
                <div className="relative shrink-0">
                  <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={bgQuery}
                    onChange={(e) => setBgQuery(e.target.value)}
                    placeholder="Найти предысторию…"
                    aria-label="Поиск предыстории"
                    className="w-full sm:w-64 pl-9 pr-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                {filteredBackgrounds.map((b) => {
                  const active = draft.backgroundId === b.id;
                  const source = b.gear[0]?.notes;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => applyBackground(b.id)}
                      className={`p-3.5 text-left border transition-colors flex flex-col justify-between gap-1.5 ${
                        active ? 'border-crimson bg-crimson-soft/40' : 'border-rule bg-paper hover:border-rule-strong'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="font-serif text-lg font-bold text-ink leading-tight">{b.name}</p>
                        {source && (
                          <span className="font-mono text-[10px] text-ink-subtle shrink-0">{source}</span>
                        )}
                      </div>
                      <p className="text-[11px] text-ink-muted leading-snug">
                        {b.skills.map((sid) => SKILLS.find((s) => s.id === sid)?.name).join(', ')}
                      </p>
                    </button>
                  );
                })}
                {filteredBackgrounds.length === 0 && (
                  <p className="col-span-full py-6 text-center text-sm text-ink-muted">
                    По запросу «{bgQuery}» предыстория не найдена.
                  </p>
                )}
              </div>

              <div className="p-4 border border-rule bg-paper text-sm space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-ink">{bg.feature.name} ({bg.name})</p>
                  <span className="font-mono text-xs text-crimson-text tabular-nums">{bg.gold} зм</span>
                </div>
                <p className="text-ink-muted">{bg.feature.description}</p>
                <p className="text-xs text-ink-subtle pt-1">
                  Инструменты: <span className="text-ink-muted">{bg.tools}</span>
                  {bg.extraLanguages > 0 && (
                    <>
                      {' · '}Доп. языки: <span className="text-ink-muted">+{bg.extraLanguages} на выбор</span>
                    </>
                  )}
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">Навыки (выбрано: {draft.skillProficiencies.length})</h3>
                  <span className="text-xs text-ink-subtle">Вл. = +бонус мастерства · Комп. = ×2</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 divide-y divide-rule border-t border-b border-rule">
                  {SKILLS.map((sk) => {
                    const isProf = draft.skillProficiencies.includes(sk.id);
                    const isExp = draft.skillExpertise.includes(sk.id);
                    const isRecommended = cls.skillChoices.includes(sk.id) || bg.skills.includes(sk.id);
                    const bonus = computeSkillBonus(draft, sk.id);

                    return (
                      <div key={sk.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleSkill(sk.id)}
                            className={`w-4 h-4 border flex items-center justify-center shrink-0 transition-colors ${
                              isProf ? 'bg-crimson border-crimson text-white' : 'border-rule-strong bg-surface'
                            }`}
                            aria-label={`Владение навыком ${sk.name}`}
                          >
                            {isProf && <Check className="w-3 h-3" />}
                          </button>
                          <span className={`truncate ${isProf ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                            {sk.name}
                          </span>
                          <span className="font-mono text-[11px] text-ink-subtle shrink-0">
                            {ABILITIES.find((a) => a.key === sk.ability)?.short}
                          </span>
                          {isRecommended && !isProf && (
                            <span className="text-[10px] text-crimson-text shrink-0">рек.</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleExpertise(sk.id)}
                            className={`text-[11px] px-1.5 py-0.5 border transition-colors ${
                              isExp
                                ? 'border-brass bg-brass-soft text-brass font-medium'
                                : 'border-transparent text-ink-subtle hover:border-rule hover:text-ink'
                            }`}
                            title="Компетентность (удвоенный бонус мастерства)"
                          >
                            ×2
                          </button>
                          <span className="font-mono text-sm font-semibold w-8 text-right text-ink tabular-nums">
                            {formatMod(bonus)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Языки (через запятую)</span>
                  <input
                    type="text"
                    value={draft.languages.join(', ')}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        languages: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .slice(0, 20),
                      })
                    }
                    className="w-full px-3.5 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Инструменты и прочие владения</span>
                  <input
                    type="text"
                    maxLength={1000}
                    value={draft.otherProficiencies}
                    onChange={(e) => setDraft({ ...draft, otherProficiencies: e.target.value })}
                    className="w-full px-3.5 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </label>
              </div>
            </div>
          )}

          {/* STEP 5: STORY & EQUIPMENT */}
          {step === 5 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-serif text-3xl font-bold text-ink">Экипировка и история</h2>
                <p className="text-sm text-ink-muted mt-1">
                  Настройте стартовую броню для авторасчёта КД и заполните детали характера персонажа.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 border border-rule bg-paper">
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-ink-muted">Надетый доспех</span>
                  <select
                    value={draft.equippedArmorId}
                    onChange={(e) => setDraft({ ...draft, equippedArmorId: e.target.value })}
                    className="w-full px-3 py-2 border border-rule bg-surface text-sm text-ink focus:outline-none focus:border-crimson"
                  >
                    {ARMORS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (база {a.baseAc}{a.maxDex === null ? ' + ЛОВ' : a.maxDex > 0 ? ` + ЛОВ макс.${a.maxDex}` : ''})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-col justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, shieldEquipped: !draft.shieldEquipped })}
                    className={`inline-flex items-center justify-center gap-2 px-3 py-2 border text-sm font-medium transition-colors ${
                      draft.shieldEquipped
                        ? 'border-crimson bg-crimson-soft text-crimson-text'
                        : 'border-rule bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                    Щит (+2 КД): {draft.shieldEquipped ? 'Да' : 'Нет'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Черты характера</span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={draft.traits}
                    onChange={(e) => setDraft({ ...draft, traits: e.target.value })}
                    className="w-full px-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Идеалы</span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={draft.ideals}
                    onChange={(e) => setDraft({ ...draft, ideals: e.target.value })}
                    className="w-full px-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Привязанности</span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={draft.bonds}
                    onChange={(e) => setDraft({ ...draft, bonds: e.target.value })}
                    className="w-full px-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-ink-muted">Слабости</span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={draft.flaws}
                    onChange={(e) => setDraft({ ...draft, flaws: e.target.value })}
                    className="w-full px-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-ink-muted">Внешность</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={draft.appearance}
                  onChange={(e) => setDraft({ ...draft, appearance: e.target.value })}
                  className="w-full px-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-ink-muted">Предыстория и биография</span>
                <textarea
                  rows={4}
                  maxLength={4000}
                  value={draft.backstory}
                  onChange={(e) => setDraft({ ...draft, backstory: e.target.value })}
                  className="w-full px-3 py-2 border border-rule bg-paper text-sm text-ink focus:outline-none focus:border-crimson"
                />
              </label>
            </div>
          )}

          {/* Footer step navigation */}
          <div className="pt-6 border-t border-rule flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-rule text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-40 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Назад
            </button>

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#EFECE6] text-[#141210] text-sm font-semibold hover:bg-white transition-colors"
              >
                Далее
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-crimson text-white text-sm font-medium hover:bg-crimson-hover transition-colors"
              >
                <Check className="w-4 h-4" />
                Сохранить и открыть лист
              </button>
            )}
          </div>
        </div>

        {/* Right Live Preview Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 border border-rule bg-surface overflow-hidden">
          <div className="aspect-[4/3] w-full bg-[#23201D]">
            <PortraitFrame
              portraitKey={draft.portraitKey}
              customSrc={draft.customPortrait}
              name={draft.name || 'Новый герой'}
              fallbackLabel={cls.name}
              className="w-full h-full"
            />
          </div>

          <div className="p-6 space-y-5">
            <div>
              <p className="text-xs text-ink-muted">
                {race.name}
                {draft.subraceName ? ` (${draft.subraceName})` : ''} · {cls.name} ·{' '}
                <span className="font-mono tabular-nums">{draft.level} ур.</span>
              </p>
              <h3 className="font-serif text-3xl font-bold text-ink mt-1 leading-tight">
                {draft.name.trim() || 'Новый герой'}
              </h3>
              {draft.subclassName && <p className="text-xs text-ink-subtle mt-0.5">{draft.subclassName}</p>}
            </div>

            <dl className="grid grid-cols-3 gap-3 py-3 border-y border-rule text-center">
              <div>
                <dt className="text-[11px] text-ink-subtle">КД</dt>
                <dd className="font-mono text-xl font-bold text-ink tabular-nums">{ac}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-ink-subtle">Хиты</dt>
                <dd className="font-mono text-xl font-bold text-crimson-text tabular-nums">{draft.hpMax}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-ink-subtle">Иниц.</dt>
                <dd className="font-mono text-xl font-bold text-ink tabular-nums">{formatMod(init)}</dd>
              </div>
            </dl>

            <div className="grid grid-cols-3 gap-2">
              {ABILITIES.map((ab) => {
                const score = getTotalAbilityScore(draft, ab.key);
                const mod = getAbilityMod(score);
                return (
                  <div key={ab.key} className="py-2 border border-rule bg-paper text-center">
                    <p className="font-mono text-[10px] text-ink-subtle">{ab.short}</p>
                    <p className="font-mono text-base font-bold text-ink tabular-nums">{formatMod(mod)}</p>
                    <p className="font-mono text-[11px] text-ink-muted tabular-nums">{score}</p>
                  </div>
                );
              })}
            </div>

            <dl className="space-y-1.5 text-xs pt-1">
              <div className="flex justify-between">
                <dt className="text-ink-muted">Бонус мастерства</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">+{pb}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-muted">Скорость</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">{draft.speed} фт.</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-muted">Пасс. внимательность</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">{passive}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-muted">Предыстория</dt>
                <dd className="font-medium text-ink">{bg.name}</dd>
              </div>
              {spellStats.ability && (
                <div className="flex justify-between">
                  <dt className="text-ink-muted">СЛ спасброска магии</dt>
                  <dd className="font-mono font-semibold text-crimson-text tabular-nums">
                    {spellStats.dc} (атака {formatMod(spellStats.attackBonus)})
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
