import { describe, expect, it } from '@jest/globals';
import {
    buildTermMarkup,
    unwrapTermMarkup,
    resolveTermTarget,
    wordRangeAt,
    escapeHtmlText,
    escapeHtmlAttr,
} from './term.markup.js';

describe('term.markup.escapeHtmlText', () => {
    it('01.1#01 should escape <, >, &', () => {
        expect(escapeHtmlText('<b>')).toBe('&lt;b&gt;');
        expect(escapeHtmlText('a&b')).toBe('a&amp;b');
    });
    it('01.1#02 should return empty string for empty input', () => {
        expect(escapeHtmlText('')).toBe('');
    });
});

describe('term.markup.escapeHtmlAttr', () => {
    it('01.2#01 should escape quotes', () => {
        expect(escapeHtmlAttr('a"b')).toBe('a&quot;b');
    });
});

describe('term.markup.buildTermMarkup', () => {
    it('01.3#01 should build simple term markup (md format)', () => {
        const result = buildTermMarkup({
            format: 'md',
            visibleText: 'API',
            canonicalTerm: 'API',
            docPath: '/docs/ru/page.md',
            langDir: '/docs/ru',
            termIndexPath: '/docs/ru/terms/index.md',
            anchor: 'term-api',
            lang: 'ru',
        });
        expect(result).toBe('<abbr class="term">API</abbr>');
    });

    it('01.3#02 should add data-term when canonical differs from visible', () => {
        const result = buildTermMarkup({
            format: 'md',
            visibleText: 'API',
            canonicalTerm: 'Application Programming Interface',
            docPath: '/docs/ru/page.md',
            langDir: '/docs/ru',
            termIndexPath: '/docs/ru/terms/index.md',
            anchor: 'term-api',
            lang: 'ru',
        });
        expect(result).toContain('data-term="Application Programming Interface"');
        expect(result).toContain('>API</abbr>');
    });

    it('01.3#03 should wrap in <a> for html format', () => {
        const result = buildTermMarkup({
            format: 'html',
            visibleText: 'API',
            canonicalTerm: 'API',
            docPath: '/docs/ru/page.md',
            langDir: '/docs/ru',
            termIndexPath: '/docs/ru/terms/index.md',
            anchor: 'term-api',
            lang: 'ru',
        });
        expect(result).toMatch(/^<a href="[^"]+"><abbr class="term">API<\/abbr><\/a>$/);
    });
});

describe('term.markup.unwrapTermMarkup', () => {
    it('01.4#01 should extract inner text from simple term', () => {
        expect(unwrapTermMarkup('<abbr class="term">API</abbr>')).toBe('API');
    });

    it('01.4#02 should extract inner text from wrapped term', () => {
        expect(
            unwrapTermMarkup('<a href="/ru/terms/index.html#term-api"><abbr class="term">API</abbr></a>')
        ).toBe('API');
    });

    it('01.4#03 should return null for non-term markup', () => {
        expect(unwrapTermMarkup('<abbr>GOST</abbr>')).toBeNull();
        expect(unwrapTermMarkup('plain text')).toBeNull();
    });
});

describe('term.markup.resolveTermTarget', () => {
    it('01.5#01 should find term around cursor', () => {
        const text = 'Text <abbr class="term">API</abbr> more';
        // Курсор внутри содержимого "API" (позиция 25 = 'P'),
        // а не внутри открывающего тега (позиция 15 = атрибут class).
        const result = resolveTermTarget({ text, cursorOffset: 25 });
        expect(result).not.toBeNull();
        expect(result!.visibleText).toBe('API');
        expect(result!.alreadyWrapped).toBe(true);
    });

    it('01.5#01b should return null when cursor is inside opening tag attributes', () => {
        const text = 'Text <abbr class="term">API</abbr> more';
        // Позиция 15 — внутри 'class="term"', до закрывающего '>' открывающего тега.
        const result = resolveTermTarget({ text, cursorOffset: 15 });
        expect(result).toBeNull();
    });

    it('01.5#01c should return null when cursor is exactly on opening "<"', () => {
        const text = 'Text <abbr class="term">API</abbr> more';
        const result = resolveTermTarget({ text, cursorOffset: 5 });
        expect(result).toBeNull();
    });

    it('01.5#02 should use selection when provided', () => {
        const text = 'Text API more';
        const result = resolveTermTarget({
            text,
            cursorOffset: 7,
            selectionStart: 5,
            selectionEnd: 8,
        });
        expect(result).not.toBeNull();
        expect(result!.visibleText).toBe('API');
        expect(result!.alreadyWrapped).toBe(false);
    });

    it('01.5#03 should use word range when no selection', () => {
        const text = 'Text API more';
        const result = resolveTermTarget({
            text,
            cursorOffset: 7,
            wordStart: 5,
            wordEnd: 8,
        });
        expect(result).not.toBeNull();
        expect(result!.visibleText).toBe('API');
    });

    it('01.5#04 should return null when nothing found', () => {
        const result = resolveTermTarget({ text: '', cursorOffset: 0 });
        expect(result).toBeNull();
    });
});

describe('term.markup.wordRangeAt', () => {
    it('01.6#01 should find word boundaries', () => {
        const text = 'Text API more';
        const result = wordRangeAt(text, 7);
        expect(result).toEqual({ start: 5, end: 8 });
    });

    it('01.6#02 should return null for whitespace', () => {
        const text = 'Text   more';
        const result = wordRangeAt(text, 5);
        expect(result).toBeNull();
    });

    it('01.6#03 should handle cyrillic', () => {
        const text = 'Текст Привет мир';
        const result = wordRangeAt(text, 8);
        expect(result).toEqual({ start: 6, end: 12 });
    });
});