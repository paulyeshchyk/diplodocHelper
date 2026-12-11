// @ts-nocheck
'use strict';
const { computeFootnoteRenumbering } = require('../reindexer/reindexer.footnotes.js');

function run(opts) {
    const { fullText, selectionStart, selectionEnd, footnoteContent } = opts;

    if (!fullText || selectionStart === undefined || selectionEnd === undefined || !footnoteContent) {
        throw new Error('footnote.add: missing required options');
    }

    const plan = computeFootnoteRenumbering(fullText);
    const uniqueBefore = new Set();
    for (const r of plan.refs) {
        if (r.index >= selectionEnd) break;
        uniqueBefore.add(r.id);
    }
    const newNumber = uniqueBefore.size + 1;
    const edits = [];

    // 1. Добавляем ссылку после выделения
    edits.push({ index: selectionEnd, length: 0, replacement: `[^${newNumber}]` });

    // 2. Обновляем существующие ссылки вне выделения
    for (const r of plan.refs) {
        if (r.index >= selectionStart && r.index + r.length <= selectionEnd) continue;
        const baseNum = plan.idToNewNumber.get(r.id);
        if (baseNum === undefined) continue;
        const shifted = baseNum >= newNumber ? baseNum + 1 : baseNum;
        if (String(shifted) !== r.id) {
            edits.push({ index: r.index, length: r.length, replacement: `[^${shifted}]` });
        }
    }

    // 3. Добавляем или обновляем определения сносок
    if (plan.defs.length > 0 && plan.reorderInfo.canReorder) {
        const finalDefs = [];
        for (const d of plan.newDefs) {
            if (d.content === null) continue;
            const baseNum = Number(d.id);
            const shifted = baseNum >= newNumber ? baseNum + 1 : baseNum;
            finalDefs.push({ num: shifted, content: d.content });
        }
        finalDefs.push({ num: newNumber, content: footnoteContent });
        finalDefs.sort((a, b) => a.num - b.num);
        const blockContent = finalDefs.map(d => `[^${d.num}]: ${d.content}`).join('\n');
        edits.push({
            index: plan.reorderInfo.blockStart,
            length: plan.reorderInfo.blockEnd - plan.reorderInfo.blockStart,
            replacement: blockContent,
        });
    } else if (plan.defs.length > 0) {
        for (const d of plan.defs) {
            const baseNum = plan.idToNewNumber.get(d.id);
            if (baseNum === undefined) continue;
            const shifted = baseNum >= newNumber ? baseNum + 1 : baseNum;
            if (String(shifted) !== d.id) {
                edits.push({ index: d.index, length: d.length, replacement: `[^${shifted}]: ${d.content}` });
            }
        }
        const lastDef = plan.defs[plan.defs.length - 1];
        edits.push({
            index: lastDef.index + lastDef.length,
            length: 0,
            replacement: `\n[^${newNumber}]: ${footnoteContent}`,
        });
    } else {
        const prefix = fullText.endsWith('\n\n') ? '' : fullText.endsWith('\n') ? '\n' : '\n\n';
        edits.push({
            index: fullText.length,
            length: 0,
            replacement: `${prefix}[^${newNumber}]: ${footnoteContent}\n`,
        });
    }

    // Сортируем правки в обратном порядке, чтобы индексы не съехали
    edits.sort((a, b) => b.index - a.index);

    return { edits, newNumber };
}

module.exports = { run };