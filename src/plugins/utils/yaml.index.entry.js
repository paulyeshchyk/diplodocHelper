const fs = require('fs');
const path = require('path');
const { FrontMatterFiles } = require('../model/frontmatter.model');

/**
 * @param {string} parentDir
 * @param {any} oldFolderName
 * @param {any} newFolderName
 * @param {any} composedTitle
 */
function IndexYamlEntryPatchHRef(parentDir, oldFolderName, newFolderName, composedTitle) {
    const indexPath = path.join(parentDir, FrontMatterFiles.INDEX_YAML);
    if (!fs.existsSync(indexPath)) return;

    let content = fs.readFileSync(indexPath, 'utf8');
    const escaped = String(oldFolderName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const selfRegex = new RegExp(
        `(\\s*-\\s+title:\\s*)([^\\n]+)(\\n\\s+href:\\s+)${escaped}/index\\.md`,
        'g',
    );
    content = content.replace(
        new RegExp(`(href:\\s*)${escaped}/`, 'g'),
        (_m, g1) => `${g1}${newFolderName}/`,
    );
    content = content.replace(selfRegex, (_m, g1, _title, g3) => `${g1}${composedTitle}${g3}${newFolderName}/index.md`);

    fs.writeFileSync(indexPath, content, 'utf8');
}

/**
 * Обновляет index.yaml
 * @param {string} folderPath
 * @param {any} pureTitle
 * @param {any} sectionTypeName
 * @param {any} sectionLabel
 * @param {any} sectionIndex
 */
function IndexYamlEntryPatchSection(folderPath, pureTitle, sectionTypeName, sectionLabel, sectionIndex = '') {
    const yamlPath = path.join(folderPath, FrontMatterFiles.INDEX_YAML);
    if (!fs.existsSync(yamlPath)) return;

    let content = fs.readFileSync(yamlPath, 'utf8');

    const composedTitle =
        sectionIndex && sectionIndex.trim() !== '' ? `${sectionLabel} ${sectionIndex}. ${pureTitle}` : pureTitle;

    // Простая замена по ключам
    content = content.replace(/^(title:)(.*?)(\r?\n|$)/m, (_m, g1, _g2, g3) => `${g1} ${composedTitle}${g3}`);
    content = content.replace(/^(pureTitle:)(.*?)(\r?\n|$)/m, (_m, g1, _g2, g3) => `${g1} ${pureTitle}${g3}`);
    content = content.replace(/^(sectionType:)(.*?)(\r?\n|$)/m, (_m, g1, _g2, g3) => `${g1} ${sectionTypeName}${g3}`);
    if (sectionIndex && sectionIndex.trim() !== '') {
        content = content.replace(/^(sectionIndex:)(.*?)(\r?\n|$)/m,
            (_m, g1, _g2, g3) => `${g1} ${sectionIndex}${g3}`);
    } else {
        content = content.replace(/^sectionIndex:.*(\r?\n|$)/m, '');
    }

    fs.writeFileSync(yamlPath, content, 'utf8');
}

module.exports = { IndexYamlEntryPatchHRef, IndexYamlEntryPatchSection };
