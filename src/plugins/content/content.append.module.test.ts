import { describe, expect, it, beforeEach, afterEach } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { contentAppendModule } from './content.append.module.ts';

describe('content-append (functional)', () => {
    let tmpDir: string;

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'content-append-'));
    });

    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('adds folder to parent toc.yaml and creates nested trio + items', async () => {
        const folderPath = path.join(tmpDir, 'adr');
        fs.mkdirSync(folderPath);
        fs.writeFileSync(
            path.join(folderPath, 'ADR-001-canonical-model.md'),
            '# 1',
            'utf8',
        );
        fs.writeFileSync(
            path.join(folderPath, 'ADR-002-contract-schema.md'),
            '# 2',
            'utf8',
        );

        const impl = await contentAppendModule.load();
        await impl.run({ fsPath: folderPath, uiMode: 'console' });

        // Parent trio создан
        expect(fs.existsSync(path.join(tmpDir, 'toc.yaml'))).toBe(true);
        expect(fs.existsSync(path.join(tmpDir, 'index.yaml'))).toBe(true);
        expect(fs.existsSync(path.join(tmpDir, 'index.md'))).toBe(true);

        // Parent toc.yaml содержит entry для папки
        const parentToc = fs.readFileSync(path.join(tmpDir, 'toc.yaml'), 'utf8');
        expect(parentToc).toContain('name: Adr');
        expect(parentToc).toContain('href: adr/index.md');
        expect(parentToc).toContain('path: adr/toc.yaml');
        expect(parentToc).toContain('mode: link');

        // В папке — trio
        expect(fs.existsSync(path.join(folderPath, 'toc.yaml'))).toBe(true);
        expect(fs.existsSync(path.join(folderPath, 'index.yaml'))).toBe(true);
        expect(fs.existsSync(path.join(folderPath, 'index.md'))).toBe(true);

        // Папочный toc.yaml содержит md-файлы
        const adrToc = fs.readFileSync(path.join(folderPath, 'toc.yaml'), 'utf8');
        expect(adrToc).toContain('name: ADR 001 canonical model');
        expect(adrToc).toContain('href: ADR-001-canonical-model.md');
        expect(adrToc).toContain('name: ADR 002 contract schema');
    });

    it('adds md file to parent toc.yaml', async () => {
        fs.writeFileSync(
            path.join(tmpDir, 'toc.yaml'),
            'title: Root\nitems: []\n',
            'utf8',
        );
        fs.writeFileSync(path.join(tmpDir, 'intro.md'), '# intro', 'utf8');

        const impl = await contentAppendModule.load();
        await impl.run({
            fsPath: path.join(tmpDir, 'intro.md'),
            uiMode: 'console',
        });

        const toc = fs.readFileSync(path.join(tmpDir, 'toc.yaml'), 'utf8');
        expect(toc).toContain('name: Intro');
        expect(toc).toContain('href: intro.md');
    });

    it('skips non-md files', async () => {
        const tocBefore = 'title: Root\nitems: []\n';
        fs.writeFileSync(path.join(tmpDir, 'toc.yaml'), tocBefore, 'utf8');
        fs.writeFileSync(path.join(tmpDir, 'image.png'), 'binary', 'utf8');

        const impl = await contentAppendModule.load();
        await impl.run({
            fsPath: path.join(tmpDir, 'image.png'),
            uiMode: 'console',
        });

        const tocAfter = fs.readFileSync(path.join(tmpDir, 'toc.yaml'), 'utf8');
        expect(tocAfter).toBe(tocBefore);
    });
});