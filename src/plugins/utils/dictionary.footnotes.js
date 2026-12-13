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
 * Позиция курсора (абсолютный offset в файле) → offset внутри распарсенной
 * строки определения. Возвращает -1, если курсор вне определения.
 * 
 * Работает построчно, предполагая, что YAML `|-` скаляр использует единый
 * отступ для всех строк (стандарт YAML).
 * @param {string} fileText
 * @param {number} cursorOffset
 * @param {number} blockStart
 * @param {number} blockEnd
 * @param {string} defField
 */
function computeCursorInDefinition(fileText, cursorOffset, blockStart, blockEnd, defField) {
    const blockText = fileText.slice(blockStart, blockEnd);
    const headerRe = new RegExp(`^(\\s+)${defField}\\s*:\\s*\\|-?\\s*\\r?\\n`, 'm');
    const hm = headerRe.exec(blockText);
    if (!hm) return -1;

    const keyIndent = hm[1].length;
    const headerEndInBlock = hm.index + hm[0].length;
    const headerEndInFile = blockStart + headerEndInBlock;

    if (cursorOffset < headerEndInFile) return -1;

    const afterHeader = blockText.slice(headerEndInBlock);
    const endRe = new RegExp(`^\\s{0,${keyIndent}}\\S`, 'm');
    const em = endRe.exec(afterHeader);
    const contentLen = em ? em.index : afterHeader.length;
    const contentEndInFile = headerEndInFile + contentLen;

    if (cursorOffset > contentEndInFile) return -1;

    // Отступ первой контентной строки — он же общий отступ скаляра.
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
            // Позиция внутри contentText (плюс-минус leading whitespace)
            const rel = cursorOffset - lineStart - trim;
            return defPos + Math.max(0, rel);
        }

        defPos += contentText.length;
        if (lineEnd < contentEndInFile) defPos += 1; // '\n'
        if (lineEnd >= contentEndInFile) break;
        lineStart = lineEnd + 1;
    }
    return defPos;
}

/**
 * Чистое ядро: вставляет `[^N]` в definition нужного термина и добавляет
 * описание в `footNotes`. Возвращает новый текст файла целиком.
 *
 * @param {{
 *   fileText: string,
 *   termKey?: string,
 *   cursorOffset?: number,
 *   footnoteContent: string,
 *   keyField?: string,      // 'term' | 'abbr'
 *   defField?: string,      // 'definition' | 'full'
 *   footNotesField?: string // 'footNotes' (по умолчанию)
 * }} opts
 * @returns {{ newFileText: string, newNumber: number, termKey: string }}
 */
function addFootnoteToDictionary({
    fileText,
    termKey,
    cursorOffset,
    footnoteContent,
    keyField = 'term',
    defField = 'definition',
    footNotesField = 'footNotes',
}) {
    if (!fileText || typeof fileText !== 'string') {
        throw new Error('addFootnoteToDictionary: fileText is required');
    }
    if (!footnoteContent || !String(footnoteContent).trim()) {
        throw new Error('addFootnoteToDictionary: footnoteContent is required');
    }

    let entries;
    try {
        entries = yaml.load(fileText);
    } catch (err) {
        throw new Error(`YAML parse error: ${String(err)}`);
    }
    if (!Array.isArray(entries)) {
        throw new Error('Dictionary must be a YAML array');
    }

    // 1. Определяем целевой термин
    let resolvedTerm = termKey;
    let block = null;
    if (typeof cursorOffset === 'number') {
        block = findBlockByOffset(fileText, cursorOffset, keyField);
        if (!block) {
            throw new Error(`Курсор не находится внутри блока "${keyField}: …"`);
        }
        if (termKey && block.termKey !== termKey) {
            throw new Error(
                `Курсор внутри блока "${block.termKey}", а ожидался "${termKey}"`
            );
        }
        resolvedTerm = block.termKey;
    }
    if (!resolvedTerm) {
        throw new Error('Нужно указать termKey или cursorOffset');
    }

    const entry = entries.find(
        e => e && typeof e === 'object' && unquoteYaml(String(e[keyField] || '')) === resolvedTerm
    );
    if (!entry) {
        throw new Error(`"${resolvedTerm}" не найден в словаре`);
    }

    // 2. Новый номер = max([^K]) + 1
    const definitionStr = String(entry[defField] || '');
    const refs = new Set();
    for (const mm of definitionStr.matchAll(/\[\^(\d+)\]/g)) {
        refs.add(parseInt(mm[1], 10));
    }
    const maxRef = refs.size > 0 ? Math.max(...refs) : 0;
    const newNumber = maxRef + 1;

    // 3. Позиция вставки `[^N]`
    let defCursor;
    if (block && typeof cursorOffset === 'number') {
        defCursor = computeCursorInDefinition(
            fileText,
            cursorOffset,
            block.blockStart,
            block.blockEnd,
            defField
        );
        if (defCursor < 0) {
            throw new Error(`Курсор не внутри ${defField} термина "${resolvedTerm}"`);
        }
        if (defCursor > definitionStr.length) {
            defCursor = definitionStr.length;
        }
    } else {
        defCursor = definitionStr.length;
    }

    // 4. Вставляем маркер
    const marker = `[^${newNumber}]`;
    const newDefinition =
        definitionStr.slice(0, defCursor) + marker + definitionStr.slice(defCursor);

    // 5. Синхронизируем footNotes
    const existing = Array.isArray(entry[footNotesField])
        ? entry[footNotesField].map(String)
        : [];
    // Гарантируем, что «дыр» между старыми маркерами и их описаниями нет:
    // если длина меньше maxRef — дополняем пустыми, если больше — обрезаем.
    while (existing.length < maxRef) existing.push('');
    existing.length = maxRef;
    existing.push(sanitizeFootnote(String(footnoteContent).trim()));

    entry[defField] = newDefinition;
    entry[footNotesField] = existing;

    // 6. Полная пересборка YAML
    const header = extractHeader(fileText, keyField);
    const newFileText = serializeDictionaryFile(entries, header, { keyField, defField });

    return { newFileText, newNumber, termKey: resolvedTerm };
}

module.exports = {
    sanitizeFootnote,
    unquoteYaml,
    findBlockByOffset,
    computeCursorInDefinition,
    addFootnoteToDictionary,
};