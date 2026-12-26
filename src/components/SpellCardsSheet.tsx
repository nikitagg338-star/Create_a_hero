import { useLayoutEffect, useRef } from 'react';
import { SpellItem } from '../types/dnd';

export interface SpellCardItem {
  key: string;
  isBlank: boolean;
  spell?: SpellItem;
  partIndex: number;
  totalParts: number;
  textChunk: string;
}

function normalizeSpellText(raw: string): string {
  return (raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/([^\d\s]):([А-ЯЁA-Z])/g, '$1: $2')
    .trim();
}

export function buildSpellCardPages(
  spells: SpellItem[],
  perPage: number,
  fillWithBlanks: boolean,
): SpellCardItem[][] {
  const sorted = [...spells].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'ru'));
  const allCards: SpellCardItem[] = sorted.map((spell) => ({
    key: spell.id,
    isBlank: false,
    spell,
    partIndex: 0,
    totalParts: 1,
    textChunk: normalizeSpellText(spell.description || ''),
  }));

  if (allCards.length === 0) {
    // Always render 1 full sheet of blank cut-out cards when the user enables cards with no spells
    for (let i = 0; i < perPage; i += 1) {
      allCards.push({
        key: `blank_${i}`,
        isBlank: true,
        partIndex: 0,
        totalParts: 1,
        textChunk: '',
      });
    }
  } else if (fillWithBlanks) {
    const remainder = allCards.length % perPage;
    if (remainder > 0) {
      const needed = perPage - remainder;
      for (let i = 0; i < needed; i += 1) {
        allCards.push({
          key: `blank_pad_${i}`,
          isBlank: true,
          partIndex: 0,
          totalParts: 1,
          textChunk: '',
        });
      }
    }
  }

  const pages: SpellCardItem[][] = [];
  for (let i = 0; i < allCards.length; i += perPage) {
    pages.push(allCards.slice(i, i + perPage));
  }
  return pages;
}

/* Inline SVG icons so cards look identical in live preview and downloaded offline HTML */
function HourglassIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3.5 2h9M3.5 14h9M4.5 2c0 3 3.5 4.2 3.5 6s-3.5 3-3.5 6M11.5 2c0 3-3.5 4.2-3.5 6s3.5 3 3.5 6" />
    </svg>
  );
}

function RulerIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="1.5" y="5" width="13" height="6" rx="1" />
      <path d="M4.5 5v2.5M7 5v1.8M9.5 5v2.5M12 5v1.8" />
    </svg>
  );
}

function TimerIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="8" cy="9" r="5" />
      <path d="M8 6.5V9l1.8 1.2M6.2 2h3.6M8 2v2" />
    </svg>
  );
}

function ComponentIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M8 14V6M8 8C5.5 8 3.5 6.3 3.5 3.8 6 3.8 8 5.5 8 8ZM8 6.5c2.5 0 4.5-1.7 4.5-4.2C10 2.3 8 4 8 6.5Z" />
    </svg>
  );
}

function renderFormattedParagraph(text: string, idx: number) {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // Bullet line
  if (/^[•\-*▸]\s+/.test(trimmed)) {
    const content = trimmed.replace(/^[•\-*▸]\s+/, '');
    return (
      <div key={idx} className="flex items-start gap-1">
        <span className="shrink-0 mt-[1px]">▸</span>
        <span>{content}</span>
      </div>
    );
  }

  // Highlight classic D&D prefixes like "На высоких кругах:" or "На более высоких уровнях:" or "Условие:"
  const prefixMatch = trimmed.match(/^(На высоких кругах|Условие|На более высоких уровнях|Спасбросок|При использовании ячейки[^.:]*)([.:]\s*)(.*)$/i);
  if (prefixMatch) {
    const punct = prefixMatch[2].trim() || ':';
    const rest = prefixMatch[3].trimStart();
    return (
      <p key={idx}>
        <strong className="font-bold text-black">
          {prefixMatch[1]}
          {punct}{' '}
        </strong>
        {rest}
      </p>
    );
  }

  return <p key={idx}>{trimmed}</p>;
}

const FONT_FIT_STEPS = [
  { fs: 7.1, lh: 1.24, gap: 4 },
  { fs: 6.7, lh: 1.2, gap: 3 },
  { fs: 6.3, lh: 1.18, gap: 2.5 },
  { fs: 5.9, lh: 1.16, gap: 2 },
  { fs: 5.5, lh: 1.14, gap: 1.5 },
  { fs: 5.1, lh: 1.12, gap: 1.5 },
  { fs: 4.7, lh: 1.1, gap: 1 },
  { fs: 4.3, lh: 1.08, gap: 1 },
  { fs: 3.9, lh: 1.06, gap: 0.5 },
  { fs: 3.5, lh: 1.04, gap: 0.5 },
];

function AutoFitSpellBody({ text, depsKey }: { text: string; depsKey: string }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !text) return;

    for (const step of FONT_FIT_STEPS) {
      el.style.fontSize = `${step.fs}px`;
      el.style.lineHeight = `${step.lh}`;
      el.style.rowGap = `${step.gap}px`;
      if (el.scrollHeight <= el.clientHeight) {
        break;
      }
    }
  }, [text, depsKey]);

  if (!text) {
    return (
      <div className="flex-1 py-1.5 overflow-hidden">
        <div className="space-y-2.5 pt-1">
          {Array.from({ length: 8 }).map((_, lineIdx) => (
            <div key={lineIdx} className="border-b border-dotted border-neutral-300 h-[6px]" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className="flex-1 min-h-0 py-1.5 text-neutral-900 flex flex-col overflow-hidden"
      style={{ fontSize: '7.1px', lineHeight: 1.24, rowGap: '4px' }}
    >
      {text.split(/\n+/).map((p, idx) => renderFormattedParagraph(p, idx))}
    </div>
  );
}

interface SpellCardsPagesProps {
  pages: SpellCardItem[][];
  orientation: 'portrait' | 'landscape';
  colorMode: 'color' | 'bw';
  marginMm: number;
  characterName: string;
  startPageNumber: number;
}

export function SpellCardsPages({
  pages,
  orientation,
  colorMode,
  marginMm,
  characterName,
  startPageNumber,
}: SpellCardsPagesProps) {
  const isBw = colorMode === 'bw';
  const cardBorder = isBw ? 'border-neutral-900' : 'border-[#2B1B1D]';
  const badgeBorder = isBw ? 'border-neutral-900 text-neutral-900' : 'border-[#8F282D] text-[#8F282D]';
  const pillBg = isBw ? 'bg-neutral-800 text-white' : 'bg-[#8F282D] text-white';
  const metaIconColor = isBw ? 'text-neutral-700' : 'text-[#8F282D]';

  const pageW = orientation === 'landscape' ? '297mm' : '210mm';
  const pageH = orientation === 'landscape' ? '209mm' : '296mm';
  const gridColsClass = orientation === 'landscape' ? 'grid-cols-4 grid-rows-2' : 'grid-cols-3 grid-rows-3';
  const cardHeight = orientation === 'landscape' ? '83mm' : '85.5mm';

  // Slightly tighten outer margin on cut-out card sheets so cards stay generous and crisp within A4 bounds
  const effectivePadMm = Math.min(marginMm, 8);

  return (
    <>
      {pages.map((cards, pageIdx) => (
        <article
          key={`spell-cards-page-${pageIdx}`}
          className={`sheet-page spell-cards-page sheet-page--${orientation} print-page bg-white text-[#141210] shadow-2xl border border-neutral-300 print:shadow-none print:border-0 flex flex-col justify-between overflow-hidden`}
          style={{
            width: pageW,
            minHeight: pageH,
            height: pageH,
            maxHeight: pageH,
            padding: `${effectivePadMm}mm`,
            boxSizing: 'border-box',
          }}
        >
          {/* Compact Top Cut Note */}
          <div className="flex items-center justify-between text-[7px] text-neutral-500 pb-1 shrink-0">
            <span className="uppercase tracking-wider font-semibold">
              ✂ Карточки заклинаний · {characterName || 'Герой'}
            </span>
            <span>
              Лист карточек {pageIdx + 1} из {pages.length} · разрезать по пунктирной рамке
            </span>
          </div>

          {/* 3x3 (portrait) or 4x2 (landscape) Cut-Out Grid */}
          <div className={`grid ${gridColsClass} gap-[2mm] flex-1 items-stretch`}>
            {cards.map((card) => (
              <div
                key={card.key}
                className="border border-dashed border-neutral-300 p-[1.2mm] flex items-stretch justify-stretch"
                style={{ height: cardHeight }}
              >
                {card.isBlank ? (
                  /* Blank Write-In Cut-Out Card */
                  <div className={`w-full h-full border-[2px] ${cardBorder} rounded-[5px] bg-white flex flex-col p-[2.2mm] overflow-hidden`}>
                    <div className="flex items-center gap-1.5 pb-1 border-b border-neutral-800">
                      <span className={`w-[20px] h-[20px] rounded-[4px] border-[1.6px] ${badgeBorder} shrink-0`} />
                      <div className="flex-1 h-[15px] border-b border-dotted border-neutral-400" />
                    </div>

                    <div className="grid grid-cols-3 gap-1 py-1 border-b border-neutral-300 text-[6.3px] text-neutral-500">
                      <div className="flex items-center gap-0.5">
                        <HourglassIcon className={`w-2.5 h-2.5 shrink-0 ${metaIconColor}`} />
                        <span className="flex-1 border-b border-dotted border-neutral-400 h-[8px]" />
                      </div>
                      <div className="flex items-center gap-0.5">
                        <RulerIcon className={`w-2.5 h-2.5 shrink-0 ${metaIconColor}`} />
                        <span className="flex-1 border-b border-dotted border-neutral-400 h-[8px]" />
                      </div>
                      <div className="flex items-center gap-0.5">
                        <TimerIcon className={`w-2.5 h-2.5 shrink-0 ${metaIconColor}`} />
                        <span className="flex-1 border-b border-dotted border-neutral-400 h-[8px]" />
                      </div>
                    </div>

                    <div className="flex-1 flex flex-col justify-between py-1">
                      {Array.from({ length: 11 }).map((_, lineIdx) => (
                        <div key={lineIdx} className="border-b border-dotted border-neutral-300 h-[10px]" />
                      ))}
                    </div>

                    <div className="pt-1 border-t border-neutral-300 space-y-0.5 text-[6.2px] text-neutral-400">
                      <div className="flex items-center gap-1">
                        <ComponentIcon className="w-2.5 h-2.5 shrink-0 text-neutral-500" />
                        <span className="flex-1 border-b border-dotted border-neutral-300 h-[7px]" />
                      </div>
                      <div className="flex items-center justify-between pt-0.5 border-t border-neutral-800">
                        <span className="w-20 border-b border-dotted border-neutral-400 h-[7px]" />
                        <span className={`px-1 py-[1px] rounded-[2px] text-[5.8px] font-bold ${pillBg}`}>5e</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Populated Spell Cut-Out Card (matching screenshot style) */
                  <div className={`w-full h-full border-[2px] ${cardBorder} rounded-[5px] bg-white flex flex-col p-[2.2mm] overflow-hidden`}>
                    {/* Card Header */}
                    <div className="flex items-center gap-1.5 pb-1 border-b border-neutral-900 shrink-0">
                      {card.partIndex === 0 && (
                        <span
                          className={`w-[20px] h-[20px] rounded-[4px] border-[1.6px] ${badgeBorder} font-mono text-[11px] font-bold flex items-center justify-center shrink-0 leading-none`}
                        >
                          {card.spell!.level}
                        </span>
                      )}
                      <h3 className="font-sans text-[10px] font-bold text-black leading-[1.08] flex-1 min-w-0 truncate">
                        {card.spell!.name}
                      </h3>
                      {card.partIndex === 0 && (card.spell!.concentration || card.spell!.ritual) && (
                        <span className="flex items-center gap-0.5 shrink-0">
                          {card.spell!.concentration && (
                            <span className="px-1 py-[1px] border border-neutral-700 rounded-[2px] font-mono text-[5.8px] font-bold text-black leading-none">
                              К
                            </span>
                          )}
                          {card.spell!.ritual && (
                            <span className="px-1 py-[1px] border border-neutral-700 rounded-[2px] font-mono text-[5.8px] font-bold text-black leading-none">
                              Р
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    {/* Casting Time / Range / Duration Strip (card 1 only, proportional width so casting time never truncates) */}
                    {card.partIndex === 0 && (
                      <div className="flex items-center justify-between gap-1 py-1 border-b border-neutral-300 text-[6.1px] leading-[1.1] text-neutral-800 shrink-0">
                        <div className="flex items-center gap-0.5 min-w-0">
                          <HourglassIcon className={`w-2.5 h-2.5 shrink-0 ${metaIconColor}`} />
                          <span className="font-medium break-words">{card.spell!.castingTime || '—'}</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0 border-x border-neutral-200 px-1">
                          <RulerIcon className={`w-2.5 h-2.5 shrink-0 ${metaIconColor}`} />
                          <span className="font-medium whitespace-nowrap">{card.spell!.range || '—'}</span>
                        </div>
                        <div className="flex items-center gap-0.5 min-w-0 shrink">
                          <TimerIcon className={`w-2.5 h-2.5 shrink-0 ${metaIconColor}`} />
                          <span className="font-medium break-words">{card.spell!.duration || '—'}</span>
                        </div>
                      </div>
                    )}

                    {/* Body Description (auto-shrinks font only when text overflows 1 card) */}
                    <AutoFitSpellBody
                      text={card.textChunk}
                      depsKey={`${orientation}_${marginMm}_${card.spell!.components}`}
                    />

                    {/* Card Footer: Components + School + Page Fraction + Badge */}
                    <div className="shrink-0 mt-auto">
                      {card.partIndex === 0 && card.spell!.components && (
                        <div className="flex items-start gap-1 text-[6.2px] text-neutral-700 pb-0.5 leading-tight">
                          <ComponentIcon className="w-2.5 h-2.5 shrink-0 mt-[0.5px] text-neutral-600" />
                          <span className="break-words">{card.spell!.components}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-1 pt-0.5 border-t border-neutral-900 text-[6.5px]">
                        <span className="text-neutral-700 font-medium truncate">
                          {card.spell!.school || 'Заклинание'}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {card.totalParts > 1 && (
                            <span className="font-mono font-bold text-black">
                              {card.partIndex + 1}/{card.totalParts}
                            </span>
                          )}
                          <span className={`px-1 py-[1px] rounded-[2px] font-mono text-[5.6px] font-bold leading-none ${pillBg}`}>
                            5e
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Sheet Footer */}
          <footer className="pt-1 flex items-center justify-between text-[6.8px] text-neutral-400">
            <span>Архив Героев · Карточки заклинаний для вырезания ({orientation === 'landscape' ? '4×2' : '3×3'})</span>
            <span>{characterName || 'Герой'} · Стр. {startPageNumber + pageIdx}</span>
          </footer>
        </article>
      ))}
    </>
  );
}
