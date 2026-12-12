// @ts-nocheck
'use strict';

/**
 * Приводит индекс к массиву чисел. '58' → [58], '58.1' → [58,1].
 * @param {string|undefined} index
 * @returns {number[]|null}
 */
function parseIndex(index) {
    if (!index || typeof index !== 'string') return null;
    const trimmed = index.trim();
    if (!/^\d+(\.\d+)*$/.test(trimmed)) return null;
    return trimmed.split('.').map(Number);
}

/**
 * Сравнение двух массивов-индексов. -1/0/1.
 * @param {number[]} a
 * @param {number[]} b
 */
function compareParsed(a, b) {
    const max = Math.max(a.length, b.length);
    for (let i = 0; i < max; i++) {
        const ai = i < a.length ? a[i] : 0;
        const bi = i < b.length ? b[i] : 0;
        if (ai !== bi) return ai < bi ? -1 : 1;
    }
    return 0;
}

/**
 * Определяет позицию для вставки новой/перемещаемой секции.
 *
 * Правило: вставить ПЕРЕД первым sibling'ом, у которого индекс ≥ target.
 * Если такого нет — в конец.
 *
 * @param {Array<{ index: string }>} siblings — в порядке toc.yaml
 * @param {string} targetIndex — '' если секция без индекса
 * @returns {{
 *   position: number,
 *   reason: 'empty' | 'invalid' | 'before-match' | 'append',
 *   warning?: string,
 * }}
 */
function findInsertPosition(siblings, targetIndex) {
    if (!targetIndex || targetIndex.trim() === '') {
        return { position: siblings.length, reason: 'empty' };
    }
    const targetParsed = parseIndex(targetIndex);
    if (!targetParsed) {
        return {
            position: siblings.length,
            reason: 'invalid',
            warning: `Индекс "${targetIndex}" не является числовым — элемент добавлен в конец`,
        };
    }

    for (let i = 0; i < siblings.length; i++) {
        const sibParsed = parseIndex(siblings[i].index);
        if (!sibParsed) continue;                  // Page без префикса — пропускаем
        if (compareParsed(sibParsed, targetParsed) >= 0) {
            return { position: i, reason: 'before-match' };
        }
    }
    return { position: siblings.length, reason: 'append' };
}

module.exports = { findInsertPosition, parseIndex, compareParsed };