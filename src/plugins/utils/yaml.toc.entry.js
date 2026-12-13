// toc.yaml.entry.js

const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const { IndexYamlEntryPatchHRef } = require('./yaml.index.entry');

const { FrontMatterFiles, FrontMatterToc } = require('../model/frontmatter.model');

const { getSectionMetadata } = require('./frontmatter.section.metadata');
const { deriveIndexFromTitle } = require('../linter/linter.section-index.js');
const { findInsertPosition } = require('./position.algorithm');

/**
 * @param {string} parentDir
 * @param {any} folderName
 */
function TocYamlEntryRemove(parentDir, folderName) {
    const tocPath = path.join(parentDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    // Читаем и парсим файл в объект
    const fileContent = fs.readFileSync(tocPath, 'utf8');
    let tocData;
    try {
        tocData = YAML.parse(fileContent) || {};
    } catch (e) {
        throw new Error(
            `Не удалось разобрать ${tocPath}: ${e instanceof Error ? e.message : String(e)}`,
        );
    }

    // Если секции items нет или она пустая — делать нечего
    if (!tocData.items || !Array.isArray(tocData.items)) return;

    // Искомый href, который мы удаляем
    const targetHref = `${folderName}/${FrontMatterFiles.INDEX_MD}`;

    // Фильтруем массив, оставляя только те элементы, у которых href НЕ совпадает
    tocData.items = tocData.items.filter(
        (/** @type {{ [x: string]: string; }} */ item) => item[FrontMatterToc.ITEMS_HREF] !== targetHref
    );

    // Записываем обратно красивый YAML
    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
}

/**
 * Собирает «снимок» sibling'ов из toc.yaml (в порядке следования), чтобы
 * применить findInsertPosition. Исключает записи с указанным oldFolderName.
 * @param {any[]} items
 * @param {string} parentDir
 * @param {string} [excludeFolder]
 * @returns {Array<{ index: string }>}
 */
function _siblingIndices(items, parentDir, excludeFolder) {
    return items
        .filter(item => {
            const href = item?.[FrontMatterToc.ITEMS_HREF] || '';
            const fn = href.split('/')[0];
            return fn && fn !== excludeFolder;
        })
        .map(item => {
            const fn = (item[FrontMatterToc.ITEMS_HREF] || '').split('/')[0];
            const idxPath = path.join(parentDir, fn, FrontMatterFiles.INDEX_MD);
            if (!fs.existsSync(idxPath)) return { index: '' };
            try {
                const content = fs.readFileSync(idxPath, 'utf8');
                const meta = getSectionMetadata(content);
                const idx = meta.sectionIndex || deriveIndexFromTitle(meta.pureTitle) || '';
                return { index: String(idx) };
            } catch {
                return { index: '' };
            }
        });
}

/**
 * Вставляет новую запись в toc.yaml по числовому индексу.
 * @param {string} parentDir
 * @param {string} composedTitle
 * @param {string} folderName
 * @param {string} targetIndex
 * @returns {{ position: number, reason: string, warning?: string }}
 */
function TocYamlEntryInsertByIndex(parentDir, composedTitle, folderName, targetIndex) {
    const tocPath = path.join(parentDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) {
        return { position: -1, reason: 'no-toc' };
    }
    const tocData = YAML.parse(fs.readFileSync(tocPath, 'utf8')) || {};
    if (!Array.isArray(tocData.items)) tocData.items = [];

    const siblings = _siblingIndices(tocData.items, parentDir);
    const { position, reason, warning } = findInsertPosition(siblings, targetIndex);

    const newEntry = {
        [FrontMatterToc.ITEMS_NAME]: composedTitle,
        [FrontMatterToc.ITEMS_HREF]: `${folderName}/${FrontMatterFiles.INDEX_MD}`,
        [FrontMatterToc.ITEMS_INCLUDE]: {
            [FrontMatterToc.ITEMS_INCLUDE_PATH]: `${folderName}/${FrontMatterFiles.TOC_YAML}`,
            [FrontMatterToc.ITEMS_INCLUDE_MODE]: 'link',
        },
    };
    tocData.items.splice(position, 0, newEntry);
    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
    if (warning) console.warn(`[toc] ${warning}`);
    return { position, reason, warning };
}

/**
 * Перемещает существующую запись в toc.yaml по её новому числовому индексу.
 * Если oldFolderName не найден — ведёт себя как InsertByIndex.
 * @param {string} parentDir
 * @param {string} oldFolderName
 * @param {string} composedTitle
 * @param {string} newFolderName
 * @param {string} targetIndex
 * @returns {{ position: number, reason: string, warning?: string }}
 */
function TocYamlEntryMoveByIndex(parentDir, oldFolderName, composedTitle, newFolderName, targetIndex) {
    const tocPath = path.join(parentDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) {
        return { position: -1, reason: 'no-toc' };
    }
    const tocData = YAML.parse(fs.readFileSync(tocPath, 'utf8')) || {};
    if (!Array.isArray(tocData.items)) tocData.items = [];

    // Удаляем старую запись
    const oldHref = `${oldFolderName}/${FrontMatterFiles.INDEX_MD}`;
    const oldPos = tocData.items.findIndex(
        (        /** @type {{ [x: string]: string; }} */ item) => item?.[FrontMatterToc.ITEMS_HREF] === oldHref,
    );
    if (oldPos >= 0) tocData.items.splice(oldPos, 1);

    // Считаем позицию среди оставшихся
    const siblings = _siblingIndices(tocData.items, parentDir);
    const { position, reason, warning } = findInsertPosition(siblings, targetIndex);

    const newEntry = {
        [FrontMatterToc.ITEMS_NAME]: composedTitle,
        [FrontMatterToc.ITEMS_HREF]: `${newFolderName}/${FrontMatterFiles.INDEX_MD}`,
        [FrontMatterToc.ITEMS_INCLUDE]: {
            [FrontMatterToc.ITEMS_INCLUDE_PATH]: `${newFolderName}/${FrontMatterFiles.TOC_YAML}`,
            [FrontMatterToc.ITEMS_INCLUDE_MODE]: 'link',
        },
    };
    tocData.items.splice(position, 0, newEntry);
    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
    if (warning) console.warn(`[toc] ${warning}`);
    return { position, reason, warning };
}

/**
 * @param {string} parentDir
 * @param {string} composedTitle
 * @param {string} folderName
 * @param {any} sectionType
 * @param {string | undefined} sectionIndex
 */
function TocYamlEntryCreate(parentDir, composedTitle, folderName, sectionType, sectionIndex) {
    const tocPath = path.join(parentDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    const fileContent = fs.readFileSync(tocPath, 'utf8');
    const tocData = YAML.parse(fileContent) || {};

    // Инициализируем items, если файла не было или он был пустой
    if (!tocData.items || !Array.isArray(tocData.items)) {
        tocData.items = [];
    }

    // Собираем объект новой записи
    const newEntry = {
        [FrontMatterToc.ITEMS_NAME]: composedTitle,
        [FrontMatterToc.ITEMS_HREF]: `${folderName}/${FrontMatterFiles.INDEX_MD}`,
        [FrontMatterToc.ITEMS_INCLUDE]: {
            [FrontMatterToc.ITEMS_INCLUDE_PATH]: `${folderName}/${FrontMatterFiles.TOC_YAML}`,
            [FrontMatterToc.ITEMS_INCLUDE_MODE]: 'link',
        },
        // Необязательно: сохраняем скрытый маркер индекса для удобной сортировки в будущем,
        // чтобы не лезть в дочерние файлы при каждой сортировке.
        // Если Diplodoc ругается на лишние поля, этот шаг можно пропустить и читать из index.md, как раньше.
        _sectionIndex: sectionIndex ? parseInt(sectionIndex, 10) : null,
    };

    tocData.items.push(newEntry);

    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
}
/**
 * Ищет старую запись в TOC и заменяет её на новую на том же месте.
 * Если старая запись не найдена, добавляет в конец.
 * @param {string} parentDir
 * @param {string} oldFolderName
 * @param {string} composedTitle
 * @param {string} newFolderName
 * @param {string} sectionType
 * @param {any} sectionIndex
 */
function TocYamlEntryUpdateOrAppend(parentDir, oldFolderName, composedTitle, newFolderName, sectionType, sectionIndex) {
    const tocPath = path.join(parentDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    const fileContent = fs.readFileSync(tocPath, 'utf8');
    let tocData;
    try {
        tocData = YAML.parse(fileContent) || {};
    } catch (e) {
        throw new Error(
            `Не удалось разобрать ${tocPath}: ${e instanceof Error ? e.message : String(e)}`,
        );
    }

    if (!tocData.items || !Array.isArray(tocData.items)) {
        tocData.items = [];
    }

    // Собираем объект обновленной/новой записи
    const updatedEntry = {
        [FrontMatterToc.ITEMS_NAME]: composedTitle,
        [FrontMatterToc.ITEMS_HREF]: `${newFolderName}/${FrontMatterFiles.INDEX_MD}`,
        [FrontMatterToc.ITEMS_INCLUDE]: {
            [FrontMatterToc.ITEMS_INCLUDE_PATH]: `${newFolderName}/${FrontMatterFiles.TOC_YAML}`,
            [FrontMatterToc.ITEMS_INCLUDE_MODE]: 'link',
        },
    };

    // Строка, по которой мы идентифицируем старую запись в массиве
    const oldTargetHref = `${oldFolderName}/${FrontMatterFiles.INDEX_MD}`;

    // Ищем индекс элемента в массиве items
    const oldEntryIndex = tocData.items.findIndex(
        (/** @type {{ [x: string]: string; }} */ item) => item[FrontMatterToc.ITEMS_HREF] === oldTargetHref
    );

    if (oldEntryIndex !== -1) {
        // НАШЛИ! Заменяем старый элемент новым прямо на его позиции
        tocData.items[oldEntryIndex] = updatedEntry;
        console.log(`Запись успешно обновлена на позиции: ${oldEntryIndex}`);
    } else {
        // Не нашли (например, ручной сбой или добавление новой секции) -> пушим в конец
        tocData.items.push(updatedEntry);
        console.log(`Старая запись не найдена, добавлено в конец`);
    }

    // Сохраняем обратно в файл
    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
}

/**
 * @param {{ items: any; }} tocDoc
 * @param {any} folderName
 * @param {any} newName
 */
function TocYamlEntryPatch(tocDoc, folderName, newName) {
    if (!tocDoc?.items) return;
    for (const item of tocDoc.items) {
        if (item.href && item.href.includes(folderName)) {
            item.name = newName;
        }
    }
}

/**
 * Обновляет заголовок в toc.yaml раздела
 * @param {string} folderPath
 * @param {any} composedTitle
 */
function TocYamlEntryPatchTitle(folderPath, composedTitle) {
    const tocPath = path.join(folderPath, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    let content = fs.readFileSync(tocPath, 'utf8');
    // Захватываем line ending и возвращаем его на место
    content = content.replace(
        /^(title:[ \t]*)(.*?)(\r?\n|$)/m,
        (_m, g1, _g2, g3) => `${g1}${composedTitle}${g3}`,
    );
    fs.writeFileSync(tocPath, content, 'utf8');
}

/**
 * Обновляет все ссылки на папку в родительском toc.yaml и index.yaml
 * @param {string} parentDir
 * @param {string | RegExp} oldFolderName
 * @param {string} newFolderName
 */
function TocYamlEntryPatchReference(parentDir, oldFolderName, newFolderName) {
    const tocPath = path.join(parentDir, FrontMatterFiles.TOC_YAML);
    if (fs.existsSync(tocPath)) {
        let content = fs.readFileSync(tocPath, 'utf8');
        const escaped = String(oldFolderName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Меняем только значения href и include.path — не трогая name/title и т.п.
        content = content.replace(
            new RegExp(`((?:href|path):[ \\t]*)${escaped}/`, 'g'),
            (_m, g1) => `${g1}${newFolderName}/`,
        );
        fs.writeFileSync(tocPath, content, 'utf8');
    }

    // Родительский index.yaml
    IndexYamlEntryPatchHRef(parentDir, oldFolderName, newFolderName, '');
}

/**
 * @typedef {Object} InsertTocPosition
 * @property {string} [label] - Текст для QuickPick
 * @property {string} position - Куда именно вставляем
 * @property {string} [afterName] - Имя папки, ПОСЛЕ которой нужно вставить (если position === 'after')
 */

/**
 * Вставляет запись в toc.yaml на строго указанную пользователем позицию
 * @param {string} targetDir - Куда перемещаем
 * @param {string} composedTitle - Сформированный заголовок
 * @param {string} folderName - Имя папки перемещаемой секции
 * @param {InsertTocPosition} positionObj - Выбранная позиция из QuickPick
 */
function TocYamlEntryInsertAtPosition(targetDir, composedTitle, folderName, positionObj) {
    const tocPath = path.join(targetDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    const fileContent = fs.readFileSync(tocPath, 'utf8');
    let tocData;
    try {
        tocData = YAML.parse(fileContent) || {};
    } catch (e) {
        throw new Error(
            `Не удалось разобрать ${tocPath}: ${e instanceof Error ? e.message : String(e)}`,
        );
    }

    if (!tocData.items || !Array.isArray(tocData.items)) {
        tocData.items = [];
    }

    // Создаем объект новой записи
    const newEntry = {
        [FrontMatterToc.ITEMS_NAME]: composedTitle,
        [FrontMatterToc.ITEMS_HREF]: `${folderName}/${FrontMatterFiles.INDEX_MD}`,
        [FrontMatterToc.ITEMS_INCLUDE]: {
            [FrontMatterToc.ITEMS_INCLUDE_PATH]: `${folderName}/${FrontMatterFiles.TOC_YAML}`,
            [FrontMatterToc.ITEMS_INCLUDE_MODE]: 'link',
        },
    };

    const pos = positionObj.position;

    if (pos === 'start') {
        // Вставляем в самое начало массива
        tocData.items.unshift(newEntry);
    } else if (pos === 'end') {
        // Вставляем в самый конец массива
        tocData.items.push(newEntry);
    } else if (pos === 'after' && positionObj.afterName) {
        // Ищем элемент, ПОСЛЕ которого нужно вставиться.
        // Целевой href в структуре выглядит как "ИмяПапки/index.md"
        const targetHref = `${positionObj.afterName}/${FrontMatterFiles.INDEX_MD}`;

        const targetIndex = tocData.items.findIndex(
            (/** @type {{ [x: string]: string; }} */ item) => item[FrontMatterToc.ITEMS_HREF] === targetHref
        );

        if (targetIndex !== -1) {
            // Вставляем НА СЛЕДУЮЩУЮ позицию после найденной (targetIndex + 1)
            // Метод splice(индекс, сколько_удалить, что_вставить)
            tocData.items.splice(targetIndex + 1, 0, newEntry);
        } else {
            // Если вдруг не нашли (например, файл изменился), фолбэчимся в конец
            tocData.items.push(newEntry);
        }
    }

    // Перезаписываем файл. Фреймворк сам разберется с отступами!
    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
}

/**
 * Передвигает элемент внутри одного и того же файла toc.yaml (репозиционирование)
 * @param {string} targetDir
 * @param {string} composedTitle
 * @param {string} folderName
 * @param {InsertTocPosition} positionObj
 */
function TocYamlEntryMoveWithinSameFile(targetDir, composedTitle, folderName, positionObj) {
    const tocPath = path.join(targetDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    const fileContent = fs.readFileSync(tocPath, 'utf8');
    let tocData;
    try {
        tocData = YAML.parse(fileContent) || {};
    } catch (e) {
        throw new Error(
            `Не удалось разобрать ${tocPath}: ${e instanceof Error ? e.message : String(e)}`,
        );
    }

    if (!tocData.items || !Array.isArray(tocData.items)) return;

    const targetHref = `${folderName}/${FrontMatterFiles.INDEX_MD}`;

    // 1. Находим, где элемент лежит СЕЙЧАС, и извлекаем его из массива
    const currentIndex = tocData.items.findIndex(
        (/** @type {{ [x: string]: string; }} */ item) => item[FrontMatterToc.ITEMS_HREF] === targetHref
    );

    if (currentIndex === -1) {
        console.error('❌ Элемент не найден в текущем TOC для перемещения');
        return;
    }

    // Удаляем элемент с его текущей позиции и сохраняем объект
    const [movingEntry] = tocData.items.splice(currentIndex, 1);

    // На всякий случай обновляем ему заголовок, если он вдруг параллельно изменился
    movingEntry[FrontMatterToc.ITEMS_NAME] = composedTitle;

    // 2. Вставляем обратно на НОВУЮ позицию
    const pos = positionObj.position;

    if (pos === 'start') {
        tocData.items.unshift(movingEntry);
    } else if (pos === 'end') {
        tocData.items.push(movingEntry);
    } else if (pos === 'after' && positionObj.afterName) {
        // Ищем индекс элемента, ПОСЛЕ которого нужно встать (уже в уменьшенном массиве!)
        const afterHref = `${positionObj.afterName}/${FrontMatterFiles.INDEX_MD}`;
        const afterIndex = tocData.items.findIndex(
            (/** @type {{ [x: string]: string; }} */ item) => item[FrontMatterToc.ITEMS_HREF] === afterHref
        );

        if (afterIndex !== -1) {
            tocData.items.splice(afterIndex + 1, 0, movingEntry);
        } else {
            // Фолбэк, если цель не найдена
            tocData.items.push(movingEntry);
        }
    }

    // Сохраняем файл
    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
}

module.exports = {
    TocYamlEntryCreate,
    TocYamlEntryUpdateOrAppend,
    TocYamlEntryRemove,
    TocYamlEntryPatch,
    TocYamlEntryPatchTitle,
    TocYamlEntryPatchReference,
    TocYamlEntryInsertAtPosition,
    TocYamlEntryMoveWithinSameFile,
    TocYamlEntryInsertByIndex,
    TocYamlEntryMoveByIndex,
};
