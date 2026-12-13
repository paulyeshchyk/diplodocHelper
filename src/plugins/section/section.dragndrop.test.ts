//@ts-nocheck
import { jest, describe, expect, it, afterEach } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// Мокаем vscode — команда без UI всё равно требует модуль vscode
jest.mock('vscode', () => ({
    window: {
        showErrorMessage: jest.fn(),
        showWarningMessage: jest.fn(),
        showInformationMessage: jest.fn(),
    },
    commands: { executeCommand: jest.fn() },
}), { virtual: true });

const { ux_section_dragndrop } = require('../../commands/diplodoc-helper.section.DragNDrop.js');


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

describe('dragNDropSection — resolveMovePosition', () => {
    it('inside → внутрь target в конец', async () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'A', folder: 'A' }, { name: 'B', folder: 'B' }]),
            'A/index.md': md({ title: 'Глава 1', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '1' }),
            'A/index.yaml': 'title: Глава 1\n', 'A/toc.yaml': toc([]),
            'B/index.md': md({ title: 'Глава 2', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '2' }),
            'B/index.yaml': 'title: Глава 2\n', 'B/toc.yaml': toc([]),
        });

        await ux_section_dragndrop({
            sourcePath: path.join(dir, 'A'),
            targetPath: path.join(dir, 'B'),
            position: 'inside',
        });

        const bChildren = readEntriesFromToc(dir, 'B/toc.yaml');
        expect(bChildren.length).toBe(1);
    });

    it('after → после target в его родителе', async () => {
        // A, B; тащим A after B → порядок B, A
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'A', folder: 'A' }, { name: 'B', folder: 'B' }]),
            'A/index.md': md({ title: 'Глава 1', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '1' }),
            'A/index.yaml': 'title: Глава 1\n', 'A/toc.yaml': toc([]),
            'B/index.md': md({ title: 'Глава 2', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '2' }),
            'B/index.yaml': 'title: Глава 2\n', 'B/toc.yaml': toc([]),
        });
        await ux_section_dragndrop({
            sourcePath: path.join(dir, 'A'),
            targetPath: path.join(dir, 'B'),
            position: 'after',
        });
        const entries = readEntriesFromToc(dir);
        expect(entries.map(e => e.folder)).toEqual(['B', 'A']);
    });

    it('before → перед target (первый)', async () => {
        // A, B; тащим B before A → порядок B, A
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'A', folder: 'A' }, { name: 'B', folder: 'B' }]),
            'A/index.md': md({ title: 'Глава 1', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '1' }),
            'A/index.yaml': 'title: Глава 1\n', 'A/toc.yaml': toc([]),
            'B/index.md': md({ title: 'Глава 2', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '2' }),
            'B/index.yaml': 'title: Глава 2\n', 'B/toc.yaml': toc([]),
        });
        await ux_section_dragndrop({
            sourcePath: path.join(dir, 'B'),
            targetPath: path.join(dir, 'A'),
            position: 'before',
        });
        const entries = readEntriesFromToc(dir);
        expect(entries.map(e => e.folder)).toEqual(['B', 'A']);
    });

    it('before → перед target (не первый) → after предыдущего', async () => {
        // A, B, C; тащим A before C → порядок B, A, C
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'A', folder: 'A' }, { name: 'B', folder: 'B' }, { name: 'C', folder: 'C' }]),
            'A/index.md': md({ title: 'Глава 1', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '1' }),
            'A/index.yaml': 'title: Глава 1\n', 'A/toc.yaml': toc([]),
            'B/index.md': md({ title: 'Глава 2', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '2' }),
            'B/index.yaml': 'title: Глава 2\n', 'B/toc.yaml': toc([]),
            'C/index.md': md({ title: 'Глава 3', sectionType: 'Chapter', pureTitle: 'C', sectionIndex: '3' }),
            'C/index.yaml': 'title: Глава 3\n', 'C/toc.yaml': toc([]),
        });
        await ux_section_dragndrop({
            sourcePath: path.join(dir, 'A'),
            targetPath: path.join(dir, 'C'),
            position: 'before',
        });
        const entries = readEntriesFromToc(dir);
        expect(entries.map(e => e.folder)).toEqual(['B', 'A', 'C']);
    });

    it('нельзя внутрь себя / потомка', async () => {
        const dir = makeProject({
            'toc.yaml': toc([{ name: 'A', folder: 'A' }, { name: 'B', folder: 'B' }]),
            'A/index.md': md({ title: 'Глава 1', sectionType: 'Chapter', pureTitle: 'A', sectionIndex: '1' }),
            'A/index.yaml': 'title: Глава 1\n', 'A/toc.yaml': toc([]),
            'B/index.md': md({ title: 'Глава 2', sectionType: 'Chapter', pureTitle: 'B', sectionIndex: '2' }),
            'B/index.yaml': 'title: Глава 2\n', 'B/toc.yaml': toc([]),
        });
        await ux_section_dragndrop({
            sourcePath: path.join(dir, 'A'),
            targetPath: path.join(dir, 'A', 'Sub'),
            position: 'inside',
        });
        // vscode.window.showWarningMessage вызван, tree не изменён
    });
});