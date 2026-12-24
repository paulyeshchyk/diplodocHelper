// src/plugins/section/section.convert.toSection.js
// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { resolveModuleUi } = require('../utils/module-ui.js');
const { TocYamlParse, TocYamlWrite } = require('../utils/yaml.base.js');

const YAML_DUMP_OPTS = {
    lineWidth: -1,
    noRefs: true,
    sortKeys: false,
    quotingType: '"',
};

/**
 * Имя папки из имени файла: только [a-zA-Z0-9], без расширения.
 * @param {string} filename
 * @returns {string}
 */
function sanitizeFolderName(filename) {
    const base = filename.replace(/\.[^.]+$/, '');
    let sanitized = base.replace(/[^a-zA-Z0-9]/g, '');
    if (sanitized.length > 200) sanitized = sanitized.slice(0, 200);
    return sanitized || 'section';
}

/**
 * @param {string} content
 * @returns {{ frontmatter: object, body: string }}
 */
function parseFrontMatter(content) {
    const match = content.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
    if (!match) return { frontmatter: {}, body: content };
    try {
        const fm = yaml.load(match[1]) || {};
        return { frontmatter: fm, body: match[2] };
    } catch {
        return { frontmatter: {}, body: content };
    }
}

/**
 * @param {object} frontmatter
 * @param {string} body
 * @returns {string}
 */
function stringifyFrontMatter(frontmatter, body) {
    return `---\n${yaml.dump(frontmatter, YAML_DUMP_OPTS)}---\n${body}`;
}

/** Нормализация href для сравнения. */
function normHref(href) {
    return String(href || '').replace(/^\.?\//, '');
}

/**
 * Ищет entry в parentDir/toc.yaml с href == filename.
 * @returns {{ tocPath: string, data: object, index: number } | null}
 */
function findTocEntry(parentDir, filename) {
    const tocPath = path.join(parentDir, 'toc.yaml');
    if (!fs.existsSync(tocPath)) return null;

    const data = TocYamlParse(tocPath);
    if (!data || !Array.isArray(data.items)) return null;

    const target = normHref(filename);
    for (let i = 0; i < data.items.length; i++) {
        const item = data.items[i];
        if (item && typeof item === 'object' && normHref(item.href) === target) {
            return { tocPath, data, index: i };
        }
    }
    return null;
}

/**
 * Конвертирует один md-файл в раздел.
 * Возвращает null, если конвертация невозможна (warn уже выведен).
 */
function convertFileToSection({ filePath, dryRun, ui }) {
    const filename = path.basename(filePath);
    const parentDir = path.dirname(filePath);
    const folderName = sanitizeFolderName(filename);
    const folderPath = path.join(parentDir, folderName);

    if (fs.existsSync(folderPath)) {
        ui.warn(
            `[toSection] ${filename}: папка уже существует — пропуск: ${folderPath}`,
        );
        return null;
    }

    const tocEntry = findTocEntry(parentDir, filename);
    if (!tocEntry) {
        ui.warn(
            `[toSection] ${filename}: нет entry в ${path.join(parentDir, 'toc.yaml')} — пропуск`,
        );
        return null;
    }

    if (dryRun) {
        ui.info(`[toSection] (dryRun) ${filename} → ${folderName}/`);
        return { folderName, filename, tocEntry };
    }

    // 1. Читаем оригинал
    const content = fs.readFileSync(filePath, 'utf8');
    const { frontmatter, body } = parseFrontMatter(content);

    // 2. Новый frontmatter (title/pureTitle — сырое имя файла, sectionType — Page)
    const newFrontmatter = {
        ...frontmatter,
        title: filename,
        pureTitle: filename,
        sectionType: 'Page',
    };

    // 3. Создаём папку раздела
    fs.mkdirSync(folderPath, { recursive: true });

    // 4. index.md
    fs.writeFileSync(
        path.join(folderPath, 'index.md'),
        stringifyFrontMatter(newFrontmatter, body),
        'utf8',
    );

    // 5. index.yaml (title — как есть; href — index.html)
    fs.writeFileSync(
        path.join(folderPath, 'index.yaml'),
        yaml.dump({ title: filename, href: 'index.html' }, YAML_DUMP_OPTS),
        'utf8',
    );

    // 6. toc.yaml (title — как есть; href — index.yaml)
    fs.writeFileSync(
        path.join(folderPath, 'toc.yaml'),
        yaml.dump({ title: filename, href: 'index.yaml' }, YAML_DUMP_OPTS),
        'utf8',
    );

    // 7. Удаляем оригинал
    fs.unlinkSync(filePath);

    ui.info(`[toSection] ${filename} → ${folderName}/`);
    return { folderName, filename, tocEntry };
}

/**
 * Обновляет entry в toc.yaml: href → folder/index.md + include.
 */
function updateTocEntry({ tocEntry, folderName, dryRun, ui }) {
    const { tocPath, data, index } = tocEntry;
    const item = data.items[index];

    item.href = `${folderName}/index.md`;
    item.include = {
        path: `${folderName}/toc.yaml`,
        mode: 'link',
    };

    if (dryRun) {
        ui.info(`[toSection] (dryRun) обновлён ${tocPath}`);
        return;
    }

    TocYamlWrite(tocPath, data);
    ui.info(`[toSection] обновлён ${tocPath}`);
}

/**
 * Рекурсивно конвертирует все .md (кроме index.md) в папке и её потомках.
 */
function convertFolderRecursive({ folderPath, dryRun, ui }) {
    let entries;
    try {
        entries = fs.readdirSync(folderPath, { withFileTypes: true });
    } catch (err) {
        ui.warn(`[toSection] не могу прочитать ${folderPath}: ${err.message}`);
        return;
    }

    // 1. Сначала .md в текущей папке
    const mdFiles = entries
        .filter((e) => e.isFile() && /\.md$/i.test(e.name))
        .filter((e) => !/^index\.md$/i.test(e.name))
        .sort((a, b) => a.name.localeCompare(b.name));

    for (const f of mdFiles) {
        try {
            const result = convertFileToSection({
                filePath: path.join(folderPath, f.name),
                dryRun,
                ui,
            });
            if (result) {
                updateTocEntry({
                    tocEntry: result.tocEntry,
                    folderName: result.folderName,
                    dryRun,
                    ui,
                });
            }
        } catch (err) {
            ui.warn(`[toSection] ошибка ${f.name}: ${err.message}`);
        }
    }

    // 2. Потом рекурсия по подпапкам (только те, что были до конвертации)
    const folders = entries
        .filter((e) => e.isDirectory())
        .filter((e) => !e.name.startsWith('.'))
        .filter((e) => e.name !== '_assets')
        .sort((a, b) => a.name.localeCompare(b.name));

    for (const d of folders) {
        convertFolderRecursive({
            folderPath: path.join(folderPath, d.name),
            dryRun,
            ui,
        });
    }
}

/**
 * @param {Record<string, unknown>} opts
 */
async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const dryRun = Boolean(options.dryRun);

    const fsPath = options.fsPath || (options.uri && options.uri.fsPath);
    if (!fsPath) {
        ui.warn('[toSection] не указан путь (fsPath/uri)');
        return;
    }
    if (!fs.existsSync(fsPath)) {
        ui.warn(`[toSection] путь не существует: ${fsPath}`);
        return;
    }

    const stat = fs.statSync(fsPath);

    if (stat.isFile()) {
        if (!/\.md$/i.test(fsPath)) {
            ui.warn(`[toSection] не .md файл: ${fsPath}`);
            return;
        }
        try {
            const result = convertFileToSection({ filePath: fsPath, dryRun, ui });
            if (result) {
                updateTocEntry({
                    tocEntry: result.tocEntry,
                    folderName: result.folderName,
                    dryRun,
                    ui,
                });
            }
        } catch (err) {
            ui.warn(`[toSection] ошибка: ${err.message}`);
        }
        return;
    }

    if (stat.isDirectory()) {
        convertFolderRecursive({ folderPath: fsPath, dryRun, ui });
        return;
    }

    ui.warn(`[toSection] не файл и не папка: ${fsPath}`);
}

module.exports = {
    run,
    // для тестов:
    sanitizeFolderName,
    parseFrontMatter,
    stringifyFrontMatter,
    normHref,
};