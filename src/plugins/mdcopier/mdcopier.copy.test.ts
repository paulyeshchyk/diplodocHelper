// @ts-nocheck
import { afterEach, describe, expect, it } from '@jest/globals';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  copyItems,
  copyMarkdownWithIncludes,
  extractYfmIncludePaths,
} from './mdcopier.copy.js';

const tmp: string[] = [];
function tmpDir(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcopier-'));
  tmp.push(d);
  return d;
}
afterEach(() => {
  while (tmp.length) {
    try {
      fs.rmSync(tmp.pop()!, { recursive: true, force: true });
    } catch {
      /* noop */
    }
  }
});

describe('extractYfmIncludePaths', () => {
  it('parses [label](path) form', () => {
    const t = 'before {% include [Title](./parts/a.md) %} after';
    expect(extractYfmIncludePaths(t)).toEqual(['./parts/a.md']);
  });

  it('parses quoted form', () => {
    expect(extractYfmIncludePaths(`{% include "./b.md" %}`)).toEqual(['./b.md']);
    expect(extractYfmIncludePaths(`{% include './c.md' %}`)).toEqual(['./c.md']);
  });

  it('parses bare path', () => {
    expect(extractYfmIncludePaths(`{% include ../shared/x.md %}`)).toEqual([
      '../shared/x.md',
    ]);
  });

  it('dedupes', () => {
    const t = '{% include [A](./a.md) %} {% include "./a.md" %}';
    expect(extractYfmIncludePaths(t)).toEqual(['./a.md']);
  });
});

describe('copyMarkdownWithIncludes', () => {
  it('copies md and nested include with same relative layout', () => {
    const root = tmpDir();
    const srcDir = path.join(root, 'src', 'mod');
    const destDir = path.join(root, 'docs', 'ru', 'Registry', 'mod');
    fs.mkdirSync(path.join(srcDir, 'parts'), { recursive: true });
    fs.writeFileSync(
      path.join(srcDir, 'readme.md'),
      '# R\n\n{% include [p](./parts/note.md) %}\n',
      'utf8',
    );
    fs.writeFileSync(path.join(srcDir, 'parts', 'note.md'), 'note body\n', 'utf8');

    const r = copyMarkdownWithIncludes({
      sourceAbs: path.join(srcDir, 'readme.md'),
      destinationAbs: path.join(destDir, 'readme.md'),
      dryRun: false,
      ui: { warn: () => { }, info: () => { } },
    });

    expect(fs.existsSync(path.join(destDir, 'readme.md'))).toBe(true);
    expect(fs.existsSync(path.join(destDir, 'parts', 'note.md'))).toBe(true);
    expect(fs.readFileSync(path.join(destDir, 'parts', 'note.md'), 'utf8')).toBe(
      'note body\n',
    );
    // текст include не переписывается
    expect(fs.readFileSync(path.join(destDir, 'readme.md'), 'utf8')).toContain(
      '{% include [p](./parts/note.md) %}',
    );
    expect(r.missing).toEqual([]);
    expect(r.includesCopied.length).toBe(1);
  });

  it('warns on missing include', () => {
    const root = tmpDir();
    const src = path.join(root, 'a.md');
    const dest = path.join(root, 'out', 'a.md');
    fs.writeFileSync(src, '{% include ./nope.md %}\n', 'utf8');
    const warns: string[] = [];
    const r = copyMarkdownWithIncludes({
      sourceAbs: src,
      destinationAbs: dest,
      ui: { warn: (m: string) => warns.push(m), info: () => { } },
    });
    expect(r.missing.length).toBe(1);
    expect(warns.some(w => /include не найден/.test(w))).toBe(true);
  });
});

describe('copyItems', () => {
  it('copies resolved list', () => {
    const root = tmpDir();
    const src = path.join(root, 'src.md');
    const dest = path.join(root, 'docs', 'x.md');
    fs.writeFileSync(src, 'hello\n', 'utf8');
    const r = copyItems({
      resolved: [
        {
          groupTitle: 'G',
          sourceAbs: src,
          destinationAbs: dest,
          destinationRel: 'docs/x.md',
        },
      ],
      ui: { warn: () => { }, info: () => { } },
    });
    expect(fs.readFileSync(dest, 'utf8')).toBe('hello\n');
    expect(r.copied).toContain(dest);
  });
});
