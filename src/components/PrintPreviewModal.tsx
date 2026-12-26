import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Printer, X } from 'lucide-react';
import { ABILITIES, ARMORS, BACKGROUNDS, CLASSES, CONDITIONS, RACES, SKILLS } from '../data/dnd5e';
import {
  computeAC,
  computeCarryWeight,
  computeClassResources,
  computeInitiative,
  computePassivePerception,
  computeSaveBonus,
  computeSkillBonus,
  computeSpellSlotsMax,
  computeSpellStats,
  formatMod,
  getAbilityMod,
  getNextLevelExperience,
  getPortraitSrc,
  getProficiencyBonus,
  getTotalAbilityScore,
} from '../lib/dndCalc';
import { Character } from '../types/dnd';
import { buildSpellCardPages, SpellCardsPages } from './SpellCardsSheet';

interface PrintPreviewModalProps {
  character: Character;
  onClose: () => void;
}

type PrintOrientation = 'portrait' | 'landscape';
type PrintColorMode = 'color' | 'bw';

interface PrintPages {
  main: boolean;
  details: boolean;
  spells: boolean;
  spellCards: boolean;
}

const PRINT_CONDITIONS = CONDITIONS.filter((c) => c !== 'Истощение');
const EXHAUSTION_NOTES = [
  '1 · Помеха проверкам хар.',
  '2 · Скорость вдвое меньше',
  '3 · Помеха атакам и спасам',
  '4 · Макс. хиты вдвое меньше',
  '5 · Скорость равна 0',
  '6 · Смерть',
];

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function imageUrlToCompactDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

    return await new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxHeight = 720;
        const scale = img.height > maxHeight ? maxHeight / img.height : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });
  } catch {
    return null;
  }
}

function PencilLines({ count, gap = 'h-[13px]' }: { count: number; gap?: string }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`${gap} border-b border-dotted border-neutral-400`} />
      ))}
    </>
  );
}

export function PrintPreviewModal({ character, onClose }: PrintPreviewModalProps) {
  const race = useMemo(() => RACES.find((r) => r.id === character.raceId) ?? RACES[0], [character.raceId]);
  const cls = useMemo(() => CLASSES.find((c) => c.id === character.classId) ?? CLASSES[0], [character.classId]);
  const bg = useMemo(() => BACKGROUNDS.find((b) => b.id === character.backgroundId), [character.backgroundId]);
  const armor = useMemo(() => ARMORS.find((a) => a.id === character.equippedArmorId), [character.equippedArmorId]);

  const pb = getProficiencyBonus(character.level);
  const ac = computeAC(character);
  const init = computeInitiative(character);
  const passivePerception = computePassivePerception(character);
  const passiveInsight = 10 + computeSkillBonus(character, 'insight');
  const passiveInvestigation = 10 + computeSkillBonus(character, 'analysis');
  const strScore = getTotalAbilityScore(character, 'str');
  const dexMod = getAbilityMod(getTotalAbilityScore(character, 'dex'));
  const spellStats = computeSpellStats(character);
  const slotsMax = computeSpellSlotsMax(character.classId, character.level);
  const carryWeight = computeCarryWeight(character.inventory);
  const portraitSrc = getPortraitSrc(character.portraitKey, character.customPortrait);

  const hasSpellcasting =
    character.spells.length > 0 ||
    spellStats.ability !== null ||
    Object.values(slotsMax).some((n) => n > 0);

  const [orientation, setOrientation] = useState<PrintOrientation>('portrait');
  const [colorMode, setColorMode] = useState<PrintColorMode>('color');
  const [scalePct, setScalePct] = useState<number>(80);
  const [showPortrait, setShowPortrait] = useState<boolean>(Boolean(portraitSrc));
  const [portraitFailed, setPortraitFailed] = useState<boolean>(false);
  const [includePencilLines, setIncludePencilLines] = useState<boolean>(true);
  const [fillBlankSpellCards, setFillBlankSpellCards] = useState<boolean>(true);
  const [marginMm, setMarginMm] = useState<number>(10);
  const [pages, setPages] = useState<PrintPages>({
    main: true,
    details: true,
    spells: hasSpellcasting,
    spellCards: character.spells.length > 0,
  });
  const [printHint, setPrintHint] = useState<string | null>(null);

  const spellsByLevel = useMemo(() => {
    const map: Record<number, typeof character.spells> = {};
    for (let lvl = 0; lvl <= 9; lvl += 1) map[lvl] = [];
    character.spells.forEach((sp) => {
      const key = Math.max(0, Math.min(9, sp.level));
      map[key].push(sp);
    });
    return map;
  }, [character.spells]);

  const currencyTotalGp = useMemo(() => {
    const { cp, sp, ep, gp, pp } = character.currency;
    return gp + pp * 10 + ep * 0.5 + sp * 0.1 + cp * 0.01;
  }, [character.currency]);

  useEffect(() => {
    document.body.classList.add('dnd-print-open');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.classList.remove('dnd-print-open');
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // margin: 0 removes Chrome/Edge's default date, title, and file:/// URL headers & footers automatically.
  // Inner page padding provides the visual margin cleanly.
  useEffect(() => {
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-dnd-print-page', 'true');
    styleEl.textContent = `@media print { @page { size: A4 ${orientation}; margin: 0mm; } }`;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, [orientation]);

  const togglePage = (key: keyof PrintPages) => {
    setPages((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.main && !next.details && !next.spells && !next.spellCards) return prev;
      return next;
    });
  };

  const handleTriggerPrint = () => {
    setPrintHint(
      'Если окно печати не открылось внутри встроенного предпросмотра — нажмите «Скачать HTML для печати» и откройте файл в браузере.',
    );
    window.requestAnimationFrame(() => {
      try {
        window.print();
      } catch {
        setPrintHint('Не удалось открыть окно печати напрямую. Скачайте HTML-файл листа и откройте его в браузере.');
      }
    });
  };

  const handleDownloadPrintableHtml = async () => {
    const sheetEl = document.getElementById('dnd-print-sheet');
    if (!sheetEl) return;

    const clone = sheetEl.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.sheet-page, .print-page').forEach((node) => {
      if (!node.textContent?.trim() && !node.querySelector('img')) {
        node.remove();
      }
    });
    const imgEl = clone.querySelector('img[data-print-portrait="true"]') as HTMLImageElement | null;
    if (imgEl && portraitSrc) {
      const dataUrl = portraitSrc.startsWith('data:image/')
        ? portraitSrc
        : await imageUrlToCompactDataUrl(portraitSrc);
      if (dataUrl) {
        imgEl.src = dataUrl;
        imgEl.removeAttribute('referrerpolicy');
      } else {
        imgEl.remove();
      }
    }

    const accent = colorMode === 'bw' ? '#111111' : '#8F282D';
    const docTitle = escapeHtml(`${character.name || 'Персонаж'} — Лист D&D 5e`);
    const pageW = orientation === 'landscape' ? '297mm' : '210mm';
    const pageH = orientation === 'landscape' ? '209mm' : '296mm';

    const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${docTitle}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=JetBrains+Mono:wght@400;600;700&family=Manrope:wght@400;500;600;700&display=swap" rel="stylesheet" />
<script src="https://cdn.tailwindcss.com"></script>
<style>
  @page { size: A4 ${orientation}; margin: 0mm; }
  * { box-sizing: border-box; }
  html, body { background: #e8e4dc; color: #141210; font-family: 'Manrope', system-ui, sans-serif; margin: 0; padding: 16px; }
  .font-serif { font-family: 'Cormorant Garamond', Georgia, serif; }
  .font-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
  .tabular-nums { font-variant-numeric: tabular-nums; }
  .print-toolbar { max-width: ${pageW}; margin: 0 auto 12px; display: flex; justify-content: flex-end; gap: 8px; }
  .print-btn { background: ${accent}; color: #fff; border: none; padding: 9px 18px; font-size: 13px; font-weight: 600; cursor: pointer; }
  .print-stack { display: flex; flex-direction: column; align-items: center; gap: 18px; ${colorMode === 'bw' ? 'filter: grayscale(100%) contrast(1.08);' : ''} }
  .sheet-page, .print-page { width: ${pageW}; padding: ${marginMm}mm; background: #fff; box-shadow: 0 4px 24px rgba(0,0,0,0.14); display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box; ${orientation === 'portrait' ? `height: ${pageH}; max-height: ${pageH}; min-height: ${pageH}; overflow: hidden;` : `min-height: ${pageH};`} }
  .spell-cards-page { height: ${pageH}; max-height: ${pageH}; min-height: ${pageH}; overflow: hidden; }
  .print-break-avoid { break-inside: avoid; page-break-inside: avoid; }
  @media print {
    html, body { background: #fff !important; padding: 0 !important; margin: 0 !important; height: auto !important; }
    .print-toolbar, .no-print, .print-hidden { display: none !important; }
    .print-stack { display: block !important; gap: 0 !important; margin: 0 !important; padding: 0 !important; }
    .sheet-page, .print-page {
      width: ${pageW} !important;
      ${orientation === 'portrait' ? `height: ${pageH} !important; max-height: ${pageH} !important; min-height: ${pageH} !important; overflow: hidden !important;` : `min-height: ${pageH} !important;`}
      margin: 0 !important;
      border: none !important;
      box-shadow: none !important;
      box-sizing: border-box !important;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .spell-cards-page { height: ${pageH} !important; max-height: ${pageH} !important; min-height: ${pageH} !important; overflow: hidden !important; }
    .sheet-page:not(:last-child), .print-page:not(:last-child) { break-after: page !important; page-break-after: always !important; }
    .sheet-page:last-child, .print-page:last-child { break-after: auto !important; page-break-after: auto !important; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  }
</style>
</head>
<body>
  <div class="print-toolbar">
    <button class="print-btn" onclick="window.print()">Печать / Сохранить PDF</button>
  </div>
  <div class="print-stack">${clone.innerHTML}</div>
  <script>
    window.addEventListener('load', function(){
      var go = function(){ setTimeout(function(){ window.print(); }, 250); };
      if (document.fonts && document.fonts.ready) { document.fonts.ready.then(go); } else { go(); }
    });
  </script>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (character.name || 'hero').toLowerCase().replace(/\s+/g, '_').replace(/[^a-zа-яё0-9_-]/gi, '');
    a.href = url;
    a.download = `${slug || 'character'}_print.html`;
    a.click();
    URL.revokeObjectURL(url);
    setPrintHint('Файл скачан (портрет встроен, колонтитулы браузера скрыты). Откройте его в браузере для печати.');
  };

  const accentBorder = colorMode === 'bw' ? 'border-neutral-900' : 'border-[#8F282D]';
  const accentText = colorMode === 'bw' ? 'text-neutral-900' : 'text-[#8F282D]';
  const accentBg = colorMode === 'bw' ? 'bg-neutral-100' : 'bg-[#F5EFE6]';
  const frameBorder = colorMode === 'bw' ? 'border-neutral-700' : 'border-[#4A3F3A]';

  const pageW = orientation === 'landscape' ? '297mm' : '210mm';
  const pageH = orientation === 'landscape' ? '209mm' : '296mm';
  const scaleFactor = scalePct / 100;
  const cardsPerPage = orientation === 'landscape' ? 8 : 9;
  const spellCardPages = useMemo(
    () => buildSpellCardPages(character.spells, cardsPerPage, fillBlankSpellCards),
    [character.spells, cardsPerPage, fillBlankSpellCards],
  );
  const sheetPageCount = Number(pages.main) + Number(pages.details) + Number(pages.spells);
  const pageCount = sheetPageCount + (pages.spellCards ? spellCardPages.length : 0);

  // Blank rows for pencil writing
  const attackBlankRows = includePencilLines ? Math.max(0, 6 - character.attacks.length) : 0;
  const inventoryBlankRows = includePencilLines ? Math.max(2, 13 - character.inventory.length) : 0;

  // Dynamic class resources & pools (Lay on Hands, Divine Sense, Channel Divinity, Ki, Rage, etc.)
  const classResources = useMemo(() => computeClassResources(character), [character]);

  const pageStyle =
    orientation === 'portrait'
      ? {
          width: pageW,
          height: pageH,
          minHeight: pageH,
          maxHeight: pageH,
          overflow: 'hidden' as const,
          padding: `${marginMm}mm`,
          boxSizing: 'border-box' as const,
        }
      : {
          width: pageW,
          minHeight: pageH,
          padding: `${marginMm}mm`,
          boxSizing: 'border-box' as const,
        };

  const modalContent = (
    <div
      id="dnd-print-portal"
      className="fixed inset-0 z-50 flex flex-col lg:flex-row bg-[#0D0C0B]/95 text-ink"
      role="dialog"
      aria-modal="true"
      aria-label="Предпросмотр и параметры печати листа персонажа"
    >
      {/* Left Settings Sidebar (hidden when printing) */}
      <aside className="no-print w-full lg:w-80 xl:w-[340px] shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-rule flex flex-col max-h-[42vh] lg:max-h-full overflow-y-auto">
        <div className="px-5 py-4 border-b border-rule flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-bold text-ink leading-none">Печать листа</h2>
            <p className="text-xs text-ink-muted mt-1 truncate max-w-[200px]">
              {character.name || 'Безымянный герой'} · {pageCount} стр. A4
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 border border-rule text-ink-muted hover:text-ink hover:border-rule-strong transition-colors"
            aria-label="Закрыть предпросмотр печати"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 flex-1">
          {/* Pages toggles */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-muted">Страницы в комплекте</p>
            <div className="space-y-1.5">
              {[
                { key: 'main' as const, label: 'Стр. 1 — Основной боевой лист' },
                { key: 'details' as const, label: 'Стр. 2 — Снаряжение, биография, заметки' },
                { key: 'spells' as const, label: `Стр. 3 — Заклинания 0–9 круги (${character.spells.length})` },
                {
                  key: 'spellCards' as const,
                  label: `Карточки заклинаний для вырезания (${spellCardPages.length} л.)`,
                },
              ].map((item) => {
                const checked = pages[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => togglePage(item.key)}
                    className="w-full flex items-center gap-2.5 py-1.5 text-left text-xs text-ink hover:text-crimson-text transition-colors"
                  >
                    <span
                      className={`w-4 h-4 border flex items-center justify-center shrink-0 transition-colors ${
                        checked ? 'bg-crimson border-crimson text-white' : 'border-rule-strong bg-paper'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <span className={checked ? 'text-ink' : 'text-ink-subtle'}>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Options */}
          <div className="space-y-1.5 pt-2 border-t border-rule">
            <p className="text-xs font-semibold text-ink-muted mb-1">Оформление под карандаш</p>
            <button
              type="button"
              onClick={() => setIncludePencilLines((v) => !v)}
              className="w-full flex items-center gap-2.5 py-1.5 text-left text-xs text-ink hover:text-crimson-text transition-colors"
            >
              <span
                className={`w-4 h-4 border flex items-center justify-center shrink-0 transition-colors ${
                  includePencilLines ? 'bg-crimson border-crimson text-white' : 'border-rule-strong bg-paper'
                }`}
              >
                {includePencilLines && <Check className="w-3 h-3" />}
              </span>
              <span>Пустые строки и поля для записи карандашом</span>
            </button>

            {pages.spellCards && (
              <button
                type="button"
                onClick={() => setFillBlankSpellCards((v) => !v)}
                className="w-full flex items-center gap-2.5 py-1.5 text-left text-xs text-ink hover:text-crimson-text transition-colors"
              >
                <span
                  className={`w-4 h-4 border flex items-center justify-center shrink-0 transition-colors ${
                    fillBlankSpellCards ? 'bg-crimson border-crimson text-white' : 'border-rule-strong bg-paper'
                  }`}
                >
                  {fillBlankSpellCards && <Check className="w-3 h-3" />}
                </span>
                <span>Добивать лист пустыми карточками</span>
              </button>
            )}

            {portraitSrc && (
              <button
                type="button"
                onClick={() => setShowPortrait((v) => !v)}
                className="w-full flex items-center gap-2.5 py-1.5 text-left text-xs text-ink hover:text-crimson-text transition-colors"
              >
                <span
                  className={`w-4 h-4 border flex items-center justify-center shrink-0 transition-colors ${
                    showPortrait ? 'bg-crimson border-crimson text-white' : 'border-rule-strong bg-paper'
                  }`}
                >
                  {showPortrait && <Check className="w-3 h-3" />}
                </span>
                <span>Показывать портрет</span>
              </button>
            )}
          </div>

          {/* Orientation */}
          <div className="space-y-2 pt-2 border-t border-rule">
            <p className="text-xs font-semibold text-ink-muted">Ориентация листа (A4)</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'portrait', label: 'Книжная' },
                  { id: 'landscape', label: 'Альбомная' },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setOrientation(o.id)}
                  className={`py-2 px-3 text-xs font-medium border transition-colors ${
                    orientation === o.id
                      ? 'border-crimson bg-crimson-soft text-crimson-text'
                      : 'border-rule bg-paper text-ink-muted hover:text-ink'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* Color mode */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-muted">Цветовая тема печати</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'color', label: 'Цветная' },
                  { id: 'bw', label: 'Ч/Б эконом.' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setColorMode(m.id)}
                  className={`py-2 px-3 text-xs font-medium border transition-colors ${
                    colorMode === m.id
                      ? 'border-crimson bg-crimson-soft text-crimson-text'
                      : 'border-rule bg-paper text-ink-muted hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scale & Margins */}
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-ink-muted">Масштаб превью</span>
              <select
                value={scalePct}
                onChange={(e) => setScalePct(Number(e.target.value))}
                className="w-full px-2.5 py-2 border border-rule bg-paper text-xs text-ink font-mono tabular-nums"
              >
                <option value={65}>65%</option>
                <option value={80}>80%</option>
                <option value={90}>90%</option>
                <option value={100}>100%</option>
                <option value={110}>110%</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-ink-muted">Поля листа</span>
              <select
                value={marginMm}
                onChange={(e) => setMarginMm(Number(e.target.value))}
                className="w-full px-2.5 py-2 border border-rule bg-paper text-xs text-ink font-mono tabular-nums"
              >
                <option value={7}>7 мм (максим. место)</option>
                <option value={10}>10 мм (станд.)</option>
                <option value={14}>14 мм (широкие)</option>
              </select>
            </label>
          </div>

          {printHint && (
            <p className="text-[11px] leading-relaxed text-ink-muted p-3 border border-rule bg-paper">
              {printHint}
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="p-5 border-t border-rule space-y-2.5 bg-surface">
          <button
            type="button"
            onClick={handleTriggerPrint}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-crimson text-white text-sm font-medium hover:bg-crimson-hover transition-colors"
          >
            <Printer className="w-4 h-4" />
            Печатать / Сохранить PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadPrintableHtml}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-rule bg-paper text-ink text-xs font-medium hover:border-rule-strong transition-colors"
          >
            <Download className="w-4 h-4" />
            Скачать HTML для печати
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-xs text-ink-muted hover:text-ink transition-colors"
          >
            Закрыть
          </button>
        </div>
      </aside>

      {/* Right Scrollable A4 Multi-Page Preview */}
      <div
        id="dnd-print-viewport"
        className="flex-1 overflow-auto p-4 sm:p-8 bg-[#161412] flex justify-center items-start"
      >
        <div
          id="dnd-print-scale-wrap"
          style={{
            transform: `scale(${scaleFactor})`,
            transformOrigin: 'top center',
            width: pageW,
            marginBottom: `${Math.max(0, (scaleFactor - 1) * 240)}px`,
          }}
        >
          <div
            id="dnd-print-sheet"
            className={`flex flex-col gap-6 ${colorMode === 'bw' ? 'print-bw' : ''}`}
          >
            {/* =========================================================== */}
            {/* PAGE 1 — ОСНОВНОЙ БОЕВОЙ ЛИСТ ПЕРСОНАЖА                     */}
            {/* =========================================================== */}
            {pages.main && (
              <article
                className={`sheet-page sheet-page--${orientation} print-page bg-white text-[#141210] shadow-2xl border border-neutral-300 print:shadow-none print:border-0 flex flex-col justify-between ${orientation === 'portrait' ? 'overflow-hidden' : ''}`}
                style={pageStyle}
              >
                <div className="grid grid-cols-12 gap-2.5 flex-1 min-h-0 overflow-hidden items-start">
                  {/* LEFT 8 COLUMNS: Character Header + Columns 1 & 2 */}
                  <div className="col-span-8 space-y-2 min-w-0">
                    {/* Classic D&D 5e Archival Masthead */}
                    <header className={`pb-1.5 border-b-2 ${accentBorder} space-y-1.5`}>
                      <div className="flex items-baseline justify-between gap-2 border-b border-neutral-300 pb-0.5">
                        <h1 className="font-serif text-[26px] font-bold leading-none tracking-tight text-black truncate">
                          {character.name || 'Безымянный герой'}
                        </h1>
                        <span className={`font-serif text-[9px] font-bold uppercase tracking-[0.14em] shrink-0 ${accentText}`}>
                          D&amp;D 5e · Лист персонажа
                        </span>
                      </div>

                      <div className={`grid grid-cols-3 gap-x-2.5 gap-y-1 border ${frameBorder} px-2 py-1 ${accentBg}`}>
                        <div className="min-w-0">
                          <p className="text-[9.5px] font-bold text-black border-b border-neutral-300/80 truncate leading-tight">
                            {cls.name}{character.subclassName ? ` (${character.subclassName})` : ''} · {character.level} ур.
                          </p>
                          <p className="text-[6.2px] uppercase tracking-wider text-neutral-500">Класс и уровень</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[9.5px] font-semibold text-black border-b border-neutral-300/80 truncate leading-tight">
                            {bg?.name || ' '}
                          </p>
                          <p className="text-[6.2px] uppercase tracking-wider text-neutral-500">Предыстория</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[9.5px] font-semibold text-black border-b border-neutral-300/80 truncate leading-tight">
                            {character.playerName || ' '}
                          </p>
                          <p className="text-[6.2px] uppercase tracking-wider text-neutral-500">Имя игрока</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[9.5px] font-semibold text-black border-b border-neutral-300/80 truncate leading-tight">
                            {race.name}{character.subraceName ? ` (${character.subraceName})` : ''}
                          </p>
                          <p className="text-[6.2px] uppercase tracking-wider text-neutral-500">Раса и подраса</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[9.5px] font-semibold text-black border-b border-neutral-300/80 truncate leading-tight">
                            {character.alignment || ' '}
                          </p>
                          <p className="text-[6.2px] uppercase tracking-wider text-neutral-500">Мировоззрение</p>
                        </div>
                        <div className="min-w-0">
                          <p className="font-mono text-[9.5px] font-semibold text-black border-b border-neutral-300/80 truncate leading-tight tabular-nums">
                            {character.experience.toLocaleString('ru-RU')}{' '}
                            <span className="text-[7px] font-normal text-neutral-500">
                              / {getNextLevelExperience(character.level)?.toLocaleString('ru-RU') ?? 'МАКС.'}
                            </span>
                          </p>
                          <p className="text-[6.2px] uppercase tracking-wider text-neutral-500">Опыт (XP) / след. ур.</p>
                        </div>
                      </div>
                    </header>

                    {/* Columns 1 & 2 */}
                    <div className="grid grid-cols-2 gap-2.5 items-start">
                      {/* COLUMN 1: Abilities, Inspiration, Prof Bonus, Saves, Skills, Passive, Languages */}
                      <div className="space-y-1.5 min-w-0">
                      {/* 6 Ability Plaques */}
                      <div className="grid grid-cols-3 gap-1">
                        {ABILITIES.map((ab) => {
                          const score = getTotalAbilityScore(character, ab.key);
                          const mod = getAbilityMod(score);
                          return (
                            <div key={ab.key} className={`border ${frameBorder} bg-white text-center overflow-hidden`}>
                              <p className={`${accentBg} border-b border-neutral-300 py-[2px] text-[6.3px] font-bold uppercase tracking-wider ${accentText} leading-none`}>
                                {ab.label}
                              </p>
                              <p className="font-mono text-[17px] font-bold text-black leading-tight tabular-nums mt-0.5">
                                {formatMod(mod)}
                              </p>
                              <p className={`font-mono text-[8.5px] font-bold text-neutral-800 border ${frameBorder} ${accentBg} mx-2 mb-1 leading-tight tabular-nums`}>
                                {score}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {/* Inspiration & Proficiency Bonus */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className={`border ${frameBorder} px-2 py-1 flex items-center justify-between gap-1 ${accentBg}`}>
                          <span className="text-[6.8px] font-bold uppercase tracking-wide leading-tight text-neutral-700">Вдохновение</span>
                          <span className="font-mono text-[13px] font-bold text-black leading-none">
                            {character.inspiration ? '☑' : '☐'}
                          </span>
                        </div>
                        <div className={`border ${frameBorder} px-2 py-1 flex items-center justify-between gap-1 ${accentBg}`}>
                          <span className="text-[6.8px] font-bold uppercase tracking-wide leading-tight text-neutral-700">Бонус маст.</span>
                          <span className={`font-mono text-[13px] font-bold tabular-nums leading-none ${accentText}`}>+{pb}</span>
                        </div>
                      </div>

                      {/* Saving Throws */}
                      <section className={`border ${frameBorder} p-1.5`}>
                        <h2 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          Спасброски
                        </h2>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-[1px]">
                          {ABILITIES.map((ab) => {
                            const prof = character.savingThrowProficiencies.includes(ab.key);
                            const bonus = computeSaveBonus(character, ab.key);
                            return (
                              <div key={ab.key} className="flex items-center justify-between text-[8.5px] leading-snug">
                                <span className="flex items-center gap-1 min-w-0">
                                  <span className={`font-mono text-[8px] ${prof ? accentText : 'text-neutral-400'}`}>
                                    {prof ? '◆' : '◇'}
                                  </span>
                                  <span className={prof ? 'font-bold text-black' : 'text-neutral-700'}>{ab.short}</span>
                                </span>
                                <span className="font-mono font-semibold text-black border-b border-neutral-300 min-w-[20px] text-center tabular-nums">
                                  {formatMod(bonus)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      {/* 18 Skills */}
                      <section className={`border ${frameBorder} p-1.5`}>
                        <div className={`flex items-baseline justify-between ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          <h2 className={`font-serif text-[9px] font-bold tracking-wide ${accentText}`}>Навыки (18)</h2>
                          <span className="text-[6.2px] text-neutral-500">◆ вл. · ★ ×2</span>
                        </div>
                        <div className="space-y-1">
                          {ABILITIES.map((ab) => {
                            const groupSkills = SKILLS.filter((sk) => sk.ability === ab.key);
                            if (groupSkills.length === 0) return null;
                            const abMod = getAbilityMod(getTotalAbilityScore(character, ab.key));

                            return (
                              <div key={ab.key}>
                                <div className={`flex items-baseline justify-between px-1 py-[1px] ${accentBg} border-y border-neutral-300/80 text-[6.7px] font-bold uppercase tracking-wider text-neutral-700`}>
                                  <span>{ab.label} ({ab.short})</span>
                                  <span className="font-mono tabular-nums">{formatMod(abMod)}</span>
                                </div>
                                <ul>
                                  {groupSkills.map((sk) => {
                                    const prof = character.skillProficiencies.includes(sk.id);
                                    const exp = character.skillExpertise.includes(sk.id);
                                    const bonus = computeSkillBonus(character, sk.id);
                                    return (
                                      <li key={sk.id} className="flex items-center justify-between text-[8px] leading-[1.22] border-b border-neutral-100 last:border-b-0">
                                        <span className="flex items-center gap-1 min-w-0">
                                          <span className={`font-mono text-[7px] w-2.5 text-center ${prof || exp ? accentText : 'text-neutral-400'}`}>
                                            {exp ? '★' : prof ? '◆' : '◇'}
                                          </span>
                                          <span className={`truncate ${prof || exp ? 'font-bold text-black' : 'text-neutral-800'}`}>
                                            {sk.name}
                                          </span>
                                        </span>
                                        <span className="font-mono font-semibold text-black border-b border-neutral-300 min-w-[20px] text-right tabular-nums shrink-0">
                                          {formatMod(bonus)}
                                        </span>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      {/* Passive Senses */}
                      <section className={`border ${frameBorder} p-1.5 space-y-1 text-[8px]`}>
                        <h2 className={`font-serif text-[8.5px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          Пассивные чувства и зрение
                        </h2>
                        <div className="flex justify-between">
                          <span>Пасс. внимательность (МУД)</span>
                          <span className="font-mono font-bold text-black tabular-nums">{passivePerception}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Пасс. проницательность (МУД)</span>
                          <span className="font-mono font-bold text-black tabular-nums">{passiveInsight}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Пасс. анализ (ИНТ)</span>
                          <span className="font-mono font-bold text-black tabular-nums">{passiveInvestigation}</span>
                        </div>
                        <div className="flex justify-between pt-0.5 border-t border-dotted border-neutral-300 text-neutral-600">
                          <span>Тёмное / иное зрение:</span>
                          <span className="font-mono">_________ фт.</span>
                        </div>
                      </section>

                      {/* Languages & Proficiencies */}
                      <section className={`border ${frameBorder} p-1.5 text-[8px] space-y-1`}>
                        <h2 className={`font-serif text-[8.5px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          Прочие владения и языки
                        </h2>
                        <p className="leading-snug text-neutral-800">
                          <span className="font-bold text-black">Языки: </span>
                          {character.languages.length > 0 ? character.languages.join(', ') : '—'}
                        </p>
                        <p className="leading-snug text-neutral-800">
                          <span className="font-bold text-black">Владения: </span>
                          {character.otherProficiencies || '—'}
                        </p>
                        {includePencilLines && <PencilLines count={2} gap="h-[10px]" />}
                      </section>
                    </div>

                    {/* COLUMN 2: Vitals, HP, Hit Dice, Death Saves, Attacks, Class Resources, Exhaustion, Conditions, Resistances */}
                    <div className="space-y-1.5 min-w-0">
                      {/* AC / Initiative / Speed */}
                      <div className="grid grid-cols-3 gap-1.5">
                        <div className={`border-2 ${accentBorder} text-center bg-white overflow-hidden`}>
                          <p className={`${accentBg} border-b border-neutral-300 py-[2px] text-[6.5px] font-bold uppercase tracking-wider ${accentText} leading-none`}>
                            КД
                          </p>
                          <p className="font-mono text-[19px] font-bold text-black tabular-nums leading-tight mt-0.5">{ac}</p>
                          <p className="text-[6.2px] text-neutral-500 truncate px-1 pb-1">
                            {character.acOverride > 0
                              ? 'Вручную'
                              : `${armor ? armor.name : 'Без досп.'}${character.shieldEquipped ? '+щит' : ''}${character.acBonus ? ` ${formatMod(character.acBonus)}` : ''}`}
                          </p>
                        </div>
                        <div className={`border ${frameBorder} text-center bg-white overflow-hidden`}>
                          <p className={`${accentBg} border-b border-neutral-300 py-[2px] text-[6.5px] font-bold uppercase tracking-wider text-neutral-700 leading-none`}>
                            Иниц.
                          </p>
                          <p className="font-mono text-[19px] font-bold text-black tabular-nums leading-tight mt-0.5">{formatMod(init)}</p>
                          <p className="text-[6.2px] text-neutral-500 pb-1">ЛОВ {formatMod(dexMod)}</p>
                        </div>
                        <div className={`border ${frameBorder} text-center bg-white overflow-hidden`}>
                          <p className={`${accentBg} border-b border-neutral-300 py-[2px] text-[6.5px] font-bold uppercase tracking-wider text-neutral-700 leading-none`}>
                            Скорость
                          </p>
                          <p className="font-mono text-[19px] font-bold text-black tabular-nums leading-tight mt-0.5">{character.speed}</p>
                          <p className="text-[6.2px] text-neutral-500 pb-1">фт./ход</p>
                        </div>
                      </div>
                      {/* Extra speeds for pencil */}
                      <div className={`grid grid-cols-3 gap-1 text-[6.4px] text-neutral-600 text-center border border-neutral-300 py-0.5 px-1 ${accentBg}`}>
                        <span>Полёт: ____</span>
                        <span>Плав.: ____</span>
                        <span>Лаз.: ____</span>
                      </div>

                      {/* Hit Points Box (with writable area for pencil!) */}
                      <section className={`border ${frameBorder} p-1.5 space-y-1.5`}>
                        <div className={`flex items-baseline justify-between ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 text-[7.5px]`}>
                          <span className={`font-serif text-[9px] font-bold tracking-wide ${accentText}`}>Хиты и здоровье</span>
                          <span className="font-mono text-[8.5px] font-bold text-black tabular-nums">Макс: {character.hpMax}</span>
                        </div>
                        <div className="text-center py-0.5">
                          <p className={`font-mono text-[20px] font-bold tabular-nums leading-none ${accentText}`}>
                            {character.hpCurrent}
                            <span className="text-[11px] text-neutral-300 font-normal ml-2">/ _______</span>
                          </p>
                          <p className="text-[6.2px] uppercase tracking-wider text-neutral-500 mt-1">
                            Текущие хиты
                          </p>
                        </div>
                        <div className="border-t border-dotted border-neutral-400 pt-1 flex items-baseline justify-between text-[7.5px]">
                          <span className="font-bold uppercase text-[6.5px] text-neutral-600">Временные хиты</span>
                          <span className="font-mono text-[10px] font-semibold text-black tabular-nums">
                            {character.hpTemp > 0 ? `+${character.hpTemp}` : '_______'}
                          </span>
                        </div>
                      </section>

                      {/* Hit Dice & Death Saves */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <section className={`border ${frameBorder} p-1.5 text-center space-y-0.5`}>
                          <p className={`font-serif text-[8.5px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                            Кости хитов
                          </p>
                          <p className="font-mono text-[11px] font-bold text-black tabular-nums">
                            {character.level} d{cls.hitDie}
                          </p>
                          <p className="text-[7px] text-neutral-600 font-mono">
                            Ост.: {Math.max(0, character.level - character.hitDiceSpent)} / __
                          </p>
                          <p className="text-[7.5px] text-neutral-400 tracking-widest">
                            {Array.from({ length: Math.min(8, character.level) }).map((_, i) => (i < character.hitDiceSpent ? '■' : '□')).join(' ')}
                          </p>
                        </section>

                        <section className={`border ${frameBorder} p-1.5 text-[7.5px] space-y-1`}>
                          <p className={`font-serif text-[8.5px] font-bold tracking-wide text-center ${accentText} ${accentBg} border-b border-neutral-300 px-1 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                            Спасы от смерти
                          </p>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-black">Успехи</span>
                            <span className="font-mono text-[10px] tracking-widest">
                              {[0, 1, 2].map((i) => (i < character.deathSaves.successes ? '●' : '○')).join(' ')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-black">Провалы</span>
                            <span className="font-mono text-[10px] tracking-widest">
                              {[0, 1, 2].map((i) => (i < character.deathSaves.failures ? '●' : '○')).join(' ')}
                            </span>
                          </div>
                        </section>
                      </div>

                      {/* Attacks & Combat Cantrips Table (+ blank pencil rows) */}
                      <section className={`border ${frameBorder} p-1.5`}>
                        <h2 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          Атаки и заклинания
                        </h2>
                        <table className="w-full border-collapse text-[8px]">
                          <thead>
                            <tr className={`text-left text-[6.3px] uppercase text-neutral-600 ${accentBg}`}>
                              <th className="py-0.5 px-1 border border-neutral-300">Название</th>
                              <th className="py-0.5 px-1 border border-neutral-300 text-center w-9">Атака</th>
                              <th className="py-0.5 px-1 border border-neutral-300">Урон / Тип</th>
                            </tr>
                          </thead>
                          <tbody>
                            {character.attacks.map((atk) => {
                              const abMod = getAbilityMod(getTotalAbilityScore(character, atk.ability));
                              const totalHit = abMod + (atk.proficient ? pb : 0) + atk.bonus;
                              return (
                                <tr key={atk.id}>
                                  <td className="py-0.5 px-1 border border-neutral-200 leading-tight">
                                    <span className="font-bold text-black">{atk.name}</span>
                                    {atk.notes && <span className="block text-[6.5px] text-neutral-500">{atk.notes}</span>}
                                  </td>
                                  <td className="py-0.5 px-1 border border-neutral-200 text-center font-mono font-bold text-black tabular-nums">
                                    {formatMod(totalHit)}
                                  </td>
                                  <td className="py-0.5 px-1 border border-neutral-200 font-mono text-[7.5px]">
                                    {atk.damage}{abMod !== 0 ? (abMod > 0 ? `+${abMod}` : abMod) : ''}{' '}
                                    <span className="font-sans text-neutral-600">{atk.damageType}</span>
                                  </td>
                                </tr>
                              );
                            })}
                            {Array.from({ length: attackBlankRows }).map((_, idx) => (
                              <tr key={`blank-atk-${idx}`}>
                                <td className="h-[17px] border border-neutral-200" />
                                <td className="h-[17px] border border-neutral-200" />
                                <td className="h-[17px] border border-neutral-200" />
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </section>

                      {/* Class Resources Tracker (dynamic formulas for pencil / current state!) */}
                      <section className={`border ${frameBorder} p-1.5`}>
                        <h2 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          Счётчик ресурсов / зарядов
                        </h2>
                        <div className="space-y-1 text-[7.5px]">
                          {classResources.map((res) => (
                            <div key={res.id} className="flex items-center justify-between gap-1 border-b border-dotted border-neutral-300 pb-0.5">
                              <span className="font-semibold text-neutral-800 truncate">
                                {res.name}{' '}
                                <span className="font-normal text-[6px] text-neutral-500">({res.resetOn})</span>
                              </span>
                              {res.kind === 'pool' ? (
                                <span className="font-mono text-[8px] text-neutral-800 whitespace-nowrap tabular-nums">
                                  {res.spent > 0 ? res.remaining : '____'} / {res.max} {res.unitLabel}
                                </span>
                              ) : res.unlimited ? (
                                <span className="font-mono text-[8px] text-neutral-700 whitespace-nowrap">∞ неогр.</span>
                              ) : (
                                <span className="font-mono text-[8.5px] text-neutral-700 whitespace-nowrap tracking-[0.06em]">
                                  {Array.from({ length: res.max })
                                    .map((_, idx) => (idx < res.spent ? '●' : '○'))
                                    .join(' ')}
                                </span>
                              )}
                            </div>
                          ))}
                          {includePencilLines && (
                            <>
                              {[1, 2].map((i) => (
                                <div key={`res-${i}`} className="flex items-end justify-between gap-1 border-b border-dotted border-neutral-300 h-[14px]">
                                  <span className="text-[7px] text-neutral-400">________________</span>
                                  <span className="font-mono text-[8px] text-neutral-400 whitespace-nowrap">____ / ○ ○ ○</span>
                                </div>
                              ))}
                            </>
                          )}
                        </div>
                        <p className="text-[6px] text-neutral-400 mt-0.5">Формулы по классу и уровню · сброс: КО / ДО</p>
                      </section>

                      {/* Exhaustion Tracker */}
                      <section className={`border ${frameBorder} p-1.5`}>
                        <h2 className={`font-serif text-[8.5px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          Истощение (уровни 1–6)
                        </h2>
                        <div className="grid grid-cols-2 gap-x-1.5 gap-y-0.5 text-[6.8px] text-neutral-700">
                          {EXHAUSTION_NOTES.map((note) => (
                            <div key={note} className="flex items-center gap-1">
                              <span className="font-mono text-[8px] text-neutral-500">☐</span>
                              <span className="truncate">{note}</span>
                            </div>
                          ))}
                        </div>
                      </section>

                      {/* Conditions Checkboxes */}
                      <section className={`border ${frameBorder} p-1.5`}>
                        <h2 className={`font-serif text-[8.5px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          Состояния
                        </h2>
                        <div className="grid grid-cols-2 gap-x-1.5 gap-y-[1px] text-[7px]">
                          {PRINT_CONDITIONS.map((cond) => {
                            const active = character.conditions.includes(cond);
                            return (
                              <div key={cond} className="flex items-center gap-1 leading-snug">
                                <span className={`font-mono text-[8px] ${active ? accentText : 'text-neutral-400'}`}>
                                  {active ? '☑' : '☐'}
                                </span>
                                <span className={active ? 'font-bold text-black' : 'text-neutral-700'}>{cond}</span>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      {/* Resistances / Immunities / Vulnerabilities */}
                      <section className={`border ${frameBorder} p-1.5 text-[7.5px] space-y-0.5`}>
                        <h2 className={`font-serif text-[8.5px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                          Сопротивления / Иммунитеты / Уязв.
                        </h2>
                        <div className="text-neutral-600 space-y-0.5">
                          <div className="border-b border-dotted border-neutral-300 pb-0.5">Сопр.:</div>
                          <div className="border-b border-dotted border-neutral-300 pb-0.5">Иммун.:</div>
                          <div className="border-b border-dotted border-neutral-300 pb-0.5">Уязв.:</div>
                        </div>
                      </section>
                    </div>
                  </div>
                </div>

                  {/* RIGHT 4 COLUMNS: Large Portrait Frame, Personality, Features & Traits */}
                  <div className="col-span-4 space-y-1.5 min-w-0">
                    {/* Large Prominent Character Portrait (double archival frame) */}
                    {showPortrait && portraitSrc && !portraitFailed ? (
                      <section className={`border-2 ${accentBorder} p-[3px] bg-white`}>
                        <div className={`w-full h-[64mm] overflow-hidden border ${frameBorder} bg-neutral-100`}>
                          <img
                            data-print-portrait="true"
                            src={portraitSrc}
                            alt={character.name || 'Портрет персонажа'}
                            referrerPolicy="no-referrer"
                            onError={() => setPortraitFailed(true)}
                            className="w-full h-full object-cover object-top block"
                          />
                        </div>
                        <div className={`flex items-center justify-between gap-1 mt-[3px] px-1.5 py-[2px] border-t border-neutral-300 ${accentBg} text-[6.5px] uppercase tracking-wider text-neutral-600`}>
                          <span className={`font-bold shrink-0 ${accentText}`}>Портрет героя</span>
                          <span className="truncate">{race.name} · {cls.name}</span>
                        </div>
                      </section>
                    ) : showPortrait && includePencilLines ? (
                      <section className={`border border-dashed ${frameBorder} h-[44mm] flex flex-col items-center justify-center text-center p-2 ${accentBg}`}>
                        <span className="font-serif text-[10px] font-bold uppercase tracking-wider text-neutral-600">Портрет / Герб</span>
                        <span className="text-[6.5px] text-neutral-400 mt-0.5">Место для рисунка или вклейки</span>
                      </section>
                    ) : null}

                    {/* Personality 2x2 Compact Grid */}
                    <div className={`grid grid-cols-2 border ${frameBorder}`}>
                      {[
                        { label: 'Черты характера', value: character.traits },
                        { label: 'Идеалы', value: character.ideals },
                        { label: 'Привязанности', value: character.bonds },
                        { label: 'Слабости', value: character.flaws },
                      ].map((field, idx) => (
                        <div
                          key={field.label}
                          className={`p-1.5 min-h-[38px] ${idx % 2 === 0 ? 'border-r border-neutral-300' : ''} ${idx < 2 ? 'border-b border-neutral-300' : ''}`}
                        >
                          <p className={`text-[6.1px] font-bold uppercase tracking-wider ${accentText} ${accentBg} border-b border-neutral-200 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1 truncate`}>
                            {field.label}
                          </p>
                          {field.value ? (
                            <p className="text-[7.4px] text-neutral-800 whitespace-pre-wrap leading-tight">{field.value}</p>
                          ) : includePencilLines ? (
                            <PencilLines count={2} gap="h-[10px]" />
                          ) : (
                            <div className="h-3" />
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Features & Traits */}
                    <section className={`border ${frameBorder} p-1.5`}>
                      <h2 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        Умения и особенности ({character.features.length})
                      </h2>
                      <div className="space-y-0.5 text-[7.4px] leading-[1.24]">
                        {character.features.map((ft) => (
                          <p key={ft.id} className="border-b border-neutral-100 pb-0.5 last:border-b-0">
                            <span className="font-bold text-black">{ft.name}</span>
                            {ft.source && <span className="text-[6.6px] text-neutral-500"> ({ft.source})</span>}
                            {ft.description && <span className="text-neutral-800">: {ft.description}</span>}
                          </p>
                        ))}
                        {includePencilLines && (
                          <PencilLines count={Math.max(2, 8 - character.features.length * 2)} gap="h-[11px]" />
                        )}
                      </div>
                    </section>
                  </div>
                </div>

                {/* Page 1 Footer */}
                <footer className="pt-1.5 mt-1.5 border-t border-neutral-200 flex items-center justify-between text-[7px] text-neutral-400 shrink-0">
                  <span>Архив Героев · D&amp;D 5e — Основной боевой лист</span>
                  <span>{character.name || 'Герой'} · Стр. 1</span>
                </footer>
              </article>
            )}

            {/* =========================================================== */}
            {/* PAGE 2 — СНАРЯЖЕНИЕ, ВНЕШНОСТЬ, БИОГРАФИЯ, СОЮЗНИКИ, ЗАМЕТКИ*/}
            {/* =========================================================== */}
            {pages.details && (
              <article
                className={`sheet-page sheet-page--${orientation} print-page bg-white text-[#141210] shadow-2xl border border-neutral-300 print:shadow-none print:border-0 flex flex-col justify-between ${orientation === 'portrait' ? 'overflow-hidden' : ''}`}
                style={pageStyle}
              >
                <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden">
                  {/* Compact Page 2 Archival Masthead */}
                  <header className={`flex items-baseline justify-between pb-1 border-b-2 ${accentBorder}`}>
                    <div>
                      <p className={`font-serif text-[8.5px] font-bold uppercase tracking-[0.14em] ${accentText}`}>
                        Снаряжение, биография и заметки
                      </p>
                      <h2 className="font-serif text-[20px] font-bold text-black leading-none">
                        {character.name || 'Безымянный герой'}
                      </h2>
                    </div>
                    <p className="text-[8.5px] text-neutral-600">
                      {race.name} · {cls.name} · {character.level} ур. · Игрок: {character.playerName || '—'}
                    </p>
                  </header>

                  {/* Physical Appearance Metrics */}
                  <section className={`grid grid-cols-8 gap-1.5 border ${frameBorder} px-2 py-1 ${accentBg}`}>
                    {['Возраст', 'Рост', 'Вес', 'Глаза', 'Кожа', 'Волосы', 'Размер', 'Пол / Тело'].map((lbl) => (
                      <div key={lbl}>
                        <div className="h-[11px] border-b border-neutral-400" />
                        <p className="text-[6.2px] uppercase tracking-wider text-neutral-500 mt-0.5">{lbl}</p>
                      </div>
                    ))}
                  </section>

                  {/* Top Row: Currency + Carry Capacity + Attunement */}
                  <div className="grid grid-cols-12 gap-2">
                    {/* Currency */}
                    <section className={`col-span-5 border ${frameBorder} p-1.5`}>
                      <div className={`flex items-baseline justify-between ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText}`}>Монеты и капитал</h3>
                        <span className="font-mono text-[7.5px] text-neutral-600 tabular-nums">
                          ≈ {currencyTotalGp.toFixed(1)} зм
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1 text-center">
                        {[
                          { label: 'ММ', value: character.currency.cp },
                          { label: 'СМ', value: character.currency.sp },
                          { label: 'ЭМ', value: character.currency.ep },
                          { label: 'ЗМ', value: character.currency.gp },
                          { label: 'ПМ', value: character.currency.pp },
                        ].map((c) => (
                          <div key={c.label} className={`border ${frameBorder} bg-white overflow-hidden`}>
                            <p className={`${accentBg} border-b border-neutral-300 text-[6.3px] font-bold text-neutral-700 py-[1px]`}>{c.label}</p>
                            <p className="font-mono text-[10.5px] font-bold text-black tabular-nums leading-tight mt-0.5">{c.value}</p>
                            <div className="h-[6px] mx-1 mb-0.5 border-b border-dotted border-neutral-400" />
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* Carrying Capacity */}
                    <section className={`col-span-4 border ${frameBorder} p-1.5 text-[7.5px] space-y-0.5`}>
                      <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        Грузоподъёмность (СИЛ {strScore})
                      </h3>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                        <div className="flex justify-between">
                          <span>Текущий вес:</span>
                          <span className="font-mono font-bold text-black tabular-nums">{carryWeight.toFixed(1)} фн.</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Макс. (×15):</span>
                          <span className="font-mono font-bold text-black tabular-nums">{strScore * 15} фн.</span>
                        </div>
                        <div className="flex justify-between text-neutral-600">
                          <span>Перегруз (×5):</span>
                          <span className="font-mono tabular-nums">{strScore * 5} фн.</span>
                        </div>
                        <div className="flex justify-between text-neutral-600">
                          <span>Сильн. (×10):</span>
                          <span className="font-mono tabular-nums">{strScore * 10} фн.</span>
                        </div>
                        <div className="flex justify-between text-neutral-600 col-span-2 border-t border-dotted border-neutral-300 pt-0.5">
                          <span>Толкание / тяга / подъём (×30):</span>
                          <span className="font-mono tabular-nums">{strScore * 30} фн.</span>
                        </div>
                      </div>
                    </section>

                    {/* Magic Item Attunement */}
                    <section className={`col-span-3 border ${frameBorder} p-1.5 text-[7.5px] space-y-0.5`}>
                      <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        Настройка (3 слота)
                      </h3>
                      {[1, 2, 3].map((slot) => (
                        <div key={slot} className="flex items-center gap-1 h-[13px] border-b border-dotted border-neutral-400">
                          <span className="font-mono text-[8px] text-neutral-500">☐</span>
                          <span className="text-[7px] text-neutral-400">{slot}.</span>
                        </div>
                      ))}
                    </section>
                  </div>

                  {/* Inventory Table with Blank Pencil Rows */}
                  <section className={`border ${frameBorder} p-1.5`}>
                    <div className={`flex items-baseline justify-between ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                      <h3 className={`font-serif text-[9.5px] font-bold tracking-wide ${accentText}`}>
                        Снаряжение и инвентарь ({character.inventory.length})
                      </h3>
                      <span className="text-[6.8px] text-neutral-500">■ надето · □ в сумке</span>
                    </div>
                    <table className="w-full border-collapse text-[7.8px]">
                      <thead>
                        <tr className={`${accentBg} text-left text-[6.5px] uppercase text-neutral-600`}>
                          <th className="py-0.5 px-1 border border-neutral-300 w-6 text-center">Н</th>
                          <th className="py-0.5 px-1.5 border border-neutral-300">Предмет</th>
                          <th className="py-0.5 px-1 border border-neutral-300 w-10 text-center">Кол.</th>
                          <th className="py-0.5 px-1 border border-neutral-300 w-14 text-right">Вес (фн.)</th>
                          <th className="py-0.5 px-1.5 border border-neutral-300 w-44">Свойства / Заметки</th>
                        </tr>
                      </thead>
                      <tbody>
                        {character.inventory.map((item) => (
                          <tr key={item.id}>
                            <td className="py-[1.5px] px-1 border border-neutral-200 text-center font-mono">
                              {item.equipped ? '■' : '□'}
                            </td>
                            <td className="py-[1.5px] px-1.5 border border-neutral-200 font-medium text-black leading-tight">
                              {item.name}
                            </td>
                            <td className="py-[1.5px] px-1 border border-neutral-200 text-center font-mono tabular-nums">
                              {item.qty}
                            </td>
                            <td className="py-[1.5px] px-1 border border-neutral-200 text-right font-mono tabular-nums text-neutral-700">
                              {(item.weight * item.qty).toFixed(1)}
                            </td>
                            <td className="py-[1.5px] px-1.5 border border-neutral-200 text-neutral-600 text-[7.2px] leading-tight">
                              {item.notes || ''}
                            </td>
                          </tr>
                        ))}
                        {Array.from({ length: inventoryBlankRows }).map((_, i) => (
                          <tr key={`inv-blank-${i}`}>
                            <td className="h-[12px] border border-neutral-200 text-center font-mono text-[7.5px] text-neutral-300 leading-none">□</td>
                            <td className="h-[12px] border border-neutral-200" />
                            <td className="h-[12px] border border-neutral-200" />
                            <td className="h-[12px] border border-neutral-200" />
                            <td className="h-[12px] border border-neutral-200" />
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>

                  {/* Treasures & Magic Items + Appearance */}
                  <div className="grid grid-cols-12 gap-2">
                    <section className={`col-span-5 border ${frameBorder} p-1.5`}>
                      <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        Внешность и приметы
                      </h3>
                      {character.appearance ? (
                        <p className="text-[7.8px] text-neutral-800 whitespace-pre-wrap leading-snug mb-1">
                          {character.appearance}
                        </p>
                      ) : null}
                      {includePencilLines && <PencilLines count={character.appearance ? 2 : 4} gap="h-[11px]" />}
                    </section>

                    <section className={`col-span-7 border ${frameBorder} p-1.5`}>
                      <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        Сокровища, драгоценности и магические предметы
                      </h3>
                      {includePencilLines ? <PencilLines count={4} gap="h-[11px]" /> : <div className="h-12" />}
                    </section>
                  </div>

                  {/* Backstory & Allies */}
                  <div className="grid grid-cols-12 gap-2">
                    <section className={`col-span-7 border ${frameBorder} p-1.5`}>
                      <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        Предыстория и биография
                      </h3>
                      {character.backstory ? (
                        <p className="text-[7.8px] text-neutral-800 whitespace-pre-wrap leading-snug mb-1">
                          {character.backstory}
                        </p>
                      ) : null}
                      {includePencilLines && <PencilLines count={character.backstory ? 3 : 6} gap="h-[11px]" />}
                    </section>

                    <section className={`col-span-5 border ${frameBorder} p-1.5 space-y-1`}>
                      <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        Союзники, фракции и враги
                      </h3>
                      <div className={`border border-dashed border-neutral-300 h-[32px] flex items-center justify-center text-[7px] text-neutral-400 ${accentBg}`}>
                        Символ / герб организации
                      </div>
                      {includePencilLines ? <PencilLines count={3} gap="h-[11px]" /> : <div className="h-12" />}
                    </section>
                  </div>

                  {/* Campaign Notes & Quests */}
                  <section className={`border ${frameBorder} p-1.5`}>
                    <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                      Заметки кампании, задания и журнал сессий
                    </h3>
                    {character.notes ? (
                      <p className="text-[7.8px] text-neutral-800 whitespace-pre-wrap leading-snug mb-1">
                        {character.notes}
                      </p>
                    ) : null}
                    {includePencilLines ? <PencilLines count={character.notes ? 3 : 6} gap="h-[12px]" /> : <div className="h-16" />}
                  </section>
                </div>

                <footer className="pt-1.5 mt-1.5 border-t border-neutral-200 flex items-center justify-between text-[7px] text-neutral-400 shrink-0">
                  <span>Архив Героев · D&amp;D 5e — Снаряжение, биография и заметки</span>
                  <span>{character.name || 'Герой'} · Стр. 2</span>
                </footer>
              </article>
            )}

            {/* =========================================================== */}
            {/* PAGE 3 — ПОЛНЫЙ ЛИСТ ЗАКЛИНАНИЙ (0–9 КРУГИ)                 */}
            {/* =========================================================== */}
            {pages.spells && (
              <article
                className={`sheet-page sheet-page--${orientation} print-page bg-white text-[#141210] shadow-2xl border border-neutral-300 print:shadow-none print:border-0 flex flex-col justify-between ${orientation === 'portrait' ? 'overflow-hidden' : ''}`}
                style={pageStyle}
              >
                <div className="space-y-2 flex-1 min-h-0 overflow-hidden">
                  {/* Spellcasting Header */}
                  <header className={`grid grid-cols-12 gap-2.5 pb-2 border-b-2 ${accentBorder} items-end`}>
                    <div className="col-span-4">
                      <p className={`font-serif text-[8.5px] font-bold uppercase tracking-[0.14em] ${accentText}`}>
                        D&amp;D 5e · Лист заклинаний
                      </p>
                      <h2 className="font-serif text-[20px] font-bold text-black leading-none border-b border-neutral-300 pb-0.5 truncate">
                        {character.name || 'Безымянный герой'}
                      </h2>
                      <p className="text-[6.5px] uppercase text-neutral-500 mt-0.5">Заклинатель: {cls.name} ({character.level} ур.)</p>
                    </div>

                    <div className={`col-span-8 grid grid-cols-5 border ${frameBorder} divide-x divide-neutral-300 px-1 py-1.5 text-center ${accentBg}`}>
                      <div>
                        <p className="font-mono text-[13px] font-bold text-black leading-tight">
                          {spellStats.ability ? ABILITIES.find((a) => a.key === spellStats.ability)?.short : '___'}
                        </p>
                        <p className="text-[6px] uppercase text-neutral-500">Базовая хар.</p>
                      </div>
                      <div>
                        <p className={`font-mono text-[13px] font-bold leading-tight tabular-nums ${accentText}`}>
                          {spellStats.ability ? spellStats.dc : '___'}
                        </p>
                        <p className="text-[6px] uppercase text-neutral-500">СЛ спасброска</p>
                      </div>
                      <div>
                        <p className="font-mono text-[13px] font-bold text-black leading-tight tabular-nums">
                          {spellStats.ability ? formatMod(spellStats.attackBonus) : '___'}
                        </p>
                        <p className="text-[6px] uppercase text-neutral-500">Бонус атаки</p>
                      </div>
                      <div>
                        <p className="font-mono text-[11px] font-bold text-black leading-tight mt-0.5">__ / __</p>
                        <p className="text-[6px] uppercase text-neutral-500">Подготовлено</p>
                      </div>
                      <div className="px-1.5">
                        <p className="text-[8.5px] text-neutral-400 border-b border-neutral-400 h-[14px]" />
                        <p className="text-[6px] uppercase text-neutral-500 mt-0.5">Концентрация</p>
                      </div>
                    </div>
                  </header>

                  {/* Legend */}
                  <div className="flex items-center justify-between text-[7px] text-neutral-500 px-0.5">
                    <span>◆ подготовлено · ◇ известно · (К) концентрация · (Р) ритуал · (М) материал. компонент</span>
                    <span>Отмечайте потраченные ячейки карандашом: □ → ■</span>
                  </div>

                  {/* 0-9 Spell Level Grid (3 columns) */}
                  <div className="grid grid-cols-3 gap-2 items-start">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => {
                      const items = spellsByLevel[lvl] || [];
                      const maxSlots = lvl > 0 ? slotsMax[lvl] || 0 : 0;
                      const usedSlots = lvl > 0 ? character.spellSlotsUsed[String(lvl)] ?? 0 : 0;
                      const targetLines = lvl === 0 ? 7 : lvl <= 3 ? 9 : lvl <= 6 ? 7 : 5;
                      const blankCount = includePencilLines ? Math.max(2, targetLines - items.length) : 0;

                      return (
                        <section
                          key={lvl}
                          className={`border ${frameBorder} p-1.5 ${lvl === 0 ? 'col-span-3 sm:col-span-1' : ''}`}
                        >
                          <div className={`flex items-center justify-between gap-1 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1 border-b border-neutral-300 ${accentBg}`}>
                            <span className={`font-serif text-[9px] font-bold tracking-wide ${accentText}`}>
                              {lvl === 0 ? 'Заговоры (0)' : `${lvl}-й круг`}
                            </span>
                            {lvl > 0 && (
                              <span className="font-mono text-[8px] text-neutral-700 tabular-nums whitespace-nowrap">
                                Яч.: {maxSlots > 0 ? (
                                  <>
                                    {maxSlots}{' '}
                                    {Array.from({ length: maxSlots }).map((_, i) => (i < usedSlots ? '■' : '□')).join('')}
                                  </>
                                ) : (
                                  '__ □ □ □ □'
                                )}
                              </span>
                            )}
                          </div>

                          <div className="space-y-[2px]">
                            {items.map((sp) => (
                              <div key={sp.id} className="text-[7.8px] leading-tight border-b border-dotted border-neutral-300 pb-[2px]">
                                <span className={`font-mono text-[7px] mr-0.5 ${sp.prepared || lvl === 0 ? accentText : 'text-neutral-400'}`}>
                                  {sp.prepared || lvl === 0 ? '◆' : '◇'}
                                </span>
                                <span className="font-semibold text-black">{sp.name}</span>
                                <span className="text-[6.6px] text-neutral-500">
                                  {sp.concentration ? ' (К)' : ''}
                                  {sp.ritual ? ' (Р)' : ''}
                                  {sp.components.includes('М') ? ' (М)' : ''}
                                  {' · '}{sp.range}
                                </span>
                              </div>
                            ))}
                            {Array.from({ length: blankCount }).map((_, idx) => (
                              <div
                                key={`sp-blank-${lvl}-${idx}`}
                                className="flex items-center gap-1 h-[13px] border-b border-dotted border-neutral-300"
                              >
                                <span className="font-mono text-[7px] text-neutral-300">◇</span>
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    })}

                    {/* Material Components & Spell Notes Box */}
                    <section className={`col-span-2 border ${frameBorder} p-1.5`}>
                      <h3 className={`font-serif text-[9px] font-bold tracking-wide ${accentText} ${accentBg} border-b border-neutral-300 px-1.5 py-[1px] -mx-1.5 -mt-1.5 mb-1`}>
                        Ценные материальные компоненты и особые заметки о магии
                      </h3>
                      {includePencilLines ? <PencilLines count={4} gap="h-[13px]" /> : <div className="h-12" />}
                    </section>
                  </div>
                </div>

                <footer className="pt-1.5 mt-1.5 border-t border-neutral-200 flex items-center justify-between text-[7px] text-neutral-400 shrink-0">
                  <span>Архив Героев · D&amp;D 5e — Лист заклинаний (0–9 круги)</span>
                  <span>{character.name || 'Герой'} · Стр. 3</span>
                </footer>
              </article>
            )}

            {/* =========================================================== */}
            {/* PAGES 4+ — КАРТОЧКИ ЗАКЛИНАНИЙ ДЛЯ ВЫРЕЗАНИЯ (3×3 / 4×2)    */}
            {/* =========================================================== */}
            {pages.spellCards && spellCardPages.length > 0 && (
              <SpellCardsPages
                pages={spellCardPages}
                orientation={orientation}
                colorMode={colorMode}
                marginMm={marginMm}
                characterName={character.name}
                startPageNumber={sheetPageCount + 1}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
