// @ts-nocheck
import { afterEach, describe, expect, it } from '@jest/globals';
import * as yaml from 'js-yaml';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  findItemIndexByHref,
  hrefFromToc,
  normalizeHref,
  parseFrontmatter,
  resolveEntryName,
  writeToc,
} from './mdcopier.toc.js';

const tmp: string[] = [];
function tmpDir(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcopier-toc-'));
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

describe('parseFrontmatter / resolveEntryName', () => {
  it('reads pureTitle over title', () => {
    const md = `---\ntitle: T\npureTitle: Pure\n---\n\nbody\n`;
    expect(parseFrontmatter(md).pureTitle).toBe('Pure');
    expect(
      resolveEntryName({ mdText: md, sourceAbs: '/x/README.md' }),
    ).toBe('Pure');
  });

  it('falls back to sanitized basename', () => {
    expect(
      resolveEntryName({
        mdText: 'no fm',
        sourceAbs: '/a/emit-feature-map.md',
      }),
    ).toMatch(/emitfeaturemap/i);
  });

  it('prefers explicit itemTitle', () => {
    expect(
      resolveEntryName({
        itemTitle: 'From Config',
        mdText: '---\ntitle: FM\n---\n',
        sourceAbs: '/a.md',
      }),
    ).toBe('From Config');
  });
});

describe('href helpers', () => {
  it('normalizeHref is case-insensitive', () => {
    expect(normalizeHref('Module17/Index.md')).toBe('module17/index.md');
  });

  it('hrefFromToc is relative to toc dir', () => {
    const toc = path.join('/docs/ru/Модули/Registry', 'toc.yaml');
    const dest = path.join('/docs/ru/Модули/Registry', 'Module17', 'index.md');
    expect(hrefFromToc(toc, dest).replace(/\\/g, '/')).toBe('Module17/index.md');
  });
});

describe('writeToc merge', () => {
  it('creates toc and module toc, appends entry', () => {
    const root = tmpDir();
    const registry = path.join(root, 'docs', 'ru', 'Registry');
    const modDir = path.join(registry, 'Module17');
    fs.mkdirSync(modDir, { recursive: true });
    const dest = path.join(modDir, 'index.md');
    const src = path.join(root, 'src.md');
    fs.writeFileSync(
      src,
      '---\npureTitle: Feature Map (Карта модулей)\n---\n\n# hi\n',
      'utf8',
    );
    fs.writeFileSync(dest, fs.readFileSync(src, 'utf8'), 'utf8');

    const tocRel = 'docs/ru/Registry/toc.yaml';
    const r = writeToc({
      tocPathRel: tocRel,
      tocTitle: 'Registry',
      resolved: [
        {
          groupTitle: 'G',
          sourceAbs: src,
          destinationAbs: dest,
          destinationRel: 'docs/ru/Registry/Module17/index.md',
        },
      ],
      baseDir: root,
      ui: { warn: () => { }, info: () => { } },
    });

    expect(r.added).toBe(1);
    const tocAbs = path.join(root, tocRel);
    expect(fs.existsSync(tocAbs)).toBe(true);
    expect(fs.existsSync(path.join(modDir, 'toc.yaml'))).toBe(true);

    const data = yaml.load(fs.readFileSync(tocAbs, 'utf8')) as any;
    expect(data.title).toBe('Registry');
    expect(data.items).toHaveLength(1);
    expect(data.items[0].name).toBe('Feature Map (Карта модулей)');
    expect(data.items[0].href.replace(/\\/g, '/')).toBe('Module17/index.md');
    expect(data.items[0].include).toEqual({
      path: 'Module17/toc.yaml',
      mode: 'link',
    });
  });

  it('does not duplicate on second run', () => {
    const root = tmpDir();
    const registry = path.join(root, 'Registry');
    const modDir = path.join(registry, 'm1');
    fs.mkdirSync(modDir, { recursive: true });
    const dest = path.join(modDir, 'index.md');
    const src = path.join(root, 'a.md');
    fs.writeFileSync(src, '---\ntitle: A\n---\n', 'utf8');
    fs.writeFileSync(dest, 'x', 'utf8');

    const item = {
      groupTitle: 'G',
      sourceAbs: src,
      destinationAbs: dest,
      destinationRel: 'Registry/m1/index.md',
    };
    const opts = {
      tocPathRel: 'Registry/toc.yaml',
      tocTitle: 'R',
      resolved: [item],
      baseDir: root,
      ui: { warn: () => { }, info: () => { } },
    };
    expect(writeToc(opts).added).toBe(1);
    const second = writeToc(opts);
    expect(second.added).toBe(0);
    const data = yaml.load(
      fs.readFileSync(path.join(root, 'Registry/toc.yaml'), 'utf8'),
    ) as any;
    expect(data.items).toHaveLength(1);
  });

  it('findItemIndexByHref matches case-insensitively', () => {
    const items = [{ name: 'X', href: 'Module17/index.md' }];
    expect(findItemIndexByHref(items, 'module17/INDEX.md')).toBe(0);
  });
});
