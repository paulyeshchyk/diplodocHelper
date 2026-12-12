//@ts-nocheck
import { jest, describe, expect, it, afterEach } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
const { run: moveRun } = require('./section.move.js');

const { reindexDirectory } = require('../reindexer/reindexer.directories.js');
const {
    TocYamlEntryRemove,
    TocYamlEntryInsertAtPosition,
} = require('../utils/yaml.toc.entry');


jest.mock('vscode', () => ({
    window: {
        showQuickPick: jest.fn(),
        showInputBox: jest.fn(),
        showErrorMessage: jest.fn(),
        showWarningMessage: jest.fn(),
    },
    QuickPickItemKind: { Separator: -1, Default: 0 },
}), { virtual: true });

jest.mock('./section.move.module.ts', () => ({
    sectionMoveModule: { load: jest.fn(async () => ({ run: jest.fn() })) },
}));

describe('ux_section_move', () => {
    it('при Esc на promptNewIndex — run не вызывается', async () => {
        // ...
    });
});

// ---------------------------------------------------------------------------
// fixtures
// ---------------------------------------------------------------------------

const tmpDirs: string[] = [];

function makeProject(files: Record<string, string>): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'move-'));
    tmpDirs.push(dir);
    for (const [rel, content] of Object.entries(files)) {
        const p = path.join(dir, rel);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, content, 'utf8');
    }
    return dir;
}

function md(fm: Record<string, string>, body = '# body\n'): string {
    const lines = Object.entries(fm).map(([k, v]) => `${k}: ${v}`);
    return `---\n${lines.join('\n')}\n---\n${body}`;
}

function toc(items: Array<{ name: string; folder: string }>): string {
    return 'items:\n' + items.map(i =>
        `  - name: ${i.name}\n` +
        `    href: ${i.folder}/index.md\n` +
        `    include:\n` +
        `      path: ${i.folder}/toc.yaml\n` +
        `      mode: link`,
    ).join('\n') + '\n';
}

function readIndex(dir: string, folder: string): string {
    const content = fs.readFileSync(path.join(dir, folder, 'index.md'), 'utf8');
    const m = content.match(/^sectionIndex:\s*(.+)$/m);
    if (!m) return '';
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

afterEach(() => {
    while (tmpDirs.length) {
        const d = tmpDirs.pop();
        try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* noop */ }
    }
});

// ---------------------------------------------------------------------------
// tests
// ---------------------------------------------------------------------------

describe('move: cross-parent + reindex', () => {
    it('Page 57.1 из Chapter 57 в Chapter 58 → 58.1', async () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'C57', folder: '57X' },
                { name: 'C58', folder: '58Y' },
            ]),
            '57X/index.md': md({
                title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'X', sectionIndex: '57',
            }),
            '57X/index.yaml': 'title: Глава 57\n',
            '57X/toc.yaml': toc([{ name: 'P', folder: 'P' }]),

            '57X/P/index.md': md({
                title: '57.1', sectionType: 'Page', pureTitle: 'P', sectionIndex: '57.1',
            }),
            '57X/P/index.yaml': 'title: 57.1\n',
            '57X/P/toc.yaml': toc([]),                 // ← обязательно

            '58Y/index.md': md({
                title: 'Глава 58', sectionType: 'Chapter', pureTitle: 'Y', sectionIndex: '58',
            }),
            '58Y/index.yaml': 'title: Глава 58\n',
            '58Y/toc.yaml': toc([]),
        });

        const { run: moveRun } = require('./section.move.js');

        await moveRun({
            uri: { fsPath: path.join(dir, '57X', 'P') },
            targetDir: path.join(dir, '58Y'),
            position: { position: 'end' },
            newIndex: '58.1',
            uiMode: 'console',
        });

        const c58Children = readEntriesFromToc(dir, '58Y/toc.yaml');
        expect(c58Children.length).toBe(1);
        expect(c58Children[0].index).toBe('58.1');
    });

    it('Page 57.1 в Chapter 58 без fixBrokenIndices → warning + сохраняется 57.1', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'C57', folder: '57X' },
                { name: 'C58', folder: '58Y' },
            ]),
            '57X/index.md': md({
                title: 'Глава 57', sectionType: 'Chapter', pureTitle: 'X', sectionIndex: '57',
            }),
            '57X/toc.yaml': toc([]),
            '58Y/index.md': md({
                title: 'Глава 58', sectionType: 'Chapter', pureTitle: 'Y', sectionIndex: '58',
            }),
            '58Y/toc.yaml': toc([{ name: 'P', folder: 'P' }]),
            '58Y/P/index.md': md({
                title: '57.1', sectionType: 'Page', pureTitle: 'P', sectionIndex: '57.1',
            }),
        });

        const ws = reindexDirectory(dir, {
            sortOrder: 'none',
            compact: false,
            fixBrokenIndices: false,  // ← move «не уверен, что это баг»
        });

        expect(ws.some((w: { type: string; }) => w.type === 'foreignPrefix')).toBe(true);
        const c58Children = readEntriesFromToc(dir, '58Y/toc.yaml');
        expect(c58Children[0].index).toBe('57.1');
    });

    it('Chapter 5 из Part 1 в Part 2 (где уже есть Chapter 5) → 6', () => {
        const dir = makeProject({
            'toc.yaml': toc([
                { name: 'P1', folder: 'P1' },
                { name: 'P2', folder: 'P2' },
            ]),
            'P1/index.md': md({
                title: 'Часть 1', sectionType: 'Part', pureTitle: 'P1', sectionIndex: '1',
            }),
            'P1/toc.yaml': toc([{ name: 'C5', folder: 'C5' }]),
            'P1/C5/index.md': md({
                title: 'C5', sectionType: 'Chapter', pureTitle: 'C5', sectionIndex: '5',
            }),
            'P2/index.md': md({
                title: 'Часть 2', sectionType: 'Part', pureTitle: 'P2', sectionIndex: '2',
            }),
            'P2/toc.yaml': toc([{ name: 'C5', folder: 'C5' }]),
            'P2/C5/index.md': md({
                title: 'C5', sectionType: 'Chapter', pureTitle: 'C5', sectionIndex: '5',
            }),
        });

        fs.renameSync(path.join(dir, 'P1', 'C5'), path.join(dir, 'P2', 'C5moved'));
        TocYamlEntryRemove(path.join(dir, 'P1'), 'C5');
        TocYamlEntryInsertAtPosition(
            path.join(dir, 'P2'), 'C5', 'C5moved', { position: 'end' },
        );
        reindexDirectory(dir, { sortOrder: 'none', compact: false, fixBrokenIndices: true });

        const p2Children = readEntriesFromToc(dir, 'P2/toc.yaml');
        const idxs = p2Children.map(c => c.index).sort();
        expect(idxs).toEqual(['5', '6']);
    });
});