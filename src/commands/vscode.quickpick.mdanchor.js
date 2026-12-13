const { translate, nls_ts } = require('../nls_ts');
const { isDiplodocSection } = require('../plugins/utils/path.directory');
const { IndexMdEntryReadIndex } = require('../plugins/utils/md.index.entry');   // проверить путь
const { parseIndex, compareParsed } = require('../plugins/utils/position.algorithm');
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
/**
 * Выбор позиции вставки
 * @param {string} targetDir
 * @param {string} movingSectionName
 * @returns {Promise<import('../plugins/utils/yaml.toc.entry.js').InsertTocPosition | null>}
 */
async function selectInsertPosition(targetDir, movingSectionName) {
    const siblings = fs.readdirSync(targetDir, { withFileTypes: true })
        .filter(e => e.isDirectory() && isDiplodocSection(path.join(targetDir, e.name)) && e.name !== movingSectionName)
        .map(e => {
            const idx = IndexMdEntryReadIndex(path.join(targetDir, e.name)) || '';
            return { name: e.name, idx, parsed: parseIndex(idx) };
        })
        .sort((a, b) => {
            if (a.parsed && b.parsed) return compareParsed(a.parsed, b.parsed);
            if (a.parsed) return -1;
            if (b.parsed) return 1;
            return a.name.localeCompare(b.name);
        });

    const items = siblings.map(s => ({
        label: translate(nls_ts.plugin.section.move.label.after, s.name),
        description: s.idx ? `[${s.idx}]` : '',
        position: 'after',
        afterName: s.name,
    }));

    const options = [
        {
            label: translate(nls_ts.plugin.section.move.placeholder.start),
            position: 'start',
        },
        ...items,
        {
            label: translate(nls_ts.plugin.section.move.placeholder.end),
            position: 'end',
        },
    ];

    const selected = await vscode.window.showQuickPick(options, {
        placeHolder: translate(nls_ts.plugin.section.move.placeholder.target, movingSectionName),
    });

    return selected || null;
}

module.exports = { selectInsertPosition };
