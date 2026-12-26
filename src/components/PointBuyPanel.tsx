import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { ABILITIES, RACES } from '../data/dnd5e';
import {
  DEFAULT_POINT_BUY_RULES,
  EXTENDED_POINT_BUY_COST,
  formatMod,
  getAbilityMod,
  getPointBuySpent,
  getScorePointCost,
  POINT_BUY_PRESETS,
  PointBuyPreset,
  PointBuyRules,
} from '../lib/dndCalc';
import { AbilitiesMap, AbilityKey, ClassDef, RaceDef } from '../types/dnd';

type BonusMode = 'race' | 'tasha21' | 'tasha111' | 'custom';

interface PointBuyPanelProps {
  baseAbilities: AbilitiesMap;
  racialBonuses: AbilitiesMap;
  race: RaceDef;
  subraceName: string;
  cls: ClassDef;
  onChangeBase: (next: AbilitiesMap) => void;
  onChangeRacialBonuses: (next: AbilitiesMap) => void;
  onSelectRace: (raceId: string, subraceName?: string) => void;
  onNotify: (msg: string) => void;
}

const RULES_STORAGE_KEY = 'dnd_point_buy_rules_v1';

function loadSavedRules(): PointBuyRules {
  try {
    const raw = window.localStorage.getItem(RULES_STORAGE_KEY);
    if (!raw) return DEFAULT_POINT_BUY_RULES;
    const parsed = JSON.parse(raw) as Partial<PointBuyRules>;
    const minScore = Math.max(3, Math.min(15, Math.round(Number(parsed.minScore ?? 8))));
    const maxScore = Math.max(minScore, Math.min(18, Math.round(Number(parsed.maxScore ?? 15))));
    const budget = Math.max(0, Math.min(100, Math.round(Number(parsed.budget ?? 27))));
    const costs: Record<number, number> = { ...EXTENDED_POINT_BUY_COST };
    if (parsed.costs && typeof parsed.costs === 'object') {
      for (let s = 3; s <= 18; s += 1) {
        const val = parsed.costs[s];
        if (typeof val === 'number' && Number.isFinite(val)) {
          costs[s] = Math.max(-20, Math.min(50, Math.round(val)));
        }
      }
    }
    return {
      budget,
      minScore,
      maxScore,
      costs,
      allowOverBudget: Boolean(parsed.allowOverBudget),
    };
  } catch {
    return DEFAULT_POINT_BUY_RULES;
  }
}

function getDefaultRaceBonuses(race: RaceDef, subraceName: string): AbilitiesMap {
  const bonuses: AbilitiesMap = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  (Object.keys(race.bonuses) as AbilityKey[]).forEach((k) => {
    bonuses[k] += race.bonuses[k] ?? 0;
  });
  const sub = race.subraces?.find((s) => s.name === subraceName);
  if (sub) {
    (Object.keys(sub.bonuses) as AbilityKey[]).forEach((k) => {
      bonuses[k] += sub.bonuses[k] ?? 0;
    });
  }
  return bonuses;
}

function inferBonusMode(current: AbilitiesMap, raceDefault: AbilitiesMap): BonusMode {
  const keys = ABILITIES.map((a) => a.key);
  const matchesRace = keys.every((k) => current[k] === raceDefault[k]);
  if (matchesRace) return 'race';

  const vals = keys.map((k) => current[k]).sort((a, b) => b - a);
  if (vals[0] === 2 && vals[1] === 1 && vals.slice(2).every((v) => v === 0)) return 'tasha21';
  if (vals[0] === 1 && vals[1] === 1 && vals[2] === 1 && vals.slice(3).every((v) => v === 0)) return 'tasha111';
  return 'custom';
}

function getPreferredAbilityOrder(cls: ClassDef): AbilityKey[] {
  const order: AbilityKey[] = [];
  cls.primaryAbilities.forEach((p) => {
    if (!order.includes(p)) order.push(p);
  });
  (['con', 'dex', 'wis', 'cha', 'int', 'str'] as AbilityKey[]).forEach((k) => {
    if (!order.includes(k)) order.push(k);
  });
  return order;
}

export function PointBuyPanel({
  baseAbilities,
  racialBonuses,
  race,
  subraceName,
  cls,
  onChangeBase,
  onChangeRacialBonuses,
  onSelectRace,
  onNotify,
}: PointBuyPanelProps) {
  const [rules, setRules] = useState<PointBuyRules>(loadSavedRules);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const raceDefaultBonuses = useMemo(() => getDefaultRaceBonuses(race, subraceName), [race, subraceName]);
  const [bonusMode, setBonusMode] = useState<BonusMode>(() => inferBonusMode(racialBonuses, raceDefaultBonuses));

  useEffect(() => {
    try {
      window.localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [rules]);

  // Keep local bonus mode aligned when user switches race outside or resets bonuses
  useEffect(() => {
    const keys = ABILITIES.map((a) => a.key);
    if (bonusMode === 'race' && !keys.every((k) => racialBonuses[k] === raceDefaultBonuses[k])) {
      setBonusMode(inferBonusMode(racialBonuses, raceDefaultBonuses));
    }
  }, [bonusMode, raceDefaultBonuses, racialBonuses]);

  const spent = getPointBuySpent(baseAbilities, rules.costs);
  const remaining = rules.budget - spent;
  const pct = rules.budget > 0 ? Math.min(100, Math.max(0, (spent / rules.budget) * 100)) : 0;

  const scoreRange = useMemo(() => {
    const arr: number[] = [];
    for (let s = rules.minScore; s <= rules.maxScore; s += 1) {
      arr.push(s);
    }
    return arr;
  }, [rules.minScore, rules.maxScore]);

  const totalAssignedBonus = ABILITIES.reduce((sum, a) => sum + (racialBonuses[a.key] ?? 0), 0);

  const tasha2Key = useMemo(() => ABILITIES.find((a) => racialBonuses[a.key] === 2)?.key ?? cls.primaryAbilities[0] ?? 'str', [racialBonuses, cls.primaryAbilities]);
  const tasha1Key = useMemo(
    () =>
      ABILITIES.find((a) => a.key !== tasha2Key && racialBonuses[a.key] === 1)?.key ??
      getPreferredAbilityOrder(cls).find((k) => k !== tasha2Key) ??
      'con',
    [racialBonuses, tasha2Key, cls],
  );
  const tashaTripleKeys = useMemo(() => {
    const active = ABILITIES.filter((a) => racialBonuses[a.key] === 1).map((a) => a.key);
    if (active.length === 3) return active;
    return getPreferredAbilityOrder(cls).slice(0, 3);
  }, [racialBonuses, cls]);

  const setAbilityScore = (key: AbilityKey, nextVal: number) => {
    const clamped = Math.max(rules.minScore, Math.min(rules.maxScore, nextVal));
    if (clamped === baseAbilities[key]) return;
    const candidate = { ...baseAbilities, [key]: clamped };
    const nextSpent = getPointBuySpent(candidate, rules.costs);
    if (!rules.allowOverBudget && nextSpent > rules.budget && nextSpent > spent) {
      return;
    }
    onChangeBase(candidate);
  };

  const resetScoresToMin = () => {
    const s = rules.minScore;
    onChangeBase({ str: s, dex: s, con: s, int: s, wis: s, cha: s });
    onNotify(`Все базовые характеристики сброшены до ${s}`);
  };

  const applyPreset = (preset: PointBuyPreset) => {
    const order = getPreferredAbilityOrder(cls);
    const nextBase: AbilitiesMap = { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 };
    order.forEach((key, idx) => {
      const val = preset.scores[idx] ?? rules.minScore;
      nextBase[key] = Math.max(rules.minScore, Math.min(rules.maxScore, val));
    });
    const nextSpent = getPointBuySpent(nextBase, rules.costs);
    if (!rules.allowOverBudget && nextSpent > rules.budget) {
      onNotify(`Пресет требует ${nextSpent} оч. при бюджете ${rules.budget}`);
      return;
    }
    onChangeBase(nextBase);
    onNotify(`Применён расклад ${preset.label} под класс «${cls.name}»`);
  };

  const handleBonusModeChange = (mode: BonusMode) => {
    setBonusMode(mode);
    if (mode === 'race') {
      onChangeRacialBonuses({ ...raceDefaultBonuses });
      onNotify(`Возвращены стандартные бонусы расы «${race.name}»`);
    } else if (mode === 'tasha21') {
      const order = getPreferredAbilityOrder(cls);
      const first = order[0];
      const second = order[1] === first ? order[2] : order[1];
      const next: AbilitiesMap = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
      next[first] = 2;
      next[second] = 1;
      onChangeRacialBonuses(next);
    } else if (mode === 'tasha111') {
      const order = getPreferredAbilityOrder(cls).slice(0, 3);
      const next: AbilitiesMap = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
      order.forEach((k) => {
        next[k] = 1;
      });
      onChangeRacialBonuses(next);
    }
  };

  const setTasha21 = (plus2: AbilityKey, plus1: AbilityKey) => {
    const resolvedPlus1 = plus1 === plus2 ? (ABILITIES.find((a) => a.key !== plus2)?.key ?? 'con') : plus1;
    const next: AbilitiesMap = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    next[plus2] = 2;
    next[resolvedPlus1] = 1;
    onChangeRacialBonuses(next);
  };

  const toggleTashaTriple = (key: AbilityKey) => {
    const has = racialBonuses[key] === 1;
    const active = ABILITIES.filter((a) => racialBonuses[a.key] === 1).map((a) => a.key);
    let nextKeys: AbilityKey[];
    if (has) {
      nextKeys = active.filter((k) => k !== key);
    } else if (active.length < 3) {
      nextKeys = [...active, key];
    } else {
      nextKeys = [...active.slice(1), key];
    }
    const next: AbilitiesMap = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    nextKeys.forEach((k) => {
      next[k] = 1;
    });
    onChangeRacialBonuses(next);
  };

  const adjustCustomBonus = (key: AbilityKey, delta: number) => {
    const nextVal = Math.max(-5, Math.min(10, (racialBonuses[key] ?? 0) + delta));
    onChangeRacialBonuses({ ...racialBonuses, [key]: nextVal });
  };

  const updateRules = (patch: Partial<PointBuyRules>) => {
    setRules((prev) => {
      const nextMin = Math.max(3, Math.min(15, patch.minScore ?? prev.minScore));
      const nextMax = Math.max(nextMin, Math.min(18, patch.maxScore ?? prev.maxScore));
      const nextBudget = Math.max(0, Math.min(100, patch.budget ?? prev.budget));
      return {
        ...prev,
        ...patch,
        minScore: nextMin,
        maxScore: nextMax,
        budget: nextBudget,
      };
    });
  };

  const updateCostForScore = (score: number, value: number) => {
    const clamped = Math.max(-20, Math.min(50, Math.round(value)));
    setRules((prev) => ({
      ...prev,
      costs: { ...prev.costs, [score]: clamped },
    }));
  };

  const resetRulesToPHB = () => {
    setRules({
      budget: DEFAULT_POINT_BUY_RULES.budget,
      minScore: DEFAULT_POINT_BUY_RULES.minScore,
      maxScore: DEFAULT_POINT_BUY_RULES.maxScore,
      costs: { ...EXTENDED_POINT_BUY_COST },
      allowOverBudget: false,
    });
    onNotify('Восстановлены стандартные правила PHB (27 очков, диапазон 8–15)');
  };

  const copySummary = async () => {
    const lines = ABILITIES.map((a) => {
      const base = baseAbilities[a.key];
      const bonus = racialBonuses[a.key];
      const total = base + bonus;
      const mod = formatMod(getAbilityMod(total));
      const cost = getScorePointCost(base, rules.costs);
      const bonusStr = bonus === 0 ? '' : bonus > 0 ? ` +${bonus}` : ` ${bonus}`;
      return `${a.short}: ${base}${bonusStr} = ${total} (${mod}) [${cost} оч.]`;
    });
    const text = [
      `Point Buy — ${race.name}${subraceName ? ` (${subraceName})` : ''} · ${cls.name}`,
      ...lines,
      `Потрачено: ${spent} / ${rules.budget} оч. (осталось ${remaining})`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify('Расклад характеристик скопирован в буфер обмена');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Не удалось скопировать автоматически');
    }
  };

  const isCustomRulesActive =
    rules.budget !== DEFAULT_POINT_BUY_RULES.budget ||
    rules.minScore !== DEFAULT_POINT_BUY_RULES.minScore ||
    rules.maxScore !== DEFAULT_POINT_BUY_RULES.maxScore ||
    rules.allowOverBudget ||
    scoreRange.some((s) => rules.costs[s] !== EXTENDED_POINT_BUY_COST[s]);

  return (
    <div className="space-y-5">
      {/* Points budget banner */}
      <div className="p-4 border border-rule bg-paper space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-6 flex-wrap">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-ink-subtle">Осталось очков</p>
              <p
                className={`font-mono text-3xl font-bold tabular-nums leading-tight ${
                  remaining < 0 ? 'text-crimson-text' : remaining === 0 ? 'text-forest-text' : 'text-ink'
                }`}
              >
                {remaining}
                <span className="text-base font-normal text-ink-muted"> / {rules.budget}</span>
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-ink-subtle">Потрачено</p>
              <p className="font-mono text-lg font-semibold text-ink tabular-nums">{spent}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-ink-subtle">Диапазон базы</p>
              <p className="font-mono text-lg font-semibold text-ink tabular-nums">
                {rules.minScore}–{rules.maxScore}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetScoresToMin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule bg-surface text-xs font-medium text-ink hover:border-crimson hover:text-crimson-text transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Сбросить
            </button>
            <button
              type="button"
              onClick={copySummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule bg-surface text-xs font-medium text-ink hover:border-crimson hover:text-crimson-text transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-forest-text" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Скопировано' : 'Скопировать'}
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-medium transition-colors whitespace-nowrap ${
                rulesOpen || isCustomRulesActive
                  ? 'border-crimson bg-crimson-soft text-crimson-text'
                  : 'border-rule bg-surface text-ink hover:border-rule-strong'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Правила{isCustomRulesActive ? ' *' : ''}
            </button>
          </div>
        </div>

        {/* Budget progress bar */}
        <div className="space-y-1">
          <div className="h-1.5 w-full bg-surface-muted overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                remaining < 0 ? 'bg-crimson' : remaining === 0 ? 'bg-forest' : 'bg-[#EFECE6]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className={remaining < 0 ? 'text-crimson-text' : remaining === 0 ? 'text-forest-text' : 'text-ink-muted'}>
              {remaining < 0
                ? `Превышение бюджета на ${Math.abs(remaining)} оч.`
                : remaining === 0
                  ? 'Все доступные очки распределены'
                  : `Можно потратить ещё ${remaining} оч.`}
            </span>
            <span className="font-mono text-ink-subtle tabular-nums">{Math.round(pct)}%</span>
          </div>
        </div>
      </div>

      {/* Collapsible custom homebrew rules */}
      {rulesOpen && (
        <div className="p-4 border border-crimson/40 bg-paper space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">Пользовательские правила закупки (Homebrew)</h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Настройки сохраняются локально в браузере и позволяют задать правила вашего мастера.
              </p>
            </div>
            <button
              type="button"
              onClick={resetRulesToPHB}
              className="px-3 py-1.5 border border-rule bg-surface text-xs font-medium text-ink hover:border-crimson hover:text-crimson-text transition-colors whitespace-nowrap"
            >
              Сбросить к PHB (27)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] text-ink-muted">Доступно очков</span>
              <input
                type="number"
                min={0}
                max={100}
                value={rules.budget}
                onChange={(e) => updateRules({ budget: parseInt(e.target.value || '0', 10) })}
                className="w-full px-3 py-1.5 border border-rule bg-surface font-mono text-sm text-ink tabular-nums focus:outline-none focus:border-crimson"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-ink-muted">Мин. значение</span>
              <input
                type="number"
                min={3}
                max={15}
                value={rules.minScore}
                onChange={(e) => updateRules({ minScore: parseInt(e.target.value || '8', 10) })}
                className="w-full px-3 py-1.5 border border-rule bg-surface font-mono text-sm text-ink tabular-nums focus:outline-none focus:border-crimson"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-ink-muted">Макс. значение</span>
              <input
                type="number"
                min={8}
                max={18}
                value={rules.maxScore}
                onChange={(e) => updateRules({ maxScore: parseInt(e.target.value || '15', 10) })}
                className="w-full px-3 py-1.5 border border-rule bg-surface font-mono text-sm text-ink tabular-nums focus:outline-none focus:border-crimson"
              />
            </label>

            <div className="flex items-end">
              <label className="flex items-center gap-2 py-2 text-xs text-ink cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rules.allowOverBudget}
                  onChange={(e) => updateRules({ allowOverBudget: e.target.checked })}
                  className="accent-[#A83439] w-4 h-4"
                />
                Разрешить перерасход
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-medium text-ink-muted">Редактируемая стоимость значений</p>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {scoreRange.map((s) => (
                <label key={s} className="block border border-rule bg-surface p-2 text-center space-y-1">
                  <span className="block font-mono text-xs font-semibold text-ink tabular-nums">{s}</span>
                  <input
                    type="number"
                    min={-20}
                    max={50}
                    value={getScorePointCost(s, rules.costs)}
                    onChange={(e) => updateCostForScore(s, parseInt(e.target.value || '0', 10))}
                    aria-label={`Стоимость значения ${s}`}
                    className="w-full px-1 py-1 border border-rule bg-paper font-mono text-xs text-center text-crimson-text tabular-nums focus:outline-none focus:border-crimson"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Race + Tasha bonus mode selector */}
      <div className="p-4 border border-rule bg-paper space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-medium text-ink-muted">Раса:</span>
            <select
              value={race.id}
              onChange={(e) => {
                onSelectRace(e.target.value);
                setBonusMode('race');
              }}
              aria-label="Выбор расы для расчёта бонусов"
              className="px-2.5 py-1.5 border border-rule bg-surface text-xs text-ink focus:outline-none focus:border-crimson"
            >
              {RACES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            {race.subraces && race.subraces.length > 0 && (
              <select
                value={subraceName}
                onChange={(e) => {
                  onSelectRace(race.id, e.target.value);
                  setBonusMode('race');
                }}
                aria-label="Выбор подрасы для расчёта бонусов"
                className="px-2.5 py-1.5 border border-rule bg-surface text-xs text-ink focus:outline-none focus:border-crimson"
              >
                {race.subraces.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
            Сумма бонусов: {totalAssignedBonus >= 0 ? `+${totalAssignedBonus}` : totalAssignedBonus}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'race', label: 'По расе' },
              { id: 'tasha21', label: 'Таша (+2 / +1)' },
              { id: 'tasha111', label: 'Таша (+1 / +1 / +1)' },
              { id: 'custom', label: 'Свои / Черта' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleBonusModeChange(m.id)}
              className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap ${
                bonusMode === m.id
                  ? 'border-crimson bg-crimson-soft text-crimson-text'
                  : 'border-rule bg-surface text-ink-muted hover:text-ink hover:border-rule-strong'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {bonusMode === 'tasha21' && (
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
            <label className="flex items-center gap-2">
              <span className="font-mono text-crimson-text font-semibold">+2</span>
              <select
                value={tasha2Key}
                onChange={(e) => setTasha21(e.target.value as AbilityKey, tasha1Key)}
                className="px-2.5 py-1.5 border border-rule bg-surface text-ink focus:outline-none focus:border-crimson"
              >
                {ABILITIES.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label} ({a.short})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="font-mono text-forest-text font-semibold">+1</span>
              <select
                value={tasha1Key}
                onChange={(e) => setTasha21(tasha2Key, e.target.value as AbilityKey)}
                className="px-2.5 py-1.5 border border-rule bg-surface text-ink focus:outline-none focus:border-crimson"
              >
                {ABILITIES.filter((a) => a.key !== tasha2Key).map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label} ({a.short})
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {bonusMode === 'tasha111' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-ink-muted mr-1">Выберите 3 характеристики (+1):</span>
            {ABILITIES.map((a) => {
              const active = racialBonuses[a.key] === 1;
              return (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => toggleTashaTriple(a.key)}
                  className={`px-2.5 py-1 text-xs font-mono border transition-colors ${
                    active
                      ? 'border-forest bg-forest-soft text-forest-text font-semibold'
                      : 'border-rule bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {a.short} {active ? '+1' : ''}
                </button>
              );
            })}
            <span className="text-[11px] text-ink-subtle ml-auto font-mono tabular-nums">
              {tashaTripleKeys.length}/3
            </span>
          </div>
        )}
      </div>

      {/* Main 6-Ability Point Buy table */}
      <div className="border border-rule overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-[600px]">
          <thead>
            <tr className="bg-surface-muted border-b border-rule text-[11px] uppercase tracking-wider text-ink-subtle">
              <th className="py-2.5 px-4 text-left font-medium">Характеристика</th>
              <th className="py-2.5 px-3 text-center font-medium">База</th>
              <th className="py-2.5 px-3 text-center font-medium">Бонус</th>
              <th className="py-2.5 px-3 text-center font-medium">Итого</th>
              <th className="py-2.5 px-3 text-center font-medium">Мод.</th>
              <th className="py-2.5 px-4 text-right font-medium">Стоимость</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule bg-paper">
            {ABILITIES.map((ab) => {
              const baseVal = baseAbilities[ab.key];
              const bonusVal = racialBonuses[ab.key] ?? 0;
              const total = baseVal + bonusVal;
              const mod = getAbilityMod(total);
              const cost = getScorePointCost(baseVal, rules.costs);
              const isPrimary = cls.primaryAbilities.includes(ab.key);

              const canDec = baseVal > rules.minScore;
              const decDelta = canDec ? getScorePointCost(baseVal - 1, rules.costs) - cost : 0;

              const canIncScore = baseVal < rules.maxScore;
              const incDelta = canIncScore ? getScorePointCost(baseVal + 1, rules.costs) - cost : 0;
              const canInc =
                canIncScore && (rules.allowOverBudget || spent + incDelta <= rules.budget || incDelta <= 0);

              return (
                <tr key={ab.key} className="hover:bg-surface/40 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-serif text-lg font-bold text-ink">{ab.label}</span>
                      <span className="font-mono text-[11px] text-ink-subtle">{ab.short}</span>
                      {isPrimary && (
                        <span className="text-[11px] font-medium text-crimson-text">· основная</span>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted leading-snug">{ab.desc}</p>
                  </td>

                  <td className="py-3 px-3">
                    <div className="flex items-center justify-center">
                      <div className="inline-flex items-center border border-rule bg-surface">
                        <button
                          type="button"
                          onClick={() => setAbilityScore(ab.key, baseVal - 1)}
                          disabled={!canDec}
                          title={canDec ? `Уменьшить (${decDelta <= 0 ? decDelta : `+${decDelta}`} оч.)` : 'Достигнут минимум'}
                          aria-label={`Уменьшить ${ab.label}`}
                          className="w-8 h-9 text-base text-ink hover:bg-surface-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        >
                          −
                        </button>
                        <select
                          value={scoreRange.includes(baseVal) ? baseVal : rules.minScore}
                          onChange={(e) => setAbilityScore(ab.key, parseInt(e.target.value, 10))}
                          aria-label={`Выбрать базовое значение ${ab.label}`}
                          className="h-9 px-2 bg-surface font-mono text-sm font-semibold text-ink text-center tabular-nums focus:outline-none cursor-pointer"
                        >
                          {scoreRange.map((s) => {
                            const sCost = getScorePointCost(s, rules.costs);
                            const delta = sCost - cost;
                            const tooExpensive =
                              !rules.allowOverBudget && s !== baseVal && spent + delta > rules.budget && delta > 0;
                            return (
                              <option key={s} value={s} disabled={tooExpensive}>
                                {s}
                              </option>
                            );
                          })}
                        </select>
                        <button
                          type="button"
                          onClick={() => setAbilityScore(ab.key, baseVal + 1)}
                          disabled={!canInc}
                          title={
                            canInc
                              ? `Увеличить (+${incDelta} оч.)`
                              : canIncScore
                                ? `Недостаточно очков (нужно ${incDelta} оч.)`
                                : 'Достигнут максимум'
                          }
                          aria-label={`Увеличить ${ab.label}`}
                          className="w-8 h-9 text-base text-ink hover:bg-surface-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-3 text-center">
                    {bonusMode === 'custom' ? (
                      <div className="inline-flex items-center border border-rule bg-surface">
                        <button
                          type="button"
                          onClick={() => adjustCustomBonus(ab.key, -1)}
                          disabled={bonusVal <= -5}
                          aria-label={`Уменьшить бонус ${ab.label}`}
                          className="w-6 h-8 text-xs text-ink hover:bg-surface-muted disabled:opacity-30 transition-colors"
                        >
                          −
                        </button>
                        <span
                          className={`w-8 text-center font-mono text-xs font-semibold tabular-nums ${
                            bonusVal > 0 ? 'text-forest-text' : bonusVal < 0 ? 'text-crimson-text' : 'text-ink-subtle'
                          }`}
                        >
                          {bonusVal > 0 ? `+${bonusVal}` : bonusVal}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustCustomBonus(ab.key, 1)}
                          disabled={bonusVal >= 10}
                          aria-label={`Увеличить бонус ${ab.label}`}
                          className="w-6 h-8 text-xs text-ink hover:bg-surface-muted disabled:opacity-30 transition-colors"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          bonusVal > 0 ? 'text-forest-text' : bonusVal < 0 ? 'text-crimson-text' : 'text-ink-subtle'
                        }`}
                      >
                        {bonusVal > 0 ? `+${bonusVal}` : bonusVal === 0 ? '—' : bonusVal}
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-3 text-center">
                    <span className="font-mono text-base font-bold text-ink tabular-nums">{total}</span>
                  </td>

                  <td className="py-3 px-3 text-center">
                    <span className="inline-flex items-center justify-center w-11 h-9 border border-rule bg-surface font-mono text-sm font-semibold text-crimson-text tabular-nums">
                      {formatMod(mod)}
                    </span>
                  </td>

                  <td className="py-3 px-4 text-right">
                    <span className="font-mono text-sm font-medium text-ink tabular-nums">{cost}</span>
                    <span className="text-[11px] text-ink-subtle ml-1">оч.</span>
                    {canIncScore && (
                      <span className="block font-mono text-[10px] text-ink-subtle tabular-nums">
                        след.: {incDelta >= 0 ? `+${incDelta}` : incDelta}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Popular presets */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
          <Sparkles className="w-3.5 h-3.5 text-crimson-text" />
          <span>Готовые расклады под класс «{cls.name}»</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {POINT_BUY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="px-3 py-2 text-left border border-rule bg-paper hover:border-crimson transition-colors"
            >
              <p className="font-mono text-xs font-semibold text-ink tabular-nums">{preset.label}</p>
              <p className="text-[11px] text-ink-subtle mt-0.5">{preset.hint}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Always-visible compact point cost table */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-ink-muted">Таблица стоимости очков (база → цена)</p>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-px bg-rule border border-rule text-center">
          {scoreRange.map((s) => {
            const c = getScorePointCost(s, rules.costs);
            const m = formatMod(getAbilityMod(s));
            const usedCount = ABILITIES.filter((a) => baseAbilities[a.key] === s).length;
            return (
              <div
                key={s}
                className={`py-2 px-1 transition-colors ${usedCount > 0 ? 'bg-crimson-soft/50' : 'bg-paper'}`}
              >
                <p className="font-mono text-sm font-bold text-ink tabular-nums">{s}</p>
                <p className="font-mono text-[11px] text-crimson-text tabular-nums">{c} оч.</p>
                <p className="font-mono text-[10px] text-ink-subtle tabular-nums">({m})</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
