import { useState } from 'react';
import { Dices, Trash2, X } from 'lucide-react';
import { DiceRollEntry } from '../types/dnd';

interface DiceDrawerProps {
  open: boolean;
  onClose: () => void;
  history: DiceRollEntry[];
  onRoll: (formula: string, label: string, mode: 'normal' | 'advantage' | 'disadvantage') => void;
  onClearHistory: () => void;
}

const QUICK_DICE = [4, 6, 8, 10, 12, 20, 100];

export function DiceDrawer({ open, onClose, history, onRoll, onClearHistory }: DiceDrawerProps) {
  const [formula, setFormula] = useState('1d20+0');
  const [mode, setMode] = useState<'normal' | 'advantage' | 'disadvantage'>('normal');

  if (!open) return null;

  const latest = history[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formula.trim()) return;
    onRoll(formula, `Бросок ${formula}`, mode);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print" role="dialog" aria-modal="true" aria-label="Журнал бросков костей">
      <div className="absolute inset-0 bg-black/65 transition-opacity" onClick={onClose} />
      <aside className="relative w-full max-w-md bg-surface border-l border-rule h-full flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
          <div className="flex items-center gap-2.5">
            <Dices className="w-4 h-4 text-crimson-text" />
            <h2 className="font-serif text-2xl font-bold text-ink">Броски костей</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-ink-muted hover:text-ink transition-colors"
            aria-label="Закрыть панель бросков"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 border-b border-rule space-y-5">
          {latest && (
            <div className="bg-paper border border-rule p-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs text-ink-muted truncate">{latest.label}</span>
                <span className="text-xs font-mono text-ink-subtle tabular-nums shrink-0">{latest.timestamp}</span>
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="font-mono text-4xl font-semibold text-ink tabular-nums">{latest.total}</span>
                <span className="text-xs font-mono text-ink-muted tabular-nums">
                  {latest.formula} → [{latest.rolls.join(', ')}]
                  {latest.discarded !== undefined ? ` (отброшено: ${latest.discarded})` : ''}
                  {latest.modifier !== 0 ? (latest.modifier > 0 ? ` + ${latest.modifier}` : ` − ${Math.abs(latest.modifier)}`) : ''}
                </span>
              </div>
              {latest.formula.startsWith('1d20') && latest.rolls[0] === 20 && (
                <p className="mt-1.5 text-xs font-semibold text-forest-text">Критический успех (20 на кости)</p>
              )}
              {latest.formula.startsWith('1d20') && latest.rolls[0] === 1 && (
                <p className="mt-1.5 text-xs font-semibold text-crimson-text">Критический провал (1 на кости)</p>
              )}
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-ink-muted mb-2">Режим броска d20</p>
            <div className="grid grid-cols-3 gap-1 p-1 bg-surface-muted border border-rule">
              {(
                [
                  { id: 'normal', label: 'Обычный' },
                  { id: 'advantage', label: 'Преимущ.' },
                  { id: 'disadvantage', label: 'Помеха' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === item.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {QUICK_DICE.map((sides) => (
              <button
                key={sides}
                type="button"
                onClick={() => onRoll(`1d${sides}`, `Бросок d${sides}`, sides === 20 ? mode : 'normal')}
                className="py-2.5 border border-rule bg-paper hover:bg-surface-muted hover:border-rule-strong font-mono text-sm font-medium text-ink transition-colors tabular-nums"
              >
                d{sides}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              value={formula}
              onChange={(e) => setFormula(e.target.value)}
              placeholder="Например: 2d6+3"
              aria-label="Формула броска"
              className="flex-1 min-w-0 px-3 py-2 border border-rule bg-paper font-mono text-sm text-ink focus:outline-none focus:border-crimson"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-crimson text-white text-sm font-medium hover:bg-crimson-hover transition-colors whitespace-nowrap shrink-0"
            >
              Бросить
            </button>
          </form>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-ink">История ({history.length})</h3>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-crimson-text transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Очистить
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="text-sm text-ink-muted py-8 text-center">
              Нажмите на любую характеристику, навык, атаку в листе героя или выберите кость выше.
            </p>
          ) : (
            <ul className="divide-y divide-rule">
              {history.map((entry) => (
                <li key={entry.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{entry.label}</p>
                    <p className="text-xs font-mono text-ink-muted tabular-nums">
                      {entry.formula} · [{entry.rolls.join(', ')}]
                      {entry.discarded !== undefined ? ` / ${entry.discarded}` : ''}
                      {entry.mode === 'advantage' ? ' · Преим.' : entry.mode === 'disadvantage' ? ' · Помеха' : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-lg font-semibold text-ink tabular-nums">{entry.total}</span>
                    <p className="text-[11px] font-mono text-ink-subtle tabular-nums">{entry.timestamp}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
