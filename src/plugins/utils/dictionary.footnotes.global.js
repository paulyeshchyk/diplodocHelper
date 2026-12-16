// @ts-nocheck
// src/plugins/utils/dictionary.footnotes.global.js
'use strict';

/**
 * Сноски записи словаря (gosts / terms / abbrs …) при СКВОЗНОЙ нумерации.
 *
 * Формат записи:
 *   поля (code/title/description …) содержат маркеры `[^N]`, N — сквозной номер;
 *   `footNotes: [t0, t1, …]` — тексты по порядку; номер i-й сноски = base + i,
 *   где base — первый номер диапазона записи (см. getEntryFootnoteBase).
 * Диапазон записи всегда непрерывный: base … base+footNotes.length-1.
 */

const DEFAULT_FIELDS = ['code', 'title', 'description'];

/**
 * Все номера маркеров в полях, по порядку полей и позиции в тексте.
 * @param {{ [x: string]: any; }} entry
 * @param {string[]} fields
 */
function collectMarkerNumbers(entry, fields) {
  const nums = [];
  for (const f of fields) {
    const text = entry && entry[f];
    if (typeof text !== 'string') continue;
    for (const m of text.matchAll(/\[\^(\d+)\]/g)) nums.push(parseInt(m[1], 10));
  }
  return nums;
}

/**
 * Первый номер диапазона записи.
 * Берётся кандидат (один из встреченных номеров), чей диапазон
 * [b, b+len-1] накрывает больше всего маркеров; при равенстве — меньший.
 * Так одиночный «висячий» маркер не ломает определение базы.
 * @param {any} entry
 * @param {string[]} [fields]
 * @returns {number | null} null — если нет ни сносок, ни маркеров
 */
function getEntryFootnoteBase(entry, fields = DEFAULT_FIELDS) {
  const len = Array.isArray(entry && entry.footNotes) ? entry.footNotes.length : 0;
  const nums = collectMarkerNumbers(entry, fields);
  if (len === 0 || nums.length === 0) return null;

  let best = null;
  let bestCover = -1;
  for (const b of [...new Set(nums)].sort((x, y) => x - y)) {
    const cover = nums.filter(n => n >= b && n < b + len).length;
    if (cover > bestCover) { best = b; bestCover = cover; }
  }
  return best;
}

/**
 * Переиндексация сносок записи: выше поле (по `fieldOrder`) → меньше номер;
 * внутри поля — по позиции маркера. `footNotes` перестраивается.
 * Сноски без маркера уходят в конец диапазона (не теряются).
 * Маркеры вне диапазона записи не трогаются.
 *
 * @param {any} entry — мутируется
 * @param {string[]} [fieldOrder] поля в порядке следования в YAML
 * @param {number} [startNumber] первый номер для записи; без него — прежний base
 *                               (режим редактора: диапазон остаётся на месте)
 * @returns {{ map: Map<number, number>, from: number, count: number }}
 *          map: старый номер маркера → новый
 */
function reindexEntryFootnotes(entry, fieldOrder, startNumber) {
  const notes = entry && entry.footNotes;
  if (!Array.isArray(notes) || notes.length === 0) {
    return { map: new Map(), from: Number.isFinite(startNumber) ? startNumber : 1, count: 0 };
  }
  const fields = Array.isArray(fieldOrder) && fieldOrder.length ? fieldOrder : DEFAULT_FIELDS;
  const base = getEntryFootnoteBase(entry, fields) ?? 1;
  const from = Number.isFinite(startNumber) ? startNumber : base;

  const order = [];            // order[newIdx] = старый индекс (0-based) в footNotes
  const oldToIdx = new Map();  // старый номер маркера → новый индекс

  for (const f of fields) {
    const text = entry[f];
    if (typeof text !== 'string') continue;
    for (const m of text.matchAll(/\[\^(\d+)\]/g)) {
      const oldN = parseInt(m[1], 10);
      const rel = oldN - base;
      if (rel < 0 || rel >= notes.length || oldToIdx.has(oldN)) continue;
      order.push(rel);
      oldToIdx.set(oldN, order.length - 1);
    }
  }
  for (let rel = 0; rel < notes.length; rel++) {
    if (oldToIdx.has(base + rel)) continue;
    order.push(rel);
    oldToIdx.set(base + rel, order.length - 1);
  }

  for (const f of fields) {
    if (typeof entry[f] !== 'string') continue;
    entry[f] = entry[f].replace(/\[\^(\d+)\]/g, (match, nStr) => {
      const idx = oldToIdx.get(parseInt(nStr, 10));
      return idx === undefined ? match : `[^${from + idx}]`;
    });
  }
  entry.footNotes = order.map(rel => notes[rel]);

  const map = new Map();
  for (const [oldN, idx] of oldToIdx) map.set(oldN, from + idx);
  return { map, from, count: notes.length };
}

module.exports = { DEFAULT_FIELDS, collectMarkerNumbers, getEntryFootnoteBase, reindexEntryFootnotes };