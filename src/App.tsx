import { useCallback, useRef, useState } from 'react';
import { Dices, Plus, ScrollText, SlidersHorizontal, Upload, Users } from 'lucide-react';
import { CharacterSheetView } from './components/CharacterSheetView';
import { ConstructorView } from './components/ConstructorView';
import { DiceDrawer } from './components/DiceDrawer';
import { LibraryView } from './components/LibraryView';
import { BACKGROUNDS, CLASSES, RACES } from './data/dnd5e';
import {
  exportCharacterJson,
  loadLocalCharacters,
  saveLocalCharacters,
} from './lib/characterStore';
import {
  makeId,
  reconcileWeaponLinks,
  rollDiceFormula,
  sanitizeCharacterPayload,
  suggestHpMax,
  syncClassProgressionFeatures,
} from './lib/dndCalc';
import { AppView, Character, DiceRollEntry } from './types/dnd';

function createBlankCharacter(): Character {
  const race = RACES.find((r) => r.id === 'human') ?? RACES[0];
  const cls = CLASSES.find((c) => c.id === 'fighter') ?? CLASSES[0];
  const bg = BACKGROUNDS.find((b) => b.id === 'soldier') ?? BACKGROUNDS[0];
  const hp = suggestHpMax(cls.id, 1, 13, false);

  const starterAttacks = cls.defaultAttacks.map((a) => ({ ...a, id: makeId('atk') }));
  const starterInventory = [
    ...cls.defaultGear.map((g) => ({ ...g, id: makeId('inv') })),
    ...bg.gear.map((g) => ({ ...g, id: makeId('inv') })),
  ];
  const linked = reconcileWeaponLinks(starterAttacks, starterInventory);
  const initialFeatures = syncClassProgressionFeatures(
    [...race.traits, bg.feature],
    cls.id,
    cls.subclasses[0] || '',
    1,
  );

  return {
    id: makeId('char'),
    ownerId: 'local',
    name: '',
    playerName: '',
    raceId: race.id,
    subraceName: '',
    classId: cls.id,
    subclassName: cls.subclasses[0] || '',
    backgroundId: bg.id,
    alignment: 'Нейтрально-добрый',
    level: 1,
    experience: 0,
    portraitKey: cls.recommendedPortrait,
    abilityMethod: 'standard',
    baseAbilities: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
    racialBonuses: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 },
    hpMax: hp,
    hpCurrent: hp,
    hpTemp: 0,
    hitDiceSpent: 0,
    acOverride: 0,
    acBonus: 0,
    equippedArmorId: cls.defaultArmorId,
    shieldEquipped: cls.defaultShield,
    speed: race.speed,
    initiativeBonus: 0,
    inspiration: false,
    deathSaves: { successes: 0, failures: 0 },
    savingThrowProficiencies: [...cls.savingThrows],
    skillProficiencies: Array.from(new Set([...bg.skills, ...cls.skillChoices.slice(0, cls.skillChoicesCount)])),
    skillExpertise: [],
    languages: ['Общий'],
    otherProficiencies: `${cls.armorProficiencies}. Оружие: ${cls.weaponProficiencies}.`,
    attacks: linked.attacks,
    inventory: linked.inventory,
    currency: { cp: 0, sp: 0, ep: 0, gp: bg.gold, pp: 0 },
    spells: (cls.defaultSpells || []).map((s) => ({ ...s, id: makeId('sp') })),
    spellSlotsUsed: {},
    resourceSpent: {},
    features: initialFeatures,
    traits: '',
    ideals: '',
    bonds: '',
    flaws: '',
    backstory: '',
    appearance: '',
    notes: '',
    conditions: [],
    updatedAtMs: Date.now(),
  };
}

export default function App() {
  const [characters, setCharacters] = useState<Character[]>(() =>
    loadLocalCharacters()
      .map((ch) => {
        const linked = reconcileWeaponLinks(ch.attacks || [], ch.inventory || []);
        return {
          ...ch,
          attacks: linked.attacks,
          inventory: linked.inventory,
          resourceSpent: ch.resourceSpent || {},
        };
      })
      .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0)),
  );

  const [view, setView] = useState<AppView>('library');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [constructorDraft, setConstructorDraft] = useState<Character | null>(null);
  const [editingExisting, setEditingExisting] = useState(false);

  const [diceOpen, setDiceOpen] = useState(false);
  const [rollHistory, setRollHistory] = useState<DiceRollEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const sidebarFileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  const activeCharacter = characters.find((c) => c.id === activeId) ?? null;

  const persistLocal = (char: Character): Character => {
    const saved: Character = { ...char, ownerId: 'local', updatedAtMs: Date.now() };
    setCharacters((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      const next = exists
        ? prev.map((c) => (c.id === saved.id ? saved : c))
        : [saved, ...prev];
      const sorted = next.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      saveLocalCharacters(sorted);
      return sorted;
    });
    return saved;
  };

  const handleSheetChange = (next: Character) => {
    const stamped: Character = { ...next, ownerId: 'local', updatedAtMs: Date.now() };
    setCharacters((prev) => {
      const updated = prev.map((c) => (c.id === stamped.id ? stamped : c));
      saveLocalCharacters(updated);
      return updated;
    });
  };

  const handleCreateNew = () => {
    setConstructorDraft(createBlankCharacter());
    setEditingExisting(false);
    setView('constructor');
  };

  const handleEditInConstructor = (char: Character) => {
    setConstructorDraft(char);
    setEditingExisting(true);
    setView('constructor');
  };

  const handleSaveFromConstructor = (char: Character) => {
    const saved = persistLocal(char);
    setActiveId(saved.id);
    setConstructorDraft(null);
    setView('sheet');
    showToast(`Персонаж «${saved.name}» сохранён.`);
  };

  const handleOpenSheet = (char: Character) => {
    setActiveId(char.id);
    setView('sheet');
  };

  const handleDuplicate = (char: Character) => {
    const copy: Character = {
      ...char,
      id: makeId('char'),
      ownerId: 'local',
      name: `${char.name} (копия)`.slice(0, 80),
      updatedAtMs: Date.now(),
    };
    persistLocal(copy);
    showToast(`Создана копия: «${copy.name}»`);
  };

  const handleDelete = (char: Character) => {
    setCharacters((prev) => {
      const next = prev.filter((c) => c.id !== char.id);
      saveLocalCharacters(next);
      return next;
    });
    if (activeId === char.id) {
      setActiveId(null);
      setView('library');
    }
    showToast(`Персонаж «${char.name}» удалён.`);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Character;
      if (!parsed || typeof parsed !== 'object' || !parsed.name) {
        throw new Error('Invalid character format');
      }
      const rawClean = sanitizeCharacterPayload(
        { ...parsed, id: makeId('char') },
        'local',
      ) as unknown as Character;
      const linked = reconcileWeaponLinks(rawClean.attacks || [], rawClean.inventory || []);
      const clean: Character = {
        ...rawClean,
        attacks: linked.attacks,
        inventory: linked.inventory,
        resourceSpent: rawClean.resourceSpent || {},
      };
      const saved = persistLocal(clean);
      setActiveId(saved.id);
      setView('sheet');
      showToast(`Импортирован герой «${saved.name}».`);
    } catch {
      showToast('Файл не распознан как корректный лист D&D 5e JSON.');
    }
  };

  const handleRoll = (
    formula: string,
    label: string,
    mode: 'normal' | 'advantage' | 'disadvantage' = 'normal',
  ) => {
    const entry = rollDiceFormula(formula, label, mode);
    setRollHistory((prev) => [entry, ...prev].slice(0, 40));
    if (!diceOpen) {
      showToast(`${label}: ${entry.total} (${entry.formula} → [${entry.rolls.join(', ')}])`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-paper text-ink">
      {/* Desktop Workspace Sidebar */}
      <aside className="hidden lg:flex lg:w-60 shrink-0 flex-col border-r border-rule bg-[#161412] sticky top-0 h-screen no-print">
        <div className="px-5 h-14 flex items-center justify-between border-b border-rule">
          <button
            type="button"
            onClick={() => setView('library')}
            className="font-serif text-xl font-bold tracking-tight text-ink hover:text-crimson-text transition-colors whitespace-nowrap"
          >
            Архив Героев
          </button>
          <span className="text-[11px] font-mono text-ink-subtle tabular-nums">5e</span>
        </div>

        <div className="p-3 space-y-1.5 border-b border-rule">
          <button
            type="button"
            onClick={handleCreateNew}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-crimson text-white text-xs font-medium hover:bg-crimson-hover transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Создать героя
          </button>
          <button
            type="button"
            onClick={() => sidebarFileInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-rule bg-surface text-ink-muted hover:text-ink hover:border-rule-strong text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Импорт JSON
          </button>
          <input
            ref={sidebarFileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportJson(file);
              e.target.value = '';
            }}
          />
        </div>

        <nav className="p-2 space-y-0.5 border-b border-rule" aria-label="Разделы программы">
          <button
            type="button"
            onClick={() => setView('library')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              view === 'library'
                ? 'bg-surface text-ink border border-rule'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Users className="w-3.5 h-3.5" />
              Все персонажи
            </span>
            <span className="font-mono text-[11px] text-ink-subtle tabular-nums">{characters.length}</span>
          </button>

          <button
            type="button"
            onClick={handleCreateNew}
            className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              view === 'constructor' && !editingExisting
                ? 'bg-surface text-ink border border-rule'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50 border border-transparent'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Конструктор
          </button>

          {activeCharacter && (
            <button
              type="button"
              onClick={() => setView('sheet')}
              className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                view === 'sheet'
                  ? 'bg-surface text-ink border border-rule'
                  : 'text-ink-muted hover:text-ink hover:bg-surface/50 border border-transparent'
              }`}
            >
              <ScrollText className="w-3.5 h-3.5 text-crimson-text shrink-0" />
              <span className="truncate">{activeCharacter.name || 'Лист героя'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDiceOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface/50 border border-transparent transition-colors whitespace-nowrap"
          >
            <span className="inline-flex items-center gap-2">
              <Dices className="w-3.5 h-3.5" />
              Броски костей
            </span>
            {rollHistory.length > 0 && (
              <span className="font-mono text-[11px] text-ink-subtle tabular-nums">{rollHistory.length}</span>
            )}
          </button>
        </nav>

        {/* Quick Character Switcher */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5">
          <p className="px-3 py-1.5 text-[11px] font-medium text-ink-subtle">Быстрый доступ</p>
          {characters.length === 0 ? (
            <p className="px-3 py-2 text-xs text-ink-subtle">Список пуст</p>
          ) : (
            characters.map((ch) => {
              const cls = CLASSES.find((c) => c.id === ch.classId);
              const isCurrent = view === 'sheet' && activeId === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleOpenSheet(ch)}
                  className={`w-full text-left px-3 py-2 transition-colors ${
                    isCurrent
                      ? 'bg-crimson-soft/70 text-ink border border-crimson/40'
                      : 'text-ink-muted hover:text-ink hover:bg-surface/60 border border-transparent'
                  }`}
                >
                  <p className="text-xs font-medium truncate">{ch.name || 'Безымянный'}</p>
                  <p className="text-[11px] text-ink-subtle truncate font-mono tabular-nums">
                    {cls?.name || 'Класс'} · {ch.level} ур.
                  </p>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Mobile / Tablet Compact App Bar */}
      <header className="lg:hidden sticky top-0 z-40 bg-[#161412] border-b border-rule px-4 h-14 flex items-center justify-between gap-3 no-print">
        <button
          type="button"
          onClick={() => setView('library')}
          className="font-serif text-xl font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
        >
          Архив Героев
        </button>

        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setView('library')}
            className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              view === 'library' ? 'text-ink bg-surface border border-rule' : 'text-ink-muted'
            }`}
          >
            Герои
          </button>
          {activeCharacter && (
            <button
              type="button"
              onClick={() => setView('sheet')}
              className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                view === 'sheet' ? 'text-ink bg-surface border border-rule' : 'text-ink-muted'
              }`}
            >
              Лист
            </button>
          )}
          <button
            type="button"
            onClick={() => setDiceOpen(true)}
            className="p-2 text-ink-muted hover:text-ink"
            aria-label="Броски костей"
          >
            <Dices className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleCreateNew}
            className="px-3 py-1.5 bg-crimson text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            + Герой
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        {view === 'library' && (
          <LibraryView
            characters={characters}
            onCreateNew={handleCreateNew}
            onOpenSheet={handleOpenSheet}
            onEditInConstructor={handleEditInConstructor}
            onDuplicate={handleDuplicate}
            onDelete={handleDelete}
            onImportJson={handleImportJson}
          />
        )}

        {view === 'constructor' && constructorDraft && (
          <ConstructorView
            initialCharacter={constructorDraft}
            isEditing={editingExisting}
            onSaveAndOpen={handleSaveFromConstructor}
            onCancel={() => setView(activeCharacter && editingExisting ? 'sheet' : 'library')}
          />
        )}

        {view === 'sheet' && activeCharacter && (
          <CharacterSheetView
            character={activeCharacter}
            onChange={handleSheetChange}
            onBack={() => setView('library')}
            onOpenConstructor={() => handleEditInConstructor(activeCharacter)}
            onExportJson={() => exportCharacterJson(activeCharacter)}
            onRoll={handleRoll}
          />
        )}
      </main>

      {/* Dice Drawer */}
      <DiceDrawer
        open={diceOpen}
        onClose={() => setDiceOpen(false)}
        history={rollHistory}
        onRoll={handleRoll}
        onClearHistory={() => setRollHistory([])}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 max-w-sm px-4 py-3 bg-[#26221F] text-[#EFECE6] text-sm border border-rule-strong shadow-lg no-print flex items-center justify-between gap-3"
        >
          <span>{toast}</span>
          {toast.includes('→') && (
            <button
              type="button"
              onClick={() => {
                setToast(null);
                setDiceOpen(true);
              }}
              className="text-xs underline underline-offset-2 text-[#E5C992] whitespace-nowrap shrink-0"
            >
              Журнал
            </button>
          )}
        </div>
      )}
    </div>
  );
}
