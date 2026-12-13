// @ts-nocheck
import { describe, expect, it, afterEach } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const {
    validateYamlFiles,
    findLoneCr,
    dominantEol,
    normalizeEol,
    YamlValidationError,
} = require('./linter.yaml.js');

const tmpDirs: string[] = [];
function makeProject(files: Record<string, string | Buffer>): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yaml-'));
    tmpDirs.push(dir);
    for (const [rel, content] of Object.entries(files)) {
        const p = path.join(dir, rel);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        if (Buffer.isBuffer(content)) fs.writeFileSync(p, content);
        else fs.writeFileSync(p, content, 'utf8');
    }
    return dir;
}

afterEach(() => {
    while (tmpDirs.length) {
        try { fs.rmSync(tmpDirs.pop(), { recursive: true, force: true }); } catch { /* noop */ }
    }
});

describe('findLoneCr', () => {
    it('пусто → []', () => {
        expect(findLoneCr(Buffer.from('abc\n'))).toEqual([]);
    });
    it('CRLF → []', () => {
        expect(findLoneCr(Buffer.from('a\r\nb\r\n'))).toEqual([]);
    });
    it('lone CR → offsets', () => {
        const buf = Buffer.from('a\rb\nc');
        expect(findLoneCr(buf)).toEqual([1]);
    });
    it('трейлинг CR → offset', () => {
        const buf = Buffer.from('abc\r');
        expect(findLoneCr(buf)).toEqual([3]);
    });
});

describe('dominantEol / normalizeEol', () => {
    it('LF доминирует', () => {
        expect(dominantEol('a\nb\r\nc')).toBe('\n');
    });
    it('CRLF доминирует', () => {
        expect(dominantEol('a\r\nb\r\nc')).toBe('\r\n');
    });
    it('нормализация в LF', () => {
        expect(normalizeEol('a\r\nb\rc\n', '\n')).toBe('a\nb\nc\n');
    });
    it('нормализация в CRLF', () => {
        expect(normalizeEol('a\nb\rc\n', '\r\n')).toBe('a\r\nb\r\nc\r\n');
    });
});

describe('validateYamlFiles — clean', () => {
    it('нет проблем → success: true', () => {
        const dir = makeProject({
            'a.yaml': 'key: value\n',
            'b/c.yml': 'key:\n  - one\n  - two\n',
        });
        const r = validateYamlFiles(dir);
        expect(r.success).toBe(true);
        expect(r.totalFiles).toBe(2);
        expect(r.issues).toEqual([]);
    });
});

describe('validateYamlFiles — lone CR', () => {
    it('обнаруживает и не нормализует без fix', () => {
        const dir = makeProject({
            'toc.yaml': 'href: index.yaml\ritems: []\r',
        });
        const r = validateYamlFiles(dir);
        expect(r.success).toBe(false);
        expect(r.issues[0].reason).toMatch(/Lone CR/);
        // файл не тронут
        const buf = fs.readFileSync(path.join(dir, 'toc.yaml'));
        expect(findLoneCr(buf).length).toBeGreaterThan(0);
    });

    it('с fix → нормализует и re-парсит успешно', () => {
        const dir = makeProject({
            'toc.yaml': 'href: index.yaml\ritems: []\n',
        });
        const r = validateYamlFiles(dir, { fix: true });
        expect(r.success).toBe(true);
        expect(r.modifiedFiles.length).toBe(1);
        const buf = fs.readFileSync(path.join(dir, 'toc.yaml'));
        expect(findLoneCr(buf)).toEqual([]);
    });
});

describe('validateYamlFiles — parse error', () => {
    it('реальный YAML-синтаксис → issue, не modified', () => {
        const dir = makeProject({
            'bad.yaml': 'foo: [unclosed\n',
        });
        const r = validateYamlFiles(dir);
        expect(r.success).toBe(false);
        expect(r.issues[0].reason).toBe('YAML parse error');
        expect(r.modifiedFiles).toEqual([]);
    });

    it('parse error НЕ правится fix-режимом', () => {
        const dir = makeProject({
            'bad.yaml': 'foo: [unclosed\n',
        });
        const r = validateYamlFiles(dir, { fix: true });
        expect(r.success).toBe(false);
        expect(r.issues.some(i => i.reason === 'YAML parse error')).toBe(true);
    });
});

describe('validateYamlFiles — рекурсия и skip', () => {
    it('пропускает node_modules и скрытые', () => {
        const dir = makeProject({
            'ok.yaml': 'a: 1\n',
            'node_modules/x.yaml': 'bad\r\r',
            '.hidden/y.yaml': 'bad\r\r',
        });
        const r = validateYamlFiles(dir);
        expect(r.totalFiles).toBe(1);
    });

    it('расширения фильтруются', () => {
        const dir = makeProject({
            'a.yaml': 'ok\n',
            'b.yml': 'ok\n',
            'c.json': 'bad\r\r',
        });
        const r = validateYamlFiles(dir);
        expect(r.totalFiles).toBe(2);
    });
});

describe('YamlValidationError', () => {
    it('message содержит пути и причины', () => {
        const dir = makeProject({
            'a.yaml': 'bad\r\r',
            'b.yaml': 'foo: [unclosed\n',
        });
        const result = validateYamlFiles(dir);
        const err = new YamlValidationError(result);
        expect(err.message).toContain('a.yaml');
        expect(err.message).toContain('b.yaml');
        expect(err.message).toContain('Lone CR');
        expect(err.message).toContain('YAML parse error');
        expect(err.issues.length).toBeGreaterThanOrEqual(2);
    });

    it('при отсутствии проблем — пустое, но конструируется', () => {
        const err = new YamlValidationError({
            success: true, totalFiles: 0, issues: [], modifiedFiles: [],
        });
        expect(err.message).toContain('Невалидные YAML-файлы (0 из 0)');
    });
});