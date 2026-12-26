import { Character } from '../types/dnd';

const LOCAL_STORAGE_KEY = 'dnd_archive_heroes_local_v1';
const LEGACY_SAMPLE_IDS = new Set(['sample_torvald', 'sample_lira', 'sample_elarion']);

export function loadLocalCharacters(): Character[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const filtered = parsed.filter((c) => c && typeof c.id === 'string' && !LEGACY_SAMPLE_IDS.has(c.id));
    if (filtered.length !== parsed.length) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
    }
    return filtered;
  } catch {
    return [];
  }
}

export function saveLocalCharacters(list: Character[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function exportCharacterJson(character: Character): void {
  const blob = new Blob([JSON.stringify(character, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = (character.name || 'hero').toLowerCase().replace(/\s+/g, '_').replace(/[^a-zа-яё0-9_-]/gi, '');
  a.href = url;
  a.download = `${slug || 'character'}_dnd5e.json`;
  a.click();
  URL.revokeObjectURL(url);
}
