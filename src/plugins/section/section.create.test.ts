// @ts-nocheck
import { describe, expect, it, afterEach } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
const { TocYamlEntryInsertByIndex, TocYamlEntryMoveByIndex } = require('../utils/yaml.toc.entry');
const { reindexDirectory } = require('../reindexer/reindexer.directories.js');

const tmpDirs: string[] = [];
function makeProject(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reindex-'));
    tmpDirs.push(dir);
    for (const [rel, c] of Object.entries(files)) {
        const p = path.join(dir, rel);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, c, 'utf8');
    }
    return dir;
}
function md(fm) {
    return `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n`;
}
function toc(items) {
    return 'items:\n' + items.map(i =>
        `  - name: ${i.name}\n    href: ${i.folder}/index.md\n    include:\n      path: ${i.folder}/toc.yaml\n      mode: link`
    ).join('\n') + '\n';
}
function readIdx(dir: string, folder: string): string {
    const content = fs.readFileSync(path.join(dir, folder, 'index.md'), 'utf8');
    const m = content.match(/^sectionIndex:\s*(.+)$/m);
    if (!m) return '';
    return m[1].trim().replace(/^['"]|['"]$/g, '');
}
afterEach(() => { while (tmpDirs.length) fs.rmSync(tmpDirs.pop(), { recursive: true, force: true }); });

describe('insert + reindex — базовый сценарий техписа', () => {
    it('вставка 58 между 57 и 58old → 58old→59, 59old→60', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'Глава 57', folder: '57A' },
                { name: 'Глава 58', folder: '58B' },
                { name: 'Глава 59', folder: '59C' },
            ]),
            '57A/index.md': md({ title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '57' }),
            '58B/index.md': md({ title: 'Глава 58', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '58' }),
            '59C/index.md': md({ title: 'Глава 59', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '59' }),
        });

        // имитируем create: папка создана, index.md есть, toc ещё нет
        fs.mkdirSync(path.join(dir, '58new'));
        fs.writeFileSync(path.join(dir, '58new', 'index.md'),
            md({ title: 'Глава 58 New', sectionType: 'Chapter', pureTitle: 'New', sectionIndex: '58' }));

        TocYamlEntryInsertByIndex(dir, 'Глава 58 New', '58new', '58');
        reindexDirectory(dir, { sortOrder: 'ascending', sortKind: 'nonIndexedBottom', pageCascade: 'own', fixBrokenIndices: false });

        // новые/старые разъехались, все индексы уникальны
        const tocContent = fs.readFileSync(path.join(dir, 'toc.yaml'), 'utf8');
        const matches = [...tocContent.matchAll(/href:\s*([^/]+)\/index\.md/g)].map(m => m[1]);
        expect(matches.length).toBe(4);
        const idxByFolder = Object.fromEntries(matches.map(f => [f, readIdx(dir, f)]));
        const sorted = Object.values(idxByFolder).sort((a, b) => parseFloat(a) - parseFloat(b));
        expect(sorted).toEqual(['57', '58', '59', '60']);
    });
});

describe('insert + reindex — двойной create без промежуточного reindex', () => {
    it('create 58 и 62 (каждый с reindex) → 57,58N,59,60,61,62N,63', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: '57', folder: '57A' },
                { name: '58', folder: '58B' },
                { name: '59', folder: '59C' },
                { name: '60', folder: '60D' },
                { name: '61', folder: '61E' },
                { name: '62', folder: '62F' },
                { name: '63', folder: '63G' },
            ]),
            '57A/index.md': md({ title: '57', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '57' }),
            '58B/index.md': md({ title: '58', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '58' }),
            '59C/index.md': md({ title: '59', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '59' }),
            '60D/index.md': md({ title: '60', sectionType: 'Chapter', pureTitle: 'D', sectionIndex: '60' }),
            '61E/index.md': md({ title: '61', sectionType: 'Chapter', pureTitle: 'E', sectionIndex: '61' }),
            '62F/index.md': md({ title: '62', sectionType: 'Chapter', pureTitle: 'F', sectionIndex: '62' }),
            '63G/index.md': md({ title: '63', sectionType: 'Chapter', pureTitle: 'G', sectionIndex: '63' }),
        });

        // create 58N
        fs.mkdirSync(path.join(dir, '58new1'));
        fs.writeFileSync(path.join(dir, '58new1', 'index.md'),
            md({ title: '58N', sectionType: 'Chapter', pureTitle: 'new1', sectionIndex: '58' }));
        TocYamlEntryInsertByIndex(dir, '58N', '58new1', '58');
        reindexDirectory(dir, { sortOrder: 'ascending', sortKind: 'nonIndexedBottom', pageCascade: 'own', fixBrokenIndices: false });

        // create 62N
        fs.mkdirSync(path.join(dir, '62new'));
        fs.writeFileSync(path.join(dir, '62new', 'index.md'),
            md({ title: '62N', sectionType: 'Chapter', pureTitle: 'new2', sectionIndex: '62' }));
        TocYamlEntryInsertByIndex(dir, '62N', '62new', '62');
        reindexDirectory(dir, { sortOrder: 'ascending', sortKind: 'nonIndexedBottom', pageCascade: 'own', fixBrokenIndices: false });

        // собираем все индексы
        const tocContent = fs.readFileSync(path.join(dir, 'toc.yaml'), 'utf8');
        const folders = [...tocContent.matchAll(/href:\s*([^/]+)\/index\.md/g)].map(m => m[1]);
        const indices = folders.map(f => readIdx(dir, f)).sort((a, b) => parseFloat(a) - parseFloat(b));
        expect(indices).toEqual(['57', '58', '59', '60', '61', '62', '63', '64', '65']);
    });
});

describe('rename + reindex', () => {
    it('переименовать 62 → 58 (MoveByIndex) → 62old→59, 59old→60 …', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: '57', folder: '57A' },
                { name: '58', folder: '58B' },
                { name: '59', folder: '59C' },
                { name: '60', folder: '60D' },
                { name: '61', folder: '61E' },
                { name: '62', folder: '62F' },
                { name: '63', folder: '63G' },
            ]),
            '57A/index.md': md({ title: '57', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '57' }),
            '58B/index.md': md({ title: '58', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '58' }),
            '59C/index.md': md({ title: '59', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '59' }),
            '60D/index.md': md({ title: '60', sectionType: 'Chapter', pureTitle: 'D', sectionIndex: '60' }),
            '61E/index.md': md({ title: '61', sectionType: 'Chapter', pureTitle: 'E', sectionIndex: '61' }),
            '62F/index.md': md({ title: '62', sectionType: 'Chapter', pureTitle: 'F', sectionIndex: '62' }),
            '63G/index.md': md({ title: '63', sectionType: 'Chapter', pureTitle: 'G', sectionIndex: '63' }),
        });

        // эмулируем rename: сначала folder rename (упрощённо — создаём новую),
        // потом toc move, потом reindex
        fs.renameSync(path.join(dir, '62F'), path.join(dir, '58F2'));
        fs.writeFileSync(path.join(dir, '58F2', 'index.md'),
            md({ title: '58 F2', sectionType: 'Chapter', pureTitle: 'F', sectionIndex: '58' }));

        TocYamlEntryMoveByIndex(dir, '62F', '58 F2', '58F2', '58');
        reindexDirectory(dir, { sortOrder: 'ascending', sortKind: 'nonIndexedBottom', pageCascade: 'own', fixBrokenIndices: false });

        const tocContent = fs.readFileSync(path.join(dir, 'toc.yaml'), 'utf8');
        const folders = [...tocContent.matchAll(/href:\s*([^/]+)\/index\.md/g)].map(m => m[1]);
        const indices = folders.map(f => readIdx(dir, f)).sort((a, b) => parseFloat(a) - parseFloat(b));
        expect(indices).toEqual(['57', '58', '59', '60', '61', '62', '63']);
    });
});