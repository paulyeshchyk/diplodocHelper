// @ts-nocheck
import { describe, expect, it, afterEach } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const { reindexDirectory } = require('./reindexer.directories.js');

const tmpDirs: string[] = [];

function makeProject(files: Record<string, string>): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reindex-'));
    tmpDirs.push(dir);
    for (const [rel, content] of Object.entries(files)) {
        const p = path.join(dir, rel);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, content, 'utf8');
    }
    return dir;
}

function toc(items: { name: string; folder: string }[]): string {
    return 'items:\n' + items.map(i =>
        `  - name: ${i.name}\n    href: ${i.folder}/index.md\n    include:\n      path: ${i.folder}/toc.yaml\n      mode: link`,
    ).join('\n') + '\n';
}

function md(fm: Record<string, string>): string {
    const lines = Object.entries(fm).map(([k, v]) => `${k}: ${v}`);
    return `---\n${lines.join('\n')}\n---\n# body\n`;
}

afterEach(() => {
    while (tmpDirs.length) {
        const d = tmpDirs.pop();
        try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* noop */ }
    }
});

function readIndex(dir: string, folder: string): string {
    const content = fs.readFileSync(path.join(dir, folder, 'index.md'), 'utf8');
    // ищем только внутри frontmatter, на всякий случай
    const m = content.match(/^sectionIndex:\s*(.+)$/m);
    if (!m) return '';
    // снимаем возможные кавычки, которые добавляет YAML.stringify
    return m[1].trim().replace(/^['"]|['"]$/g, '');
}

function readEntriesFromToc(
    dir: string,
    tocFile = 'toc.yaml',
): Array<{ folder: string; index: string }> {
    const tocPath = path.join(dir, tocFile);
    const content = fs.readFileSync(tocPath, 'utf8');
    const folders = [...content.matchAll(/href:\s*([^/\s]+)\/index\.md/g)].map(m => m[1]);
    const baseDir = path.dirname(tocPath);
    return folders.map(folder => ({ folder, index: readIndex(baseDir, folder) }));
}

describe('reindexDirectory — bump-on-conflict', () => {
    it('вставка new-2 между 1 и 2 → old-2→3, old-3→4', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'Глава 1. A', folder: '1A' },
                { name: 'Глава 2. B', folder: '2B' },
                { name: 'Глава 2. C', folder: '2C' },
                { name: 'Глава 3. D', folder: '3D' },
            ]),
            '1A/index.md': md({ title: 'Глава 1. A', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '1' }),
            '2B/index.md': md({ title: 'Глава 2. B', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '2' }),
            '2C/index.md': md({ title: 'Глава 2. C', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '2' }),
            '3D/index.md': md({ title: 'Глава 3. D', sectionType: 'Chapter', pureTitle: 'D', sectionIndex: '3' }),
        });

        reindexDirectory(dir, { sortOrder: 'none' });

        // после reindex папки могли быть переименованы — читаем реальные имена из toc
        const entries = readEntriesFromToc(dir);
        expect(entries.length).toBe(4);

        const indices = entries.map(e => e.index).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
        expect(indices).toEqual(['1', '2', '3', '4']);

        // сверяем по pureTitle: старые 2C и 3D должны получить 3 и 4
        const idxByPureTitle = Object.fromEntries(
            entries.map(e => {
                const content = fs.readFileSync(path.join(dir, e.folder, 'index.md'), 'utf8');
                const pt = content.match(/pureTitle:\s*(\S+)/)?.[1] ?? '';
                return [pt, e.index];
            }),
        );
        expect(idxByPureTitle).toEqual({ A: '1', B: '2', C: '3', D: '4' });
    });

    it('без конфликта — ничего не меняется', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'A', folder: '1A' },
                { name: 'B', folder: '2B' },
                { name: 'C', folder: '5C' },
            ]),
            '1A/index.md': md({ title: 'A', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '1' }),
            '2B/index.md': md({ title: 'B', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '2' }),
            '5C/index.md': md({ title: 'C', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '5' }),
        });

        reindexDirectory(dir, { sortOrder: 'none' });
        expect(fs.existsSync(path.join(dir, '1A'))).toBe(true);
        expect(fs.existsSync(path.join(dir, '2B'))).toBe(true);
        expect(fs.existsSync(path.join(dir, '5C'))).toBe(true);
    });
});

describe('reindexDirectory — каскад в Page', () => {
    it('Page 67 с детьми 1,2 → 67.1, 67.2 (pageCascade=own)', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'Page 67', folder: '67Page' }]),
            '67Page/index.md': md({
                title: '67 Page', sectionType: 'Page', pureTitle: '67 Page', sectionIndex: '67',
            }),
            '67Page/toc.yaml': toc([
                { name: 'A', folder: 'A' },
                { name: 'B', folder: 'B' },
            ]),
            '67Page/A/index.md': md({ title: 'A', sectionType: 'Section', pureTitle: 'A' }),
            '67Page/B/index.md': md({ title: 'B', sectionType: 'Section', pureTitle: 'B' }),
        });

        reindexDirectory(dir, { sortOrder: 'none', pageCascade: 'own' });

        // Page сохранил свой индекс
        expect(readIndex(dir, '67Page')).toBe('67');

        // Дети получили префикс 67: читаем реальные имена папок из дочернего toc
        const children = readEntriesFromToc(dir, path.join('67Page', 'toc.yaml'));
        expect(children.length).toBe(2);

        const indices = children.map(c => c.index).sort((a, b) => {
            const [a1, a2] = a.split('.').map(Number);
            const [b1, b2] = b.split('.').map(Number);
            return a1 - b1 || a2 - b2;
        });
        expect(indices).toEqual(['67.1', '67.2']);

        // И в дочернем toc href'ы обновились на новые папки
        const pageToc = fs.readFileSync(path.join(dir, '67Page', 'toc.yaml'), 'utf8');
        expect(pageToc).toContain('67.1');
        expect(pageToc).toContain('67.2');
    });

    it('Page 67 с ребёнком 68.1 → warning (fixer off)', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'Page 67', folder: '67Page' }]),
            '67Page/index.md': md({
                title: '67 Page', sectionType: 'Page', pureTitle: '67 Page', sectionIndex: '67',
            }),
            '67Page/toc.yaml': toc([{ name: 'X', folder: '681X' }]),
            '67Page/681X/index.md': md({
                title: '68.1 X', sectionType: 'Section', pureTitle: 'X', sectionIndex: '68.1',
            }),
        });

        const warnings = reindexDirectory(dir, { sortOrder: 'none' });
        expect(warnings.some(w => w.type === 'brokenPrefix')).toBe(true);
    });

    it('Page 67 с ребёнком 68.1 + fixer → ребёнок становится 67.1', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'Page 67', folder: '67Page' }]),
            '67Page/index.md': md({
                title: '67 Page', sectionType: 'Page', pureTitle: '67 Page', sectionIndex: '67',
            }),
            '67Page/toc.yaml': toc([{ name: 'X', folder: '681X' }]),
            '67Page/681X/index.md': md({
                title: '68.1 X', sectionType: 'Section', pureTitle: 'X', sectionIndex: '68.1',
            }),
        });

        const warnings = reindexDirectory(dir, { sortOrder: 'none', fixBrokenIndices: true });
        expect(warnings.some(w => w.type === 'brokenPrefix')).toBe(true);

        // старая папка переименована, реальное имя читаем из обновлённого toc
        expect(fs.existsSync(path.join(dir, '67Page', '681X'))).toBe(false);

        const children = readEntriesFromToc(dir, path.join('67Page', 'toc.yaml'));
        expect(children.length).toBe(1);
        expect(children[0].index).toBe('67.1');
    });
});

describe('reindexDirectory — compact mode', () => {
    it('гэп [57,59,60] → [1,2,3]', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'Глава 57', folder: '57A' },
                { name: 'Глава 59', folder: '59C' },
                { name: 'Глава 60', folder: '60D' },
            ]),
            '57A/index.md': md({ title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '57' }),
            '59C/index.md': md({ title: 'Глава 59', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '59' }),
            '60D/index.md': md({ title: 'Глава 60', sectionType: 'Chapter', pureTitle: 'D', sectionIndex: '60' }),
        });

        reindexDirectory(dir, { sortOrder: 'none', compact: true });

        const entries = readEntriesFromToc(dir);
        const byPureTitle = Object.fromEntries(
            entries.map(e => {
                const c = fs.readFileSync(path.join(dir, e.folder, 'index.md'), 'utf8');
                const pt = c.match(/pureTitle:\s*(\S+)/)?.[1] ?? '';
                return [pt, e.index];
            }),
        );
        expect(byPureTitle).toEqual({ A: '1', C: '2', D: '3' });
    });

    it('compact:false (default) гэп [57,59,60] сохраняется', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'Глава 57', folder: '57A' },
                { name: 'Глава 59', folder: '59C' },
                { name: 'Глава 60', folder: '60D' },
            ]),
            '57A/index.md': md({ title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '57' }),
            '59C/index.md': md({ title: 'Глава 59', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '59' }),
            '60D/index.md': md({ title: 'Глава 60', sectionType: 'Chapter', pureTitle: 'D', sectionIndex: '60' }),
        });

        reindexDirectory(dir, { sortOrder: 'none' });

        const entries = readEntriesFromToc(dir);
        const indices = entries.map(e => e.index).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
        expect(indices).toEqual(['57', '59', '60']);  // гэпа не устранили
    });

    it('compact + дети: 59→2, его 59.1→2.1', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'Глава 57', folder: '57A' },
                { name: 'Глава 59', folder: '59C' },
            ]),
            '57A/index.md': md({ title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '57' }),
            '59C/index.md': md({ title: 'Глава 59', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '59' }),
            '59C/toc.yaml': toc([{ name: 'Sub', folder: '591Sub' }]),
            '59C/591Sub/index.md': md({ title: 'Sub', sectionType: 'Section', pureTitle: 'Sub', sectionIndex: '59.1' }),
        });

        reindexDirectory(dir, { sortOrder: 'none', compact: true });

        const topEntries = readEntriesFromToc(dir);
        const chapC = topEntries.find(e => {
            const c = fs.readFileSync(path.join(dir, e.folder, 'index.md'), 'utf8');
            return /pureTitle:\s*C\b/.test(c);
        });
        expect(chapC.index).toBe('2');

        const subEntries = readEntriesFromToc(dir, path.join(chapC.folder, 'toc.yaml'));
        expect(subEntries[0].index).toBe('2.1');
    });
});