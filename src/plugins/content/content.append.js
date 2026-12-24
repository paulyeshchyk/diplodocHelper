// src/plugins/content/append.js
// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');
const { resolveModuleUi } = require('../utils/module-ui.js');
const {
    TocYamlEnsureExists,
    TocYamlAddItem,
    TocYamlMakeFolderItem,
    TocYamlMakeFileItem,
    FolderIndexYamlCreate,
    FolderIndexMdCreate,
} = require('../utils/yaml.base.js');
const { humanize, ensureFolderTocRecursive } = require('./content.append.toc.js');

/**
 * @param {Record<string, unknown>} opts
 */
async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const dryRun = Boolean(options.dryRun);

    const fsPath = options.fsPath || (options.uri && options.uri.fsPath);
    if (!fsPath) {
        ui.warn('[content-append] не указан путь (fsPath/uri)');
        return;
    }
    if (!fs.existsSync(fsPath)) {
        ui.warn(`[content-append] путь не существует: ${fsPath}`);
        return;
    }

    const stat = fs.statSync(fsPath);
    if (stat.isDirectory()) {
        handleFolder({ folderPath: fsPath, dryRun, ui, options });
    } else {
        handleFile({ filePath: fsPath, dryRun, ui, options });
    }
}

/**
 * Файл → добавляем в toc.yaml его родительской папки.
 * Если toc.yaml родителя нет — создаём toc.yaml + index.yaml + index.md.
 */
function handleFile({ filePath, dryRun, ui, options }) {
    if (!/\.md$/i.test(filePath)) {
        ui.warn(`[content-append] файл не .md — пропуск: ${path.basename(filePath)}`);
        return;
    }

    const parentDir = path.dirname(filePath);
    const parentName = path.basename(parentDir);
    const tocPath = resolveTargetToc(options, parentDir);

    ensureTrioInFolder({ folderPath: parentDir, tocPath, dryRun, ui });

    const item = TocYamlMakeFileItem(
        humanize(path.basename(filePath)),
        path.basename(filePath),
    );

    if (dryRun) {
        ui.info(`[content-append] (dryRun) +${item.href} → ${tocPath}`);
        return;
    }

    const res = TocYamlAddItem(tocPath, item);
    if (res.added) {
        ui.info(`[content-append] +${item.href} → ${tocPath}`);
    } else if (res.reason === 'already-exists') {
        ui.info(`[content-append] уже в toc: ${item.href}`);
    } else {
        ui.warn(`[content-append] не удалось добавить ${item.href}: ${res.reason}`);
    }
}

/**
 * Папка → (1) добавляем её в toc.yaml родителя (создавая при необходимости
 * трио в родителе), (2) рекурсивно обеспечиваем toc.yaml + index.yaml
 * + index.md внутри папки и всех потомков.
 */
function handleFolder({ folderPath, dryRun, ui, options }) {
    const parentDir = path.dirname(folderPath);
    const folderName = path.basename(folderPath);
    const isFsRoot = parentDir === path.parse(parentDir).root;

    if (!isFsRoot) {
        const tocPath = resolveTargetToc(options, parentDir);
        ensureTrioInFolder({ folderPath: parentDir, tocPath, dryRun, ui });

        const item = TocYamlMakeFolderItem(humanize(folderName), folderName);

        if (dryRun) {
            ui.info(`[content-append] (dryRun) +${item.href} → ${tocPath}`);
        } else {
            const res = TocYamlAddItem(tocPath, item);
            if (res.added) {
                ui.info(`[content-append] +${item.href} → ${tocPath}`);
            } else if (res.reason === 'already-exists') {
                ui.info(`[content-append] уже в toc: ${item.href}`);
            } else {
                ui.warn(`[content-append] не удалось добавить ${item.href}: ${res.reason}`);
            }
        }
    } else {
        ui.warn('[content-append] папка лежит в корне ФС — родительский toc.yaml не трогаем');
    }

    // Рекурсия: toc.yaml + index.yaml + index.md в самой папке и всех потомках
    ensureFolderTocRecursive({ folderPath, dryRun, ui });
}

/**
 * Если по указанному tocPath файла ещё нет — создаём в его папке
 * toc.yaml + index.yaml + index.md. Если toc.yaml уже есть — ничего
 * не делаем (index-файлы не трогаем).
 */
function ensureTrioInFolder({ folderPath, tocPath, dryRun, ui }) {
    if (fs.existsSync(tocPath)) return;
    const folderName = path.basename(folderPath);

    if (dryRun) {
        ui.info(
            `[content-append] (dryRun) создать toc.yaml + index.yaml + index.md ` +
            `в ${folderPath}`,
        );
        return;
    }

    TocYamlEnsureExists(folderPath, humanize(folderName));
    FolderIndexYamlCreate(folderPath, folderName);
    FolderIndexMdCreate(folderPath, folderName);
    ui.info(
        `[content-append] созданы toc.yaml, index.yaml, index.md ` +
        `в ${folderPath}`,
    );
}

/**
 * Куда писать. Если в opts передан targetTocPath — используем его,
 * иначе — toc.yaml непосредственного родителя.
 */
function resolveTargetToc(options, defaultParentDir) {
    if (options && typeof options.targetTocPath === 'string' && options.targetTocPath) {
        return options.targetTocPath;
    }
    return path.join(defaultParentDir, 'toc.yaml');
}

module.exports = { run };