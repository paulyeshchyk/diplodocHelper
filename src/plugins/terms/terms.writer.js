// @ts-nocheck
const fs = require('fs');
const path = require('path');
const { termAnchorId, termOccurrenceId, escapeHtml } = require('./terms.model.js');
const { renderTemplate } = require('./terms.template.js');

class TermsLocalization {
    static getLabels(lang, options = {}) {
        const isRu = lang === 'ru';
        const cutTitle =
            options.usageCutTitle && options.usageCutTitle[lang]
                ? options.usageCutTitle[lang]
                : isRu
                    ? 'Встречается в'
                    : 'Appears in';

        return {
            isRu,
            cutTitle,
            title: isRu ? 'Список терминов' : 'Terms',
            unusedText: isRu ? '_В статьях не используется._' : '_Not used in articles._',
            noDictWarning: isRu ? '⚠️ Нет в словаре.' : '⚠️ Not in dictionary.',
        };
    }

    static formatUndefinedBanner(isRu, undefinedTerms) {
        const list = undefinedTerms.map(a => a.term).join(', ');
        return isRu
            ? `> ⚠️ **Нет в словаре:** ${list}.`
            : `> ⚠️ **Not in dictionary:** ${list}.`;
    }
}

/**
 * Построитель списка вхождений терминов (ссылка на документ + ссылки на параграфы с новой строки).
 */
class TermOccurrenceBuilder {
    /**
     * @param {string} term
     * @param {Array<{ title: string, href: string, occurrences: number }>} pages
     * @param {string} lang
     * @returns {string[]}
     */
    static buildLines(term, pages, lang) {
        const occurrenceLines = [];

        for (const page of pages) {
            const linksHtml = this.buildPageOccurrenceLinks(term, page, lang);

            occurrenceLines.push(
                renderTemplate('occ.line.md', {
                    TITLE: page.title,
                    URL: `../../${page.href}`,
                    LINKS: `\n  Вхождения: ${linksHtml}`,
                })
            );
        }

        return occurrenceLines;
    }

    /**
     * @param {string} term
     * @param {{ href: string, occurrences: number }} page
     * @param {string} lang
     * @returns {string}
     */
    static buildPageOccurrenceLinks(term, page, lang) {
        const htmlPath = page.href.replace(/\.md$/i, '.html');
        const occBaseUrl = encodeURI(`/${lang}/${htmlPath}`);

        const occLinks = [];
        for (let i = 1; i <= page.occurrences; i++) {
            const occId = termOccurrenceId(term, i);
            occLinks.push(
                renderTemplate('occ.link.md', {
                    HREF: `${occBaseUrl}#${occId}`,
                    N: String(i),
                })
            );
        }

        return renderTemplate('occ.list.md', { LINKS: occLinks.join('') });
    }
}

/**
 * Рендерер отдельных Markdown-блоков страницы терминов.
 */
class TermMarkdownRenderer {
    /**
     * @param {string} title
     * @returns {string[]}
     */
    static renderHeader(title) {
        return [
            renderTemplate('frontmatter.md', { TITLE: title }),
            '',
            `# ${title}`,
            '',
        ];
    }

    /**
     * @param {string} letter
     * @param {boolean} needsLeadingBlankLine
     * @returns {string[]}
     */
    static renderLetterHeading(letter, needsLeadingBlankLine) {
        const result = [];
        if (needsLeadingBlankLine) {
            result.push('');
        }
        result.push(renderTemplate('letter.md', { LETTER: letter }), '');
        return result;
    }

    /**
     * @param {object} entry
     * @param {{ showWarnings: boolean, noDictWarning: string }} config
     * @returns {string[]}
     */
    static renderEntryDefinition(entry, { showWarnings, noDictWarning }) {
        const anchorId = termAnchorId(entry.term);
        const result = [];

        if (entry.definedInDictionary) {
            result.push(
                renderTemplate('entry.md', {
                    ANCHOR_ID: anchorId,
                    TERM: escapeHtml(entry.term),
                    DEFINITION: entry.definition,
                })
            );
        } else {
            result.push(
                renderTemplate('entry.undefined.md', {
                    ANCHOR_ID: anchorId,
                    TERM: escapeHtml(entry.term),
                })
            );
            if (showWarnings) {
                result.push('', renderTemplate('entry.warning.md', { TEXT: noDictWarning }));
            }
        }

        result.push('');
        return result;
    }

    /**
     * @param {string} unusedText
     * @returns {string[]}
     */
    static renderUnusedBlock(unusedText) {
        return [renderTemplate('unused.md', { TEXT: unusedText }), ''];
    }

    /**
     * @param {string} cutTitle
     * @param {string[]} occurrenceLines
     * @returns {string[]}
     */
    static renderOccurrencesCut(cutTitle, occurrenceLines) {
        return [
            renderTemplate('cut.md', {
                TITLE: cutTitle,
                CONTENT: occurrenceLines.join('\n'),
            }),
            '',
        ];
    }

    /**
     * @param {number} n
     * @param {string} content
     * @returns {string[]}
     */
    static renderFootnoteDef(n, content) {
        const parts = String(content).split('\n');
        if (parts.length === 1) {
            return [renderTemplate('footnote.md', { N: String(n), TEXT: parts[0] })];
        }
        const [first, ...rest] = parts;
        const result = [renderTemplate('footnote.md', { N: String(n), TEXT: first })];
        for (const l of rest) {
            result.push('    ' + l);
        }
        return result;
    }
}

/**
 * Локальные `[^1]`, `[^2]` внутри одного термина → сквозные по index.md.
 * Первый термин: [^1], [^2]; второй: [^3]; и т.д. Это гарантирует,
 * что markdown-it-footnote не смешает одинаковые метки из разных терминов.
 *
 * @param {string} text
 * @param {string[] | undefined} footNotes
 * @param {number} localStart
 * @returns {{ text: string, emitted: { n: number, content: string }[], nextCounter: number }}
 */
function applyLocalFootnotes(text, footNotes, localStart) {
    if (!footNotes || footNotes.length === 0) {
        return { text, emitted: [], nextCounter: localStart };
    }
    const localToFile = new Map();
    const emitted = [];
    let counter = localStart;
    const newText = String(text).replace(/\[\^(\d+)\]/g, (match, n) => {
        const localN = parseInt(n, 10);
        if (localToFile.has(localN)) {
            return `[^${localToFile.get(localN)}]`;
        }
        const content = footNotes[localN - 1];
        if (content === undefined) {
            // «Висячая» ссылка: описания нет — оставляем как есть (для диагностики).
            return match;
        }
        const fileN = counter++;
        localToFile.set(localN, fileN);
        emitted.push({ n: fileN, content });
        return `[^${fileN}]`;
    });
    return { text: newText, emitted, nextCounter: counter };
}

class TermsFileStorage {
    /**
     * @param {string} outputDir
     * @param {string} title
     * @param {string[]} lines
     */
    static writeAll(outputDir, title, lines) {
        const indexContent = lines.join('\n').trim() + '\n';
        fs.writeFileSync(path.join(outputDir, 'index.md'), indexContent, 'utf8');
        fs.writeFileSync(
            path.join(outputDir, 'toc.yaml'),
            `title: ${title}\nhref: index.md\n`,
            'utf8'
        );
        fs.writeFileSync(
            path.join(outputDir, 'index.yaml'),
            `title: ${title}\nhref: index.html\n`,
            'utf8'
        );
    }
}

/**
 * Оркестрант генерации страницы списка терминов.
 */
class TermsIndexWriter {
    /**
     * @param {string} outputDir
     * @param {import('./terms.model.js').TermMap} termMap
     * @param {string} lang
     * @param {{ showWarnings?: boolean, showUnused?: boolean, usageCutTitle?: { ru?: string, en?: string } }} [options]
     */
    constructor(outputDir, termMap, lang, options = {}) {
        this.outputDir = outputDir;
        this.termMap = termMap;
        this.lang = lang;
        this.showWarnings = options.showWarnings === true;
        this.showUnused = options.showUnused === true;
        this.labels = TermsLocalization.getLabels(lang, options);
    }

    /**
     * Выполняет полную сборку и запись файлов.
     */
    write() {
        const sortedEntries = this.getSortedEntries();
        const lines = [];

        lines.push(...TermMarkdownRenderer.renderHeader(this.labels.title));

        if (this.showWarnings) {
            lines.push(...this.buildUndefinedBannerLines(sortedEntries));
        }

        const { entriesLines, footnoteDefs } = this.buildEntriesLinesAndFootnotes(sortedEntries);
        lines.push(...entriesLines);

        if (footnoteDefs.length > 0) {
            lines.push('');
            for (const f of footnoteDefs) {
                lines.push(...TermMarkdownRenderer.renderFootnoteDef(f.n, f.content));
            }
        }

        TermsFileStorage.writeAll(this.outputDir, this.labels.title, lines);
    }

    /**
     * @returns {object[]}
     */
    getSortedEntries() {
        return Object.values(this.termMap).sort((a, b) => this.localeCompare(a, b));
    }

    localeCompare(a, b) {
        try {
            return a.term.localeCompare(b.term, this.lang, { sensitivity: 'base' });
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            console.error(`❌ [terms] Ошибка обработки`, msg);
            return 0;
        }
    }

    /**
     * @param {object[]} sortedEntries
     * @returns {string[]}
     */
    buildUndefinedBannerLines(sortedEntries) {
        const undefinedTerms = sortedEntries.filter(a => !a.definedInDictionary);
        if (undefinedTerms.length === 0) return [];
        return [
            TermsLocalization.formatUndefinedBanner(this.labels.isRu, undefinedTerms),
            '',
        ];
    }

    /**
     * @param {object[]} sortedEntries
     * @returns {{ entriesLines: string[], footnoteDefs: { n: number, content: string }[] }}
     */
    buildEntriesLinesAndFootnotes(sortedEntries) {
        const entriesLines = [];
        const footnoteDefs = [];
        let currentLetter = '';
        let footnoteCounter = 1;

        for (const entry of sortedEntries) {
            if (!entry.term) continue;
            try {
                const letter = entry.term.charAt(0).toUpperCase();

                if (letter !== currentLetter) {
                    const needsBlank =
                        entriesLines.length > 0 && entriesLines[entriesLines.length - 1] !== '';
                    entriesLines.push(
                        ...TermMarkdownRenderer.renderLetterHeading(letter, needsBlank)
                    );
                    currentLetter = letter;
                }

                const transformed = applyLocalFootnotes(
                    entry.definition,
                    entry.footNotes,
                    footnoteCounter
                );
                footnoteCounter = transformed.nextCounter;
                footnoteDefs.push(...transformed.emitted);

                const entryForRender = { ...entry, definition: transformed.text };

                entriesLines.push(
                    ...TermMarkdownRenderer.renderEntryDefinition(entryForRender, {
                        showWarnings: this.showWarnings,
                        noDictWarning: this.labels.noDictWarning,
                    })
                );

                if (entry.rank === 0) {
                    if (this.showUnused) {
                        entriesLines.push(
                            ...TermMarkdownRenderer.renderUnusedBlock(this.labels.unusedText)
                        );
                    }
                    continue;
                }

                const occurrenceLines = TermOccurrenceBuilder.buildLines(
                    entry.term,
                    entry.pages,
                    this.lang
                );
                entriesLines.push(
                    ...TermMarkdownRenderer.renderOccurrencesCut(
                        this.labels.cutTitle,
                        occurrenceLines
                    )
                );
            } catch (e) {
                continue;
            }
        }

        return { entriesLines, footnoteDefs };
    }

    /**
     * Backward-compat: только строки без footnote-определений.
     * @param {object[]} sortedEntries
     * @returns {string[]}
     */
    buildEntriesLines(sortedEntries) {
        return this.buildEntriesLinesAndFootnotes(sortedEntries).entriesLines;
    }
}

/**
 * Фасад-функция для обратной совместимости с существующими вызовами.
 *
 * @param {string} outputDir
 * @param {import('./terms.model.js').TermMap} termMap
 * @param {string} lang
 * @param {{ showWarnings?: boolean, showUnused?: boolean, usageCutTitle?: { ru?: string, en?: string } }} [options]
 */
function writeTermsIndex(outputDir, termMap, lang, options = {}) {
    const writer = new TermsIndexWriter(outputDir, termMap, lang, options);
    writer.write();
}

module.exports = {
    writeTermsIndex,
    TermsIndexWriter,
    TermsLocalization,
    TermOccurrenceBuilder,
    TermMarkdownRenderer,
    TermsFileStorage,
    applyLocalFootnotes,
};