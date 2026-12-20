import { describe, expect, it, beforeEach, afterEach } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { sectionConvertToSectionModule } from './section.convert.toSection.module.ts';
// @ts-ignore — CJS
import { sanitizeFolderName } from './section.convert.toSection.js';

describe('section.convert.toSection (functional)', () => {
    let tmpDir: string;

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tosection-'));
    });

    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('converts md file to section folder and updates parent toc.yaml', async () => {
        // Arrange
        fs.writeFileSync(
            path.join(tmpDir, 'toc.yaml'),
            'title: Root\nhref: index.yaml\nitems:\n  - name: Foo\n    href: foo.md\n',
            'utf8',
        );
        fs.writeFileSync(
            path.join(tmpDir, 'foo.md'),
            '---\ntitle: Foo\n---\n\n# Hello\n',
            'utf8',
        );

        // Act
        const impl = await sectionConvertToSectionModule.load();
        await impl.run({ fsPath: tmpDir, uiMode: 'console' });

        // Section создан
        const sectionDir = path.join(tmpDir, 'foo');
        expect(fs.existsSync(sectionDir)).toBe(true);
        expect(fs.existsSync(path.join(sectionDir, 'index.md'))).toBe(true);
        expect(fs.existsSync(path.join(sectionDir, 'index.yaml'))).toBe(true);
        expect(fs.existsSync(path.join(sectionDir, 'toc.yaml'))).toBe(true);

        // Оригинал удалён
        expect(fs.existsSync(path.join(tmpDir, 'foo.md'))).toBe(false);

        // index.md frontmatter
        const indexMd = fs.readFileSync(path.join(sectionDir, 'index.md'), 'utf8');
        expect(indexMd).toContain('title: foo.md');
        expect(indexMd).toContain('pureTitle: foo.md');
        expect(indexMd).toContain('sectionType: Page');
        expect(indexMd).toContain('# Hello');

        // index.yaml
        const indexYaml = fs.readFileSync(
            path.join(sectionDir, 'index.yaml'),
            'utf8',
        );
        expect(indexYaml).toContain('title: foo.md');
        expect(indexYaml).toContain('href: index.html');

        // toc.yaml раздела
        const sectionToc = fs.readFileSync(
            path.join(sectionDir, 'toc.yaml'),
            'utf8',
        );
        expect(sectionToc).toContain('title: foo.md');
        expect(sectionToc).toContain('href: index.yaml');

        // Родительский toc.yaml обновлён
        const parentToc = fs.readFileSync(path.join(tmpDir, 'toc.yaml'), 'utf8');
        expect(parentToc).toContain('href: foo/index.md');
        expect(parentToc).toContain('path: foo/toc.yaml');
        expect(parentToc).toContain('mode: link');
    });

    it('sanitizes folder name from filename', () => {
        expect(
            sanitizeFolderName(
                'deepseek.integration-exchange-architecture report.md',
            ),
        ).toBe('deepseekintegrationexchangearchitecturereport');
        expect(sanitizeFolderName('---.md')).toBe('section');
    });

    it('should not throw when path is missing', async () => {
        const impl = await sectionConvertToSectionModule.load();
        await expect(
            impl.run({ uiMode: 'console' }),
        ).resolves.toBeUndefined();
    });
});