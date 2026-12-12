//@ts-nocheck

import { describe, expect, it, afterEach } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { TocYamlEntryInsertAtPosition, TocYamlEntryRemove } from '../utils/yaml.toc.entry';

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
    it('Page без индекса у детей — дети не трогаются даже в compact', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'Page 67', folder: '67Page' }]),
            '67Page/index.md': md({
                title: '67 Page', sectionType: 'Page', pureTitle: '67 Page', sectionIndex: '67',
            }),
            '67Page/toc.yaml': toc([
                { name: 'A', folder: 'A' },
                { name: 'B', folder: 'B' },
            ]),
            '67Page/A/index.md': md({ title: 'A', sectionType: 'Page', pureTitle: 'A' }),
            '67Page/B/index.md': md({ title: 'B', sectionType: 'Page', pureTitle: 'B' }),
        });

        reindexDirectory(dir, { sortOrder: 'none', compact: true });

        expect(readIndex(dir, '67Page')).toBe('67');
        // Page без префикса — не индексируется
        expect(readIndex(dir, '67Page/A')).toBe('');
        expect(readIndex(dir, '67Page/B')).toBe('');
    });

    it('Page 67 + Page 68.1 внутри → warning foreignPrefix (fix off)', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'Page 67', folder: '67Page' }]),
            '67Page/index.md': md({
                title: '67 Page', sectionType: 'Page', pureTitle: '67 Page', sectionIndex: '67',
            }),
            '67Page/toc.yaml': toc([{ name: 'X', folder: '681X' }]),
            '67Page/681X/index.md': md({
                title: '68.1 X', sectionType: 'Page', pureTitle: 'X', sectionIndex: '68.1',
            }),
        });

        const warnings = reindexDirectory(dir, { sortOrder: 'none' });
        expect(warnings.some((w: { type: string; }) => w.type === 'foreignPrefix')).toBe(true);
        // без fix — оставляем как было
        const children = readEntriesFromToc(dir, path.join('67Page', 'toc.yaml'));
        expect(children[0].index).toBe('68.1');
    });

    it('Page 67 + Page 68.1 + fixBrokenIndices → 67.1', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'Page 67', folder: '67Page' }]),
            '67Page/index.md': md({
                title: '67 Page', sectionType: 'Page', pureTitle: '67 Page', sectionIndex: '67',
            }),
            '67Page/toc.yaml': toc([{ name: 'X', folder: '681X' }]),
            '67Page/681X/index.md': md({
                title: '68.1 X', sectionType: 'Page', pureTitle: 'X', sectionIndex: '68.1',
            }),
        });

        const warnings = reindexDirectory(dir, { sortOrder: 'none', fixBrokenIndices: true });
        expect(warnings.some((w: { type: string; }) => w.type === 'foreignPrefix')).toBe(true);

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

    it('compact + дети: Chapter 59→2, его Page 59.1→2.1', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'Глава 57', folder: '57A' },
                { name: 'Глава 59', folder: '59C' },
            ]),
            '57A/index.md': md({ title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '57' }),
            '59C/index.md': md({ title: 'Глава 59', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '59' }),
            '59C/toc.yaml': toc([{ name: 'Sub', folder: '591Sub' }]),
            '59C/591Sub/index.md': md({ title: 'Sub', sectionType: 'Page', pureTitle: 'Sub', sectionIndex: '59.1' }),
        });

        reindexDirectory(dir, { sortOrder: 'none', compact: true });

        // chapC = реальная папка Chapter 59 после reindex (может быть 2C / Глава2.C / …)
        const topEntries = readEntriesFromToc(dir);
        const chapC = topEntries.find(e => {
            const c = fs.readFileSync(path.join(dir, e.folder, 'index.md'), 'utf8');
            return /pureTitle:\s*C\b/.test(c);
        });
        expect(chapC.index).toBe('2');

        // Ребёнок Chapter: читаем реальный href из его toc.yaml
        const subEntries = readEntriesFromToc(dir, path.join(chapC.folder, 'toc.yaml'));
        expect(subEntries.length).toBe(1);
        expect(subEntries[0].index).toBe('2.1');
    });
});

describe('reindex — config-driven numbering', () => {
    it('Chapter 1 внутри Section 1 остаётся "1" (sequential, не prefixed)', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'Section 1', folder: 'Sec1' }]),
            'Sec1/index.md': md({
                title: 'Раздел 1. X', sectionType: 'Section',
                pureTitle: 'X', sectionIndex: '1'
            }),
            'Sec1/toc.yaml': toc([{ name: 'Chapter 1', folder: 'Ch1' }]),
            'Sec1/Ch1/index.md': md({
                title: 'Глава 1. Y', sectionType: 'Chapter',
                pureTitle: 'Y', sectionIndex: '1'
            }),
        });
        reindexDirectory(dir, { sortOrder: 'none', compact: true });
        expect(readIndex(dir, 'Sec1/Ch1')).toBe('1');
    });

    it('Chapter counter сквозной (без Part): Sec1[Ch1,Ch2], Sec2[Ch3]', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'S1', folder: 'S1' },
                { name: 'S2', folder: 'S2' },
            ]),
            'S1/index.md': md({ title: 'S1', sectionType: 'Section', pureTitle: 'S1', sectionIndex: '1' }),
            'S1/toc.yaml': toc([{ name: 'C1', folder: 'C1' }, { name: 'C2', folder: 'C2' }]),
            'S1/C1/index.md': md({ title: 'C1', sectionType: 'Chapter', pureTitle: 'C1', sectionIndex: '1' }),
            'S1/C2/index.md': md({ title: 'C2', sectionType: 'Chapter', pureTitle: 'C2', sectionIndex: '2' }),
            'S2/index.md': md({ title: 'S2', sectionType: 'Section', pureTitle: 'S2', sectionIndex: '2' }),
            'S2/toc.yaml': toc([{ name: 'C3', folder: 'C3' }]),
            'S2/C3/index.md': md({ title: 'C3', sectionType: 'Chapter', pureTitle: 'C3', sectionIndex: '3' }),
        });
        reindexDirectory(dir, { sortOrder: 'none' });
        expect(readIndex(dir, 'S1/C1')).toBe('1');
        expect(readIndex(dir, 'S1/C2')).toBe('2');
        expect(readIndex(dir, 'S2/C3')).toBe('3');
    });

    it('Chapter counter сбрасывается на входе в следующую Part', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'P1', folder: 'P1' },
                { name: 'P2', folder: 'P2' },
            ]),
            'P1/index.md': md({ title: 'Часть 1', sectionType: 'Part', pureTitle: 'P1', sectionIndex: '1' }),
            'P1/toc.yaml': toc([{ name: 'S1', folder: 'S1' }]),
            'P1/S1/index.md': md({ title: 'S1', sectionType: 'Section', pureTitle: 'S1', sectionIndex: '1' }),
            'P1/S1/toc.yaml': toc([
                { name: 'C1', folder: 'C1' }, { name: 'C2', folder: 'C2' },
            ]),
            'P1/S1/C1/index.md': md({ title: 'C1', sectionType: 'Chapter', pureTitle: 'C1', sectionIndex: '1' }),
            'P1/S1/C2/index.md': md({ title: 'C2', sectionType: 'Chapter', pureTitle: 'C2', sectionIndex: '2' }),

            'P2/index.md': md({ title: 'Часть 2', sectionType: 'Part', pureTitle: 'P2', sectionIndex: '2' }),
            'P2/toc.yaml': toc([{ name: 'S1', folder: 'S1' }]),
            'P2/S1/index.md': md({ title: 'S1', sectionType: 'Section', pureTitle: 'S1', sectionIndex: '1' }),
            'P2/S1/toc.yaml': toc([{ name: 'C1', folder: 'C1' }]),
            'P2/S1/C1/index.md': md({ title: 'C1', sectionType: 'Chapter', pureTitle: 'C1', sectionIndex: '1' }),
        });
        reindexDirectory(dir, { sortOrder: 'none', compact: true });
        // P1: Chapters 1,2 → 1,2. P2: Chapter 1 → 1 (сброс)
        expect(readIndex(dir, 'P1/S1/C1')).toBe('1');
        expect(readIndex(dir, 'P1/S1/C2')).toBe('2');
        expect(readIndex(dir, 'P2/S1/C1')).toBe('1');
    });

    it('Page: prefix propagation при смене индекса родителя', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'C1', folder: 'C1' },
                { name: 'C2', folder: 'C2' },
            ]),
            'C1/index.md': md({ title: 'Глава 57. X', sectionType: 'Chapter', pureTitle: 'X', sectionIndex: '57' }),
            'C1/toc.yaml': toc([{ name: 'P', folder: 'P' }]),
            'C1/P/index.md': md({ title: 'Статья 57.1', sectionType: 'Page', pureTitle: 'P', sectionIndex: '57.1' }),

            'C2/index.md': md({ title: 'Глава 57. Y', sectionType: 'Chapter', pureTitle: 'Y', sectionIndex: '57' }),
            'C2/toc.yaml': toc([{ name: 'P', folder: 'P' }]),
            'C2/P/index.md': md({ title: 'Статья 57.1', sectionType: 'Page', pureTitle: 'P', sectionIndex: '57.1' }),
        });

        reindexDirectory(dir, { sortOrder: 'none' });

        const entries = readEntriesFromToc(dir);
        expect(entries[0].index).toBe('57');
        expect(entries[1].index).toBe('58');

        // C1 (57): Page остаётся 57.1
        const c1Children = readEntriesFromToc(dir, path.join(entries[0].folder, 'toc.yaml'));
        expect(c1Children[0].index).toBe('57.1');

        // C2 (58): Page → 58.1
        const c2Children = readEntriesFromToc(dir, path.join(entries[1].folder, 'toc.yaml'));
        expect(c2Children[0].index).toBe('58.1');
    });

    it('Page без префикса не трогается даже при compact', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'C', folder: 'C' }]),
            'C/index.md': md({ title: 'Глава 1. X', sectionType: 'Chapter', pureTitle: 'X', sectionIndex: '1' }),
            'C/toc.yaml': toc([{ name: 'P', folder: 'P' }]),
            'C/P/index.md': md({ title: 'Импорт КТД', sectionType: 'Page', pureTitle: 'Импорт КТД' }),
        });
        reindexDirectory(dir, { sortOrder: 'none', compact: true });
        expect(readIndex(dir, 'C/P')).toBe('');
    });

    it('Page с чужим префиксом → warning, не трогаем', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'C', folder: 'C' }]),
            'C/index.md': md({ title: 'Глава 58. X', sectionType: 'Chapter', pureTitle: 'X', sectionIndex: '58' }),
            'C/toc.yaml': toc([{ name: 'P', folder: 'P' }]),
            'C/P/index.md': md({ title: 'X', sectionType: 'Page', pureTitle: 'P', sectionIndex: '57.1' }),
        });
        const ws = reindexDirectory(dir, { sortOrder: 'none' });
        expect(ws.some((w: { type: string; }) => w.type === 'foreignPrefix')).toBe(true);
        expect(readIndex(dir, 'C/P')).toBe('57.1');
    });

    it('Page 57.1.1 внутри Page 57.1; Chapter 57→58 → 58.1.1', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'C1', folder: 'C1' },
                { name: 'C2', folder: 'C2' },
            ]),
            'C1/index.md': md({ title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'X', sectionIndex: '57' }),
            'C1/toc.yaml': toc([{ name: 'P1', folder: 'P1' }]),
            'C1/P1/index.md': md({ title: '57.1', sectionType: 'Page', pureTitle: 'P1', sectionIndex: '57.1' }),
            'C1/P1/toc.yaml': toc([{ name: 'P2', folder: 'P2' }]),
            'C1/P1/P2/index.md': md({ title: '57.1.1', sectionType: 'Page', pureTitle: 'P2', sectionIndex: '57.1.1' }),

            'C2/index.md': md({ title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'Y', sectionIndex: '57' }),
            'C2/toc.yaml': toc([{ name: 'P1', folder: 'P1' }]),
            'C2/P1/index.md': md({ title: '57.1', sectionType: 'Page', pureTitle: 'Q', sectionIndex: '57.1' }),
        });

        reindexDirectory(dir, { sortOrder: 'none' });

        const entries = readEntriesFromToc(dir);
        expect(entries[0].index).toBe('57');
        expect(entries[1].index).toBe('58');

        // C1: 57.1 и 57.1.1
        const c1Children = readEntriesFromToc(dir, path.join(entries[0].folder, 'toc.yaml'));
        expect(c1Children[0].index).toBe('57.1');
        const c1P2 = readEntriesFromToc(
            dir,
            path.join(entries[0].folder, c1Children[0].folder, 'toc.yaml'),
        );
        expect(c1P2[0].index).toBe('57.1.1');

        // C2 (58): 57.1 → 58.1
        const c2Children = readEntriesFromToc(dir, path.join(entries[1].folder, 'toc.yaml'));
        expect(c2Children[0].index).toBe('58.1');
    });

    it('md без sectionType: warning + sectionIndex не тронут, дети обработаны', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'Raw', folder: 'Raw' }]),
            'Raw/index.md': md({ title: 'Raw', sectionIndex: '5' }),
            'Raw/toc.yaml': toc([{ name: 'C', folder: 'C' }]),
            'Raw/C/index.md': md({ title: 'C', sectionType: 'Chapter', pureTitle: 'C' }),
        });

        const ws = reindexDirectory(dir, { sortOrder: 'none' });
        expect(ws.some((w: { type: string; }) => w.type === 'missingSectionType')).toBe(true);
        expect(readIndex(dir, 'Raw')).toBe('5');

        // Chapter переименован (пустой index → sequential → 1); читаем реальный folder из toc
        const rawChildren = readEntriesFromToc(dir, 'Raw/toc.yaml');
        expect(rawChildren.length).toBe(1);
        expect(rawChildren[0].index).toBe('1');
    });

    it('.diplodoc-helper.yaml override: Chapter scope=document', () => {
        const dir = makeProject({
            '.diplodoc-helper.yaml': [
                'version: 1',
                'reindex:',
                '  sectionTypes:',
                '    Chapter:',
                '      scope: document',
            ].join('\n'),
            'toc.yaml': toc([{ name: 'P1', folder: 'P1' }, { name: 'P2', folder: 'P2' }]),
            'P1/index.md': md({ title: 'Часть 1', sectionType: 'Part', pureTitle: 'P1', sectionIndex: '1' }),
            'P1/toc.yaml': toc([{ name: 'S1', folder: 'S1' }]),
            'P1/S1/index.md': md({ title: 'S1', sectionType: 'Section', pureTitle: 'S1', sectionIndex: '1' }),
            'P1/S1/toc.yaml': toc([{ name: 'C1', folder: 'C1' }]),
            'P1/S1/C1/index.md': md({ title: 'C1', sectionType: 'Chapter', pureTitle: 'C1', sectionIndex: '1' }),

            'P2/index.md': md({ title: 'Часть 2', sectionType: 'Part', pureTitle: 'P2', sectionIndex: '2' }),
            'P2/toc.yaml': toc([{ name: 'S1', folder: 'S1' }]),
            'P2/S1/index.md': md({ title: 'S1', sectionType: 'Section', pureTitle: 'S1', sectionIndex: '1' }),
            'P2/S1/toc.yaml': toc([{ name: 'C1', folder: 'C1' }]),
            'P2/S1/C1/index.md': md({ title: 'C1', sectionType: 'Chapter', pureTitle: 'C1', sectionIndex: '1' }),
        });

        reindexDirectory(dir, { sortOrder: 'none', compact: true });

        // Читаем цепочку реальных имён через вложенные toc
        const topEntries = readEntriesFromToc(dir);
        const p1 = topEntries[0];
        const p2 = topEntries[1];

        const p1Children = readEntriesFromToc(dir, path.join(p1.folder, 'toc.yaml'));
        const p1S1 = p1Children[0];
        const p1S1Children = readEntriesFromToc(
            dir, path.join(p1.folder, p1S1.folder, 'toc.yaml'),
        );
        expect(p1S1Children[0].index).toBe('1');

        const p2Children = readEntriesFromToc(dir, path.join(p2.folder, 'toc.yaml'));
        const p2S1 = p2Children[0];
        const p2S1Children = readEntriesFromToc(
            dir, path.join(p2.folder, p2S1.folder, 'toc.yaml'),
        );
        // scope=document → Chapter counter не сбрасывается на P2:
        expect(p2S1Children[0].index).toBe('2');
    });
});

describe('reindex — moveContext (shift-on-insert)', () => {
    it('Chapter 24 перенесён в начало Section 1, newIndex=24 (unchanged) → existing не тронуты', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'S1', folder: 'S1' }, { name: 'S2', folder: 'S2' }]),
            'S1/index.md': md({ title: 'S1', sectionType: 'Section', pureTitle: 'S1', sectionIndex: '1' }),
            'S1/toc.yaml': toc([
                { name: 'Ch1', folder: 'Ch1' },
                { name: 'Ch2', folder: 'Ch2' },
                { name: 'Ch3', folder: 'Ch3' },
            ]),
            'S1/Ch1/index.md': md({ title: 'Ch1', sectionType: 'Chapter', pureTitle: 'Ch1', sectionIndex: '1' }),
            'S1/Ch2/index.md': md({ title: 'Ch2', sectionType: 'Chapter', pureTitle: 'Ch2', sectionIndex: '2' }),
            'S1/Ch3/index.md': md({ title: 'Ch3', sectionType: 'Chapter', pureTitle: 'Ch3', sectionIndex: '3' }),
            'S2/index.md': md({ title: 'S2', sectionType: 'Section', pureTitle: 'S2', sectionIndex: '2' }),
            'S2/toc.yaml': toc([{ name: 'Ch24', folder: 'Ch24' }]),
            'S2/Ch24/index.md': md({ title: 'Ch24', sectionType: 'Chapter', pureTitle: 'Ch24', sectionIndex: '24' }),
        });

        // эмуляция move 24 → S1 position=start newIndex=24
        fs.renameSync(path.join(dir, 'S2', 'Ch24'), path.join(dir, 'S1', 'Ch24'));
        TocYamlEntryRemove(path.join(dir, 'S2'), 'Ch24');
        TocYamlEntryInsertAtPosition(path.join(dir, 'S1'), 'Ch24', 'Ch24', { position: 'start' });
        reindexDirectory(dir, {
            moveContext: { folderPath: path.join(dir, 'S1', 'Ch24'), typeName: 'Chapter', newIndex: '24' },
            sortOrder: 'ascending',
        });

        // Существующие не тронуты
        expect(readIndex(dir, 'S1/Ch1')).toBe('1');
        expect(readIndex(dir, 'S1/Ch2')).toBe('2');
        expect(readIndex(dir, 'S1/Ch3')).toBe('3');
        // moved = 24
        expect(readIndex(dir, 'S1/Ch24')).toBe('24');
        // sortTocItems — no-op для Chapter; порядок в toc = [Ch24, Ch1, Ch2, Ch3]
        const entries = readEntriesFromToc(dir, 'S1/toc.yaml');
        expect(entries.map(e => e.index)).toEqual(['24', '1', '2', '3']);
    });

    it('Chapter 24 → Section 1, newIndex=1 → existing сдвигаются на +1', () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'S1', folder: 'S1' }, { name: 'S2', folder: 'S2' }]),
            'S1/index.md': md({ title: 'S1', sectionType: 'Section', pureTitle: 'S1', sectionIndex: '1' }),
            'S1/toc.yaml': toc([
                { name: 'Ch1', folder: 'Ch1' },
                { name: 'Ch2', folder: 'Ch2' },
                { name: 'Ch3', folder: 'Ch3' },
            ]),
            'S1/Ch1/index.md': md({ title: 'Ch1', sectionType: 'Chapter', pureTitle: 'Ch1', sectionIndex: '1' }),
            'S1/Ch2/index.md': md({ title: 'Ch2', sectionType: 'Chapter', pureTitle: 'Ch2', sectionIndex: '2' }),
            'S1/Ch3/index.md': md({ title: 'Ch3', sectionType: 'Chapter', pureTitle: 'Ch3', sectionIndex: '3' }),
            'S2/index.md': md({ title: 'S2', sectionType: 'Section', pureTitle: 'S2', sectionIndex: '2' }),
            'S2/toc.yaml': toc([{ name: 'Ch24', folder: 'Ch24' }]),
            'S2/Ch24/index.md': md({ title: 'Ch24', sectionType: 'Chapter', pureTitle: 'Ch24', sectionIndex: '24' }),
        });

        fs.renameSync(path.join(dir, 'S2', 'Ch24'), path.join(dir, 'S1', 'Ch24'));
        TocYamlEntryRemove(path.join(dir, 'S2'), 'Ch24');
        TocYamlEntryInsertAtPosition(path.join(dir, 'S1'), 'Ch24', 'Ch24', { position: 'start' });
        reindexDirectory(dir, {
            moveContext: { folderPath: path.join(dir, 'S1', 'Ch24'), typeName: 'Chapter', newIndex: '1' },
            sortOrder: 'ascending',
        });

        // папки переименованы — читаем по pureTitle через реальные href из toc
        const entries = readEntriesFromToc(dir, 'S1/toc.yaml');
        const byPureTitle: Record<string, string> = {};
        for (const e of entries) {
            const c = fs.readFileSync(path.join(dir, 'S1', e.folder, 'index.md'), 'utf8');
            const pt = c.match(/^pureTitle:\s*(.+)$/m)?.[1].trim() ?? '';
            byPureTitle[pt] = e.index;
        }
        expect(byPureTitle['Ch24']).toBe('1');
        expect(byPureTitle['Ch1']).toBe('2');
        expect(byPureTitle['Ch2']).toBe('3');
        expect(byPureTitle['Ch3']).toBe('4');
    });
});