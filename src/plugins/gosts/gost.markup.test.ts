import { describe, expect, it } from '@jest/globals';
import {
    resolveGostUrl,
    buildGostLink,
    createRelativeGostLink,
    createDirectHtmlGostLink,
    buildGostAnchor,
} from './gost.markup.js';

const BASE = {
    docPath: '/docs/ru/section/page.md',
    langDir: '/docs/ru',
    gostIndexPath: '/docs/ru/Дополнительнаяинформация/ГОСТы/index.md',
    anchor: 'gost-gost_11371_78',
    lang: 'ru',
};

describe('gost.markup.buildGostAnchor', () => {
    it('01.1#01 should build anchor from code via slugify', () => {
        expect(buildGostAnchor('ГОСТ 11371-78')).toBe('gost-gost_11371_78');
    });
    it('01.1#02 should handle latin codes', () => {
        expect(buildGostAnchor('ISO 9001')).toBe('gost-iso_9001');
    });
});

describe('gost.markup.resolveGostUrl', () => {
    it('01.2#01 relative path → starts with ./ or ../ and contains encoded path', () => {
        const url = resolveGostUrl({ ...BASE, pathType: 'relative' });
        // path.relative из подпапки в соседнюю папку вернёт "../", encodeURI закодирует кириллицу
        expect(url).toMatch(/^\.\.?\//); // начинается с ./ или ../
        expect(url).toContain('index.md#gost-gost_11371_78');
    });
    it('01.2#02 direct path → starts with /<lang>/ and ends with .html#...', () => {
        const url = resolveGostUrl({ ...BASE, pathType: 'direct' });
        expect(url).toMatch(/^\/ru\//);
        // Исправлено: используем стандартный .endsWith() вместо несуществующего toEndWith()
        expect(url.endsWith('.html#gost-gost_11371_78')).toBe(true);
    });
});

describe('gost.markup.buildGostLink', () => {
    it('01.3#01 md format → [text](url)', () => {
        const link = buildGostLink({
            ...BASE,
            format: 'md',
            pathType: 'relative',
            linkText: 'ГОСТ 11371-78',
        });
        // Разрешаем как ./, так и ../, так как это зависит от глубины вложенности docPath
        expect(link).toMatch(/^\[ГОСТ 11371-78\]\(\.\.?\//);
        expect(link).toContain('index.md#gost-gost_11371_78)');
    });
    it('01.3#02 html format → <a href="...">text</a>', () => {
        const link = buildGostLink({
            ...BASE,
            format: 'html',
            pathType: 'direct',
            linkText: 'ГОСТ 11371-78',
        });
        expect(link).toMatch(/^<a href="\/ru\/.*">ГОСТ 11371-78<\/a>$/);
    });
});

describe('gost.markup convenience builders', () => {
    it('01.4#01 createRelativeGostLink → md + relative', () => {
        const link = createRelativeGostLink({
            ...BASE, linkText: 'X',
            format: 'md',
            pathType: 'direct'
        });
        expect(link).toMatch(/^\[X\]\(\.\.?\//);
    });
    it('01.4#02 createDirectHtmlGostLink → html + direct', () => {
        const link = createDirectHtmlGostLink({
            ...BASE, linkText: 'X',
            format: 'md',
            pathType: 'relative'
        });
        expect(link).toMatch(/^<a href="\/ru\//);
    });
});