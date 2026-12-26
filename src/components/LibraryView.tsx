import { useRef, useState } from 'react';
import { Copy, Plus, Search, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { CLASSES, RACES } from '../data/dnd5e';
import { computeAC, computeInitiative, formatMod, getProficiencyBonus } from '../lib/dndCalc';
import { Character } from '../types/dnd';
import { PortraitFrame } from './PortraitFrame';

interface LibraryViewProps {
  characters: Character[];
  onCreateNew: () => void;
  onOpenSheet: (character: Character) => void;
  onEditInConstructor: (character: Character) => void;
  onDuplicate: (character: Character) => void;
  onDelete: (character: Character) => void;
  onImportJson: (file: File) => void;
}

export function LibraryView({
  characters,
  onCreateNew,
  onOpenSheet,
  onEditInConstructor,
  onDuplicate,
  onDelete,
  onImportJson,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = characters.filter((c) => {
    const cls = CLASSES.find((cl) => cl.id === c.classId);
    const race = RACES.find((r) => r.id === c.raceId);
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      (cls?.name || '').toLowerCase().includes(q) ||
      (race?.name || '').toLowerCase().includes(q) ||
      c.playerName.toLowerCase().includes(q);
    const matchesClass = classFilter === 'all' || c.classId === classFilter;
    return matchesSearch && matchesClass;
  });

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      {/* Workspace Roster Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-rule">
        <div className="flex items-baseline gap-3">
          <h1 className="font-serif text-3xl font-bold text-ink leading-none">Персонажи</h1>
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {filtered.length === characters.length
              ? `${characters.length}`
              : `${filtered.length} из ${characters.length}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по имени, расе, классу"
              className="w-full sm:w-60 pl-9 pr-3 py-2 border border-rule bg-surface text-xs text-ink focus:outline-none focus:border-crimson"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Фильтр по классу"
            className="px-3 py-2 border border-rule bg-surface text-xs text-ink focus:outline-none focus:border-crimson"
          >
            <option value="all">Все классы</option>
            {CLASSES.map((cl) => (
              <option key={cl.id} value={cl.id}>
                {cl.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rule bg-surface text-ink text-xs font-medium hover:border-rule-strong transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Импорт JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJson(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-crimson text-white text-xs font-medium hover:bg-crimson-hover transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Новый герой
          </button>
        </div>
      </div>

      {/* Character Cards Grid */}
      {filtered.length === 0 ? (
        <div className="border border-rule bg-surface p-12 text-center space-y-4">
          <h2 className="font-serif text-2xl font-bold text-ink">
            {characters.length === 0 ? 'В архиве пока нет персонажей' : 'Ничего не найдено'}
          </h2>
          <p className="text-sm text-ink-muted max-w-md mx-auto">
            {characters.length === 0
              ? 'Создайте нового персонажа в пошаговом конструкторе или импортируйте готовый файл JSON.'
              : 'Попробуйте сбросить фильтр класса или изменить поисковый запрос.'}
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            {characters.length === 0 ? (
              <>
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="px-5 py-2.5 bg-crimson text-white text-sm font-medium hover:bg-crimson-hover transition-colors"
                >
                  Создать персонажа
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-5 py-2.5 border border-rule bg-paper text-sm font-medium text-ink hover:border-rule-strong transition-colors"
                >
                  Импорт JSON
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setClassFilter('all');
                }}
                className="px-5 py-2.5 border border-rule bg-paper text-sm font-medium text-ink hover:border-rule-strong transition-colors"
              >
                Сбросить фильтры
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((char) => {
            const race = RACES.find((r) => r.id === char.raceId);
            const cls = CLASSES.find((c) => c.id === char.classId);
            const ac = computeAC(char);
            const init = computeInitiative(char);
            const pb = getProficiencyBonus(char.level);
            const isConfirming = confirmDeleteId === char.id;

            return (
              <article
                key={char.id}
                className="group border border-rule bg-surface flex flex-col hover:border-rule-strong transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenSheet(char)}
                  className="block w-full aspect-[16/10] overflow-hidden bg-[#23201D] text-left"
                >
                  <PortraitFrame
                    portraitKey={char.portraitKey}
                    customSrc={char.customPortrait}
                    name={char.name}
                    fallbackLabel={cls?.name}
                    className="w-full h-full transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-ink-muted">
                      <span>{race?.name || 'Раса'}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{cls?.name || 'Класс'}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{char.level} ур.</span>
                    </p>
                    <h2 className="font-serif text-2xl font-bold text-ink leading-tight">
                      <button
                        type="button"
                        onClick={() => onOpenSheet(char)}
                        className="text-left hover:text-crimson-text transition-colors"
                      >
                        {char.name}
                      </button>
                    </h2>
                    {char.subclassName && (
                      <p className="text-xs text-ink-subtle truncate">{char.subclassName}</p>
                    )}
                  </div>

                  <dl className="grid grid-cols-4 gap-2 py-2.5 border-y border-rule text-center">
                    <div>
                      <dt className="text-[11px] text-ink-subtle">Хиты</dt>
                      <dd className="font-mono text-sm font-semibold text-ink tabular-nums">
                        {char.hpCurrent}/{char.hpMax}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-ink-subtle">КД</dt>
                      <dd className="font-mono text-sm font-semibold text-ink tabular-nums">{ac}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-ink-subtle">Иниц.</dt>
                      <dd className="font-mono text-sm font-semibold text-ink tabular-nums">{formatMod(init)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-ink-subtle">Маст.</dt>
                      <dd className="font-mono text-sm font-semibold text-ink tabular-nums">+{pb}</dd>
                    </div>
                  </dl>

                  {isConfirming ? (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-crimson-text font-medium">Удалить героя?</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(char);
                            setConfirmDeleteId(null);
                          }}
                          className="px-3 py-1.5 bg-crimson text-white font-medium hover:bg-crimson-hover transition-colors"
                        >
                          Да
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1.5 border border-rule text-ink hover:bg-surface-muted transition-colors"
                        >
                          Нет
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenSheet(char)}
                        className="text-xs font-semibold text-crimson-text hover:text-[#F2A5A8] transition-colors whitespace-nowrap"
                      >
                        Открыть лист
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditInConstructor(char)}
                          className="p-2 text-ink-muted hover:text-ink transition-colors"
                          title="Изменить в конструкторе"
                          aria-label={`Изменить ${char.name} в конструкторе`}
                        >
                          <SlidersHorizontal className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicate(char)}
                          className="p-2 text-ink-muted hover:text-ink transition-colors"
                          title="Дублировать"
                          aria-label={`Дублировать ${char.name}`}
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(char.id)}
                          className="p-2 text-ink-muted hover:text-crimson-text transition-colors"
                          title="Удалить"
                          aria-label={`Удалить ${char.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
