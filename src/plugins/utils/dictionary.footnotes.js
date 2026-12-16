'use strict';
const yaml = require('js-yaml');
const { Sanitizer } = require('./sanitize');
const { serializeDictionaryFile, extractHeader } = require('./dictionary.serializer');

/**
 * Сноска: разрешён только `<a ...>` и `</a>`. Все прочие теги и HTML-комментарии
 * вырезаются. Небезопасные протоколы (`javascript:`, `data:`, `vbscript:`) в `<a href>`
 * отбрасываются вместе с открывающим тегом.
 *
 * @param {string} text
 * @returns {string}
 */
function sanitizeFootnote(text) {
    let s = String(text || '').trim();
    if (!s) return '';

    // 1. Убираем HTML-комментарии целиком
    s = s.replace(/<!--[\s\S]*?-->/g, '');

    // 2. Оставляем только <a>…</a>, остальное вырезаем
    let out = '';
    let lastIndex = 0;
    const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
    let m;
    while ((m = tagRe.exec(s)) !== null) {
        out += s.slice(lastIndex, m.index);
        const tagName = m[1].toLowerCase();
        const fullTag = m[0];
        const isClosing = fullTag.charAt(1) === '/';

        if (tagName === 'a') {
            if (!isClosing) {
                const hrefMatch = fullTag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
                const href = (hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? '') : '').trim();
                if (/^(?:javascript|vbscript|data):/i.test(href)) {
                    lastIndex = m.index + fullTag.length;
                    continue; // небезопасный протокол — тег вырезаем
                }
            }
            out += fullTag;
        }
        lastIndex = m.index + fullTag.length;
    }
    out += s.slice(lastIndex);

    return out;
}

/**
 * @param {string} s
 */
function unquoteYaml(s) {
    if (!s) return '';
    if (s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1).replace(/\\"/g, '"');
    if (s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
    return s;
}

/**
 * Блок `- <keyField>: …` в котором лежит offset.
 * @param {string} fileText
 * @param {number} offset
 * @param {string} keyField
 * @returns {{termKey: string;blockStart: number;blockEnd: number;} | null}
 */
function findBlockByOffset(fileText, offset, keyField) {
    const re = new RegExp(`^-\\s+${keyField}\\s*:\\s*(.*)$`, 'gm');
    const matches = [];
    let m;
    while ((m = re.exec(fileText)) !== null) {
        matches.push({ start: m.index, termKey: unquoteYaml(m[1].trim()) });
    }
    if (matches.length === 0) return null;

    let idx = -1;
    for (let i = 0; i < matches.length; i++) {
        if (matches[i].start <= offset) idx = i;
        else break;
    }
    if (idx < 0) return null;

    const blockStart = matches[idx].start;
    const blockEnd = idx + 1 < matches.length ? matches[idx + 1].start : fileText.length;
    return { termKey: matches[idx].termKey, blockStart, blockEnd };
}

/**
 * Позиция курсора (абсолютный offset в файле) → offset внутри распарсенного
 * значения поля. Возвращает -1, если курсор вне поля.
 * 
 * Поддерживает:
 *   - multiline block scalars: `field: |`, `field: |-`, `field: >`, `field: >-`
 *   - inline: `field: значение` (в т.ч. `- field: значение` для первого поля блока)
 * @param {string} fileText
 * @param {number} cursorOffset
 * @param {number} blockStart
 * @param {number} blockEnd
 * @param {string} defField
 */
function computeCursorInDefinition(fileText, cursorOffset, blockStart, blockEnd, defField) {
    const blockText = fileText.slice(blockStart, blockEnd);
    const blockOffset = cursorOffset - blockStart;

    // ─── 1) Block scalar: | |- > >-
    const blockRe = new RegExp(`^(\\s*)${defField}\\s*:\\s*[|>]-?\\s*\\r?\\n`, 'm');
    const bm = blockRe.exec(blockText);

    if (bm) {
        const keyIndent = bm[1].length;
        const headerEndInBlock = bm.index + bm[0].length;
        const headerEndInFile = blockStart + headerEndInBlock;

        if (cursorOffset < headerEndInFile) return -1;

        const afterHeader = blockText.slice(headerEndInBlock);
        const endRe = new RegExp(`^\\s{0,${keyIndent}}\\S`, 'm');
        const em = endRe.exec(afterHeader);
        const contentLen = em ? em.index : afterHeader.length;
        const contentEndInFile = headerEndInFile + contentLen;

        if (cursorOffset > contentEndInFile) return -1;

        const firstLineMatch = afterHeader.match(/^([ \t]*)/);
        const contentIndent = firstLineMatch ? firstLineMatch[1].length : 0;

        let lineStart = headerEndInFile;
        let defPos = 0;
        while (lineStart <= contentEndInFile) {
            const nlIdx = fileText.indexOf('\n', lineStart);
            const lineEnd = nlIdx === -1 || nlIdx >= contentEndInFile ? contentEndInFile : nlIdx;
            const lineText = fileText.slice(lineStart, lineEnd);
            const leading = (lineText.match(/^[ \t]*/) || [''])[0].length;
            const trim = Math.min(leading, contentIndent);
            const contentText = lineText.slice(trim);

            if (cursorOffset <= lineEnd) {
                const rel = cursorOffset - lineStart - trim;
                return defPos + Math.max(0, rel);
            }

            defPos += contentText.length;
            if (lineEnd < contentEndInFile) defPos += 1;
            if (lineEnd >= contentEndInFile) break;
            lineStart = lineEnd + 1;
        }
        return defPos;
    }

    // ─── 2) Inline: `field: значение` (в т.ч. `- field: значение`)
    const inlineRe = new RegExp(`^(\\s*-?\\s*)${defField}\\s*:\\s*(.*)$`, 'm');
    const im = inlineRe.exec(blockText);
    if (!im) return -1;

    const lineStart = im.index;
    const lineEnd = im.index + im[0].length;
    const valueStart = lineEnd - im[2].length;

    if (blockOffset < lineStart || blockOffset > lineEnd) return -1;
    return Math.max(0, blockOffset - valueStart);
}

/**
 * @typedef {Object} FootnoteFieldSpec
 * @property {string} name
 * @property {string} arrayField
 * @property {'multiline'|'inline'} [style]
 */

/**
 * Вставляет `[^N]` в указанное поле записи и синхронизирует массив описаний.
 * Backward-compat: если `footnoteFields` не передан — используется
 * `[{ name: defField, arrayField: footNotesField, style: 'multiline' }]`.
 *
 * @param {{
 *   fileText: string,
 *   termKey?: string,
 *   cursorOffset?: number,
 *   footnoteContent: string,
 *   keyField?: string,
 *   defField?: string,               // legacy
 *   footNotesField?: string,         // legacy
 *   footnoteFields?: FootnoteFieldSpec[],   // новое
 *   preferredField?: string,                // новое
 *   returnEntries?: boolean,                // новое
 * }} opts
 * @returns {{
 *   newFileText?: string,
 *   entries?: any[],
 *   header?: string,
 *   newNumber: number,
 *   termKey: string,
 *   fieldName: string,
 * }}
 */
function addFootnoteToDictionary({
    fileText,
    termKey,
    cursorOffset,
    footnoteContent,
    keyField = 'term',
    defField = 'definition',
    footNotesField = 'footNotes',
    footnoteFields,
    preferredField,
    returnEntries = false,
}) {
    if (!fileText || typeof fileText !== 'string') {
        throw new Error('addFootnoteToDictionary: fileText is required');
    }
    if (!footnoteContent || !String(footnoteContent).trim()) {
        throw new Error('addFootnoteToDictionary: footnoteContent is required');
    }

    // 1. Список допустимых полей
    let fields;
    if (Array.isArray(footnoteFields) && footnoteFields.length > 0) {
        fields = footnoteFields.map(f => ({
            name: f.name,
            arrayField: f.arrayField,
            style: f.style || 'multiline',
        }));
    } else {
        fields = [{ name: defField, arrayField: footNotesField, style: 'multiline' }];
    }

    // 2. Выбор целевого поля
    let target = null;
    if (preferredField) target = fields.find(f => f.name === preferredField) || null;
    if (!target) target = fields.find(f => f.style === 'multiline') || fields[0];
    if (!target) throw new Error('addFootnoteToDictionary: no footnote-capable field');

    // 3. Parse
    let entries;
    try {
        entries = yaml.load(fileText);
    } catch (err) {
        throw new Error(`YAML parse error: ${String(err)}`);
    }
    if (!Array.isArray(entries)) throw new Error('Dictionary must be a YAML array');

    // 4. Найти запись
    let resolvedTerm = termKey;
    let block = null;
    if (typeof cursorOffset === 'number') {
        block = findBlockByOffset(fileText, cursorOffset, keyField);
        if (!block) throw new Error(`Курсор не находится внутри блока "${keyField}: …"`);
        if (termKey && block.termKey !== termKey) {
            throw new Error(`Курсор внутри блока "${block.termKey}", а ожидался "${termKey}"`);
        }
        resolvedTerm = block.termKey;
    }
    if (!resolvedTerm) throw new Error('Нужно указать termKey или cursorOffset');

    const entry = entries.find(
        e => e && typeof e === 'object' && unquoteYaml(String(e[keyField] || '')) === resolvedTerm
    );
    if (!entry) throw new Error(`"${resolvedTerm}" не найден в словаре`);

    // 5. Max [^N] — только в целевом поле этой записи
    const fieldText = String(entry[target.name] || '');
    const refs = new Set();
    for (const mm of fieldText.matchAll(/\[\^(\d+)\]/g)) refs.add(parseInt(mm[1], 10));
    const maxRef = refs.size > 0 ? Math.max(...refs) : 0;
    const newNumber = maxRef + 1;

    // 6. Позиция вставки
    let insertAt;
    if (target.style === 'inline') {
        insertAt = fieldText.length;
    } else if (block && typeof cursorOffset === 'number') {
        const defCursor = computeCursorInDefinition(
            fileText, cursorOffset, block.blockStart, block.blockEnd, target.name
        );
        if (defCursor < 0) {
            throw new Error(`Курсор не внутри ${target.name} записи "${resolvedTerm}"`);
        }
        insertAt = Math.min(defCursor, fieldText.length);
    } else {
        insertAt = fieldText.length;
    }

    // 7. Вставка маркера + append описания
    const marker = `[^${newNumber}]`;
    entry[target.name] = fieldText.slice(0, insertAt) + marker + fieldText.slice(insertAt);

    const existing = Array.isArray(entry[target.arrayField])
        ? entry[target.arrayField].map(String)
        : [];
    while (existing.length < maxRef) existing.push('');
    existing.length = maxRef;
    existing.push(sanitizeFootnote(String(footnoteContent).trim()));
    entry[target.arrayField] = existing;

    // 8. Результат
    const header = extractHeader(fileText, keyField);
    if (returnEntries) {
        return { entries, header, newNumber, termKey: resolvedTerm, fieldName: target.name };
    }
    const newFileText = serializeDictionaryFile(entries, header, { keyField, defField });
    return { newFileText, newNumber, termKey: resolvedTerm, fieldName: target.name };
}

/**
 * Определяет, в каком поле YAML-записи стоит курсор.
 * Возвращает имя поля (из `allowedFields`) или null.
 *
 * @param {string} fileText
 * @param {number} cursorOffset — абсолютный offset в fileText
 * @param {string} keyField     — 'code' | 'abbr' | 'term'
 * @param {string[]} allowedFields — имена полей, куда можно ставить сноску
 * @returns {string|null}
 */
function findFieldAtCursor(fileText, cursorOffset, keyField, allowedFields) {
    const block = findBlockByOffset(fileText, cursorOffset, keyField);
    if (!block) return null;

    const blockText = fileText.slice(block.blockStart, block.blockEnd);
    const blockOffset = cursorOffset - block.blockStart;
    const lines = blockText.split('\n');

    let acc = 0;
    let lastField = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineEnd = acc + line.length;
        const isCurrentLine = blockOffset >= acc && blockOffset <= lineEnd;

        if (i === 0) {
            // первая строка блока — `- code: ...`
            const fm = line.match(/^-\s+(\w+)\s*:/);
            if (fm) lastField = fm[1];
        } else {
            // начало нового поля — `  field: ...`
            const m = line.match(/^\s+(\w+)\s*:/);
            if (m) lastField = m[1];
            // продолжения multiline-поля не меняют lastField
        }

        if (isCurrentLine) break;
        acc = lineEnd + 1; // + '\n'
    }

    if (lastField && allowedFields.includes(lastField)) {
        return lastField;
    }
    return null;
}

module.exports = {
    sanitizeFootnote,
    unquoteYaml,
    findBlockByOffset,
    computeCursorInDefinition,
    addFootnoteToDictionary,
    findFieldAtCursor
};