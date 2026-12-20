// src/plugins/content/append.toc.js
// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');
const {
    TocYamlEnsureExists,
    TocYamlAddItem,
    TocYamlMakeFolderItem,
    TocYamlMakeFileItem,
    FolderIndexYamlCreate,
    FolderIndexMdCreate,
} = require('../utils/yaml.base.js');

/** Человекочитаемое имя из имени файла/папки. */
function humanize(name) {
    const base = name.replace(/\.(md|markdown|ya?ml)$/i, '');
    const spaced = base
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .trim();
    if (!spaced) return name;
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Рекурсивно обеспечить toc.yaml (+ index.yaml, index.md) в папке
 * и всех потомках. Только что созданные toc.yaml сразу наполняем
 * прямыми детьми.
 */
function ensureFolderTocRecursive({ folderPath, dryRun, ui }) {
    const tocPath = path.join(folderPath, 'toc.yaml');
    const wasCreated = !fs.existsSync(tocPath);
    const folderName = path.basename(folderPath);

    if (wasCreated) {
        if (dryRun) {
            ui.info(
                `[content-append] (dryRun) создать toc.yaml + index.yaml + index.md ` +
                `в ${folderPath}`,
            );
        } else {
            TocYamlEnsureExists(folderPath, humanize(folderName));
            FolderIndexYamlCreate(folderPath, folderName);
            FolderIndexMdCreate(folderPath, folderName);
            ui.info(
                `[content-append] созданы toc.yaml, index.yaml, index.md ` +
                `в ${folderPath}`,
            );
        }
    }

    let entries = [];
    try {
        entries = fs.readdirSync(folderPath, { withFileTypes: true });
    } catch {
        return;
    }

    const filtered = entries
        .filter((e) => !e.name.startsWith('.'))
        .filter((e) => e.name !== '_assets')
        .filter((e) => e.name !== 'toc.yaml')
        .filter((e) => e.name !== 'index.md')
        .filter((e) => e.name !== 'index.yaml');

    const files = filtered
        .filter((e) => e.isFile() && /\.md$/i.test(e.name))
        .sort((a, b) => a.name.localeCompare(b.name));
    const folders = filtered
        .filter((e) => e.isDirectory())
        .sort((a, b) => a.name.localeCompare(b.name));

    // Наполняем только новосозданный toc.yaml
    if (wasCreated && !dryRun) {
        for (const f of files) {
            TocYamlAddItem(
                tocPath,
                TocYamlMakeFileItem(humanize(f.name), f.name),
            );
        }
        for (const d of folders) {
            TocYamlAddItem(
                tocPath,
                TocYamlMakeFolderItem(humanize(d.name), d.name),
            );
        }
    }

    // Рекурсия по дочерним папкам
    for (const d of folders) {
        ensureFolderTocRecursive({
            folderPath: path.join(folderPath, d.name),
            dryRun,
            ui,
        });
    }
}

module.exports = { humanize, ensureFolderTocRecursive };