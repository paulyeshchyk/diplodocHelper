// src/plugins/utils/yaml.base.js

// @ts-nocheck
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const yaml = require('js-yaml');
const { TEMPLATE_FINAL_TITLE, FrontMatterMeta, FrontMatterToc, FrontMatterFiles } = require('../model');

/**
 * @param {string} title
 * @param {string} sectionType
 * @param {string} sectionValue
 * @param {string} sectionIndex
 */
function GET_INDEX_YAML_OBJECT(title, sectionType, sectionValue, sectionIndex) {
    const finalTitle = TEMPLATE_FINAL_TITLE(sectionValue, sectionIndex, title);

    // Возвращаем чистый объект. Библиотека сама поймет, где сделать отступы.
    return {
        [FrontMatterMeta.TITLE]: finalTitle,
        [FrontMatterMeta.DESCRIPTION]: `Описывает ${finalTitle}`,
        [FrontMatterMeta.META]: {
            [FrontMatterMeta.META_TITLE]: finalTitle,
            [FrontMatterMeta.META_SECTIONTYPE]: sectionType,
            [FrontMatterMeta.META_NOINDEX]: true,
        },
    };
}

/**
 * @param {string} title
 * @param {string} sectionLabel
 * @param {string} sectionIndex
 */
function GET_TOC_YAML_OBJECT(title, sectionLabel, sectionIndex) {
    return {
        [FrontMatterToc.TITLE]: TEMPLATE_FINAL_TITLE(sectionLabel, sectionIndex, title),
        [FrontMatterToc.HREF]: FrontMatterFiles.INDEX_YAML,
    };
}

/**
 * @param {string} name
 * @param {string} sectionLabel
 * @param {string} folderName
 * @param {string | undefined} sectionIndex
 */
function GET_PARENT_TOC_ITEM_OBJECT(name, sectionLabel, folderName, sectionIndex) {
    // Структура элемента внутри массива items
    return {
        [FrontMatterToc.ITEMS_NAME]: name,
        [FrontMatterToc.ITEMS_HREF]: `${folderName}/${FrontMatterFiles.INDEX_MD}`,
        [FrontMatterToc.ITEMS_INCLUDE]: {
            [FrontMatterToc.ITEMS_INCLUDE_PATH]: `${folderName}/${FrontMatterFiles.TOC_YAML}`,
            [FrontMatterToc.ITEMS_INCLUDE_MODE]: 'link',
        },
    };
}

/**
 * @param {string} folderPath
 * @param {any} title
 * @param {any} sectionLabel
 * @param {any} sectionIndex
 */
function TocYamlFileCreate(folderPath, title, sectionLabel, sectionIndex) {
    const filePath = path.join(folderPath, FrontMatterFiles.TOC_YAML);
    const obj = GET_TOC_YAML_OBJECT(title, sectionLabel, sectionIndex);

    fs.writeFileSync(filePath, YAML.stringify(obj), 'utf8');
}
/**
 * @param {string} folderPath
 * @param {any} title
 * @param {any} sectionType
 * @param {any} sectionLabel
 * @param {any} sectionIndex
 */
function IndexYamlFileCreate(folderPath, title, sectionType, sectionLabel, sectionIndex) {
    const filePath = path.join(folderPath, FrontMatterFiles.INDEX_YAML);
    const obj = GET_INDEX_YAML_OBJECT(title, sectionType, sectionLabel, sectionIndex);

    // Переводим объект в YAML-строку
    fs.writeFileSync(filePath, YAML.stringify(obj), 'utf8');
}

/**
 * @param {string} parentDir
 * @param {string} sectionTitle
 * @param {string} sectionTypeLabel
 * @param {string} folderName
 * @param {string | undefined} sectionIndex
 */
function TocYamlEntryPatchItems(parentDir, sectionTitle, sectionTypeLabel, folderName, sectionIndex) {
    const tocPath = path.join(parentDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    // 1. Читаем старый файл
    const fileContent = fs.readFileSync(tocPath, 'utf8');

    // 2. Парсим его в JS-объект. Если файл пустой, создаем пустой объект
    let tocData = YAML.parse(fileContent) || {};

    // 3. Проверяем, есть ли уже поле items и является ли оно массивом
    if (!tocData.items || !Array.isArray(tocData.items)) {
        tocData.items = [];
    }

    // 4. Генерируем новый элемент и просто пушим его в массив
    const newItem = GET_PARENT_TOC_ITEM_OBJECT(sectionTitle, sectionTypeLabel, folderName, sectionIndex);
    tocData.items.push(newItem);

    // 5. Перезаписываем файл. Библиотека сама сделает правильные отступы (- name:)
    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
}

/**
 * @param {string} folderPath
 * @param {any} title
 * @param {any} sectionType
 * @param {any} sectionValue
 * @param {any} sectionIndex
 */
function IndexMdFileCreate(folderPath, title, sectionType, sectionValue, sectionIndex) {
    const filePath = path.join(folderPath, FrontMatterFiles.INDEX_MD);

    // Создаем JS-объект для метаданных
    const metaObj = {
        [FrontMatterMeta.TITLE]: TEMPLATE_FINAL_TITLE(sectionValue, sectionIndex, title),
        [FrontMatterMeta.SECTIONTYPE]: sectionType,
        [FrontMatterMeta.PURETITLE]: title,
        [FrontMatterMeta.SECTIONINDEX]: sectionIndex,
    };

    const frontMatter = `---\n${YAML.stringify(metaObj)}---`;

    fs.writeFileSync(filePath, frontMatter, 'utf8');
}

/**
 * Полностью обновляет index.yaml согласно новым данным от техписа
 * @param {string} folderPath - путь к папке с index.yaml
 * @param {string} newPureTitle - чистое название
 * @param {Object} newSectionType - объект с label и name
 * @param {string|undefined} userIndex - индекс (например "14")
 */
function IndexYamlEntryPatch(folderPath, newPureTitle, newSectionType, userIndex = '') {
    const yamlPath = path.join(folderPath, 'index.yaml');
    if (!fs.existsSync(yamlPath)) {
        console.warn(`index.yaml не найден: ${yamlPath}`);
        return;
    }

    let content = fs.readFileSync(yamlPath, 'utf8');

    let data = loadIndexYaml(content);
    if (!data) return;

    // === 1. Формируем composed title ===
    const sectionIndex = userIndex?.trim() || '';
    const composedTitle = sectionIndex ? `${newSectionType.value} ${sectionIndex}. ${newPureTitle}` : newPureTitle;

    // === 2. Обновляем корневые поля ===
    data.title = composedTitle;

    // Обновляем description (по твоему примеру)
    data.description = `Описывает ${composedTitle}`;

    // === 3. Обновляем meta ===
    if (!data.meta) data.meta = {};

    data.meta.title = composedTitle; // или newPureTitle — как нужно
    data.meta.sectionType = newSectionType.name; // "Chapter"
    data.meta.sectionIndex = sectionIndex;

    // pureTitle тоже сохраняем (полезно)
    data.pureTitle = newPureTitle;

    // === 4. Сохраняем с сохранением порядка и форматирования ===
    const updatedContent = yaml.dump(data, {
        lineWidth: -1, // не переносить длинные строки
        noRefs: true,
        sortKeys: false, // сохраняем порядок ключей
        quotingType: '"', // кавычки как в оригинале
    });

    fs.writeFileSync(yamlPath, updatedContent, 'utf8');
    console.log(`✓ index.yaml обновлён: ${composedTitle}`);
}

// ────────────────────────────────────────────────────────────────
// Универсальные хелперы для правки toc.yaml
// ────────────────────────────────────────────────────────────────

/**
 * Прочитать toc.yaml как JS-объект. Возвращает null, если файла нет
 * или он не парсится.
 * @param {string} tocPath
 * @returns {object | null}
 */
function TocYamlParse(tocPath) {
    if (!fs.existsSync(tocPath)) return null;
    const content = fs.readFileSync(tocPath, 'utf8');
    try {
        return /** @type {object} */ (yaml.load(content)) || {};
    } catch (err) {
        console.error(`error loading ${tocPath}`, err);
        return null;
    }
}

/**
 * Записать объект в toc.yaml с сохранением порядка ключей и стиля.
 * @param {string} tocPath
 * @param {object} data
 */
function TocYamlWrite(tocPath, data) {
    const content = yaml.dump(data, {
        lineWidth: -1,
        noRefs: true,
        sortKeys: false,
        quotingType: '"',
    });
    fs.writeFileSync(tocPath, content, 'utf8');
}

/**
 * Создать toc.yaml, если его нет.
 * Структура: { title, href: index.yaml } — как в «дочернем» toc.yaml.
 * @param {string} folderPath
 * @param {string} title
 * @returns {boolean} true — файл был создан
 */
function TocYamlEnsureExists(folderPath, title) {
    const filePath = path.join(folderPath, FrontMatterFiles.TOC_YAML);
    if (fs.existsSync(filePath)) return false;

    const obj = {
        [FrontMatterToc.TITLE]: title,
        [FrontMatterToc.HREF]: FrontMatterFiles.INDEX_YAML,
    };
    TocYamlWrite(filePath, obj);
    return true;
}

/**
 * Добавить элемент в items с дедупликацией по href.
 * @param {string} tocPath
 * @param {object} item
 * @returns {{ added: boolean, reason?: string }}
 */
function TocYamlAddItem(tocPath, item) {
    const data = TocYamlParse(tocPath);
    if (!data) return { added: false, reason: 'not-found' };

    if (!Array.isArray(data.items)) data.items = [];

    const norm = (h) => String(h || '').replace(/^\.?\//, '');
    const target = norm(item.href);
    const exists = data.items.some(
        (it) => it && typeof it === 'object' && norm(it.href) === target,
    );
    if (exists) return { added: false, reason: 'already-exists' };

    data.items.push(item);
    TocYamlWrite(tocPath, data);
    return { added: true };
}

/**
 * Элемент toc для папки (соответствует формату проекта).
 * @param {string} name
 * @param {string} folderName
 */
function TocYamlMakeFolderItem(name, folderName) {
    return {
        [FrontMatterToc.ITEMS_NAME]: name,
        [FrontMatterToc.ITEMS_HREF]: `${folderName}/${FrontMatterFiles.INDEX_MD}`,
        [FrontMatterToc.ITEMS_INCLUDE]: {
            [FrontMatterToc.ITEMS_INCLUDE_PATH]: `${folderName}/${FrontMatterFiles.TOC_YAML}`,
            [FrontMatterToc.ITEMS_INCLUDE_MODE]: 'link',
        },
    };
}

/**
 * Элемент toc для файла.
 * @param {string} name
 * @param {string} fileName
 */
function TocYamlMakeFileItem(name, fileName) {
    return {
        [FrontMatterToc.ITEMS_NAME]: name,
        [FrontMatterToc.ITEMS_HREF]: fileName,
    };
}


/**
 * Создать index.yaml в папке (если его нет).
 * Формат: { title: <folderName>, href: index.html }
 * @param {string} folderPath
 * @param {string} folderName
 * @returns {boolean} true — файл был создан
 */
function FolderIndexYamlCreate(folderPath, folderName) {
    const filePath = path.join(folderPath, FrontMatterFiles.INDEX_YAML);
    if (fs.existsSync(filePath)) return false;

    const obj = {
        [FrontMatterToc.TITLE]: folderName,
        [FrontMatterToc.HREF]: 'index.html',
    };
    fs.writeFileSync(
        filePath,
        yaml.dump(obj, {
            lineWidth: -1,
            noRefs: true,
            sortKeys: false,
            quotingType: '"',
        }),
        'utf8',
    );
    return true;
}

/**
 * Создать index.md в папке (если его нет).
 * Frontmatter: title: <folderName>, sectionType: Page
 * @param {string} folderPath
 * @param {string} folderName
 * @returns {boolean} true — файл был создан
 */
function FolderIndexMdCreate(folderPath, folderName) {
    const filePath = path.join(folderPath, FrontMatterFiles.INDEX_MD);
    if (fs.existsSync(filePath)) return false;

    const fm = yaml.dump(
        { title: folderName, sectionType: 'Page' },
        { lineWidth: -1, noRefs: true, sortKeys: false, quotingType: '"' },
    );
    fs.writeFileSync(filePath, `---\n${fm}---\n`, 'utf8');
    return true;
}


module.exports = {
    TocYamlEntryPatchItems,
    TocYamlFileCreate,
    IndexYamlFileCreate,
    IndexYamlEntryPatch,
    IndexMdFileCreate,
    TocYamlParse,
    TocYamlWrite,
    TocYamlEnsureExists,
    TocYamlAddItem,
    TocYamlMakeFolderItem,
    TocYamlMakeFileItem,
    FolderIndexYamlCreate,
    FolderIndexMdCreate,
};

/**
 * @param {string} content
 * @returns {IndexYamlData | undefined}
 */
function loadIndexYaml(content) {
    try {
        return /** @type {IndexYamlData} */ (yaml.load(content));
    } catch (err) {
        console.error(`❌ error loading index.yaml`, err);
        return undefined;
    }
}
