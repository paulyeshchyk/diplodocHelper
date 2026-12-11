// @ts-nocheck
// src/plugins/linter/linter.section-index.test.ts

import { afterEach, describe, expect, it } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { findDocsRoots } from './linter.section-index.js';
const { deriveIndexFromTitle } = require('./linter.section-index.js');

const {
  lintSectionIndex,
  extractIndexPrefix,
  parseFrontmatter,
  setSectionIndex,
} = require('./linter.section-index.js');

// ---------------------------------------------------------------------------
// fixtures
// ---------------------------------------------------------------------------

const tmpDirs: string[] = [];
function makeProject(files: Record<string, string>, opts?: { toc?: string | null }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sec-index-'));
  tmpDirs.push(dir);

  if (opts?.toc !== null) {
    const toc = opts?.toc ?? defaultToc(Object.keys(files));
    fs.writeFileSync(path.join(dir, 'toc.yaml'), toc);
  }
  for (const [rel, content] of Object.entries(files)) {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  }
  return dir;
}

function defaultToc(files: string[]): string {
  const items = files
    .map(f => `  - name: ${path.basename(f)}\n    href: ${f.replace(/\\/g, '/')}`)
    .join('\n');
  return `items:\n${items}\n`;
}

function mdFile(fm: Record<string, string>, body = 'Lorem ipsum') {
  const lines = Object.entries(fm).map(([k, v]) => `${k}: ${v}`);
  return `---\n${lines.join('\n')}\n---\n${body}\n`;
}

afterEach(() => {
  while (tmpDirs.length) {
    const d = tmpDirs.pop();
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* noop */ }
  }
});

// ---------------------------------------------------------------------------
// extractIndexPrefix
// ---------------------------------------------------------------------------

describe('extractIndexPrefix', () => {
  it('57.1.1 Импорт КТД → 57.1.1', () => {
    expect(extractIndexPrefix('57.1.1 Импорт КТД')).toBe('57.1.1');
  });

  it('12 Расцеховка → 12', () => {
    expect(extractIndexPrefix('12 Расцеховка')).toBe('12');
  });

  it('только число → совпадает', () => {
    expect(extractIndexPrefix('57.1.1')).toBe('57.1.1');
  });

  it('без префикса → null', () => {
    expect(extractIndexPrefix('Импорт КТД')).toBeNull();
  });

  it('ведущие пробелы игнорируются', () => {
    expect(extractIndexPrefix('   42 foo')).toBe('42');
  });

  it('гипохены и подчёркивания — разделители', () => {
    expect(extractIndexPrefix('57-1-1 foo')).toBe('57-1-1');
    expect(extractIndexPrefix('57_1_1 foo')).toBe('57_1_1');
  });

  it('не строка → null', () => {
    expect(extractIndexPrefix(undefined)).toBeNull();
    expect(extractIndexPrefix(42)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// parseFrontmatter
// ---------------------------------------------------------------------------

describe('parseFrontmatter', () => {
  it('валидный frontmatter', () => {
    const fm = parseFrontmatter('---\ntitle: x\n---\nbody');
    expect(fm).toEqual({ title: 'x' });
  });

  it('без frontmatter → null', () => {
    expect(parseFrontmatter('just body')).toBeNull();
  });

  it('битый YAML → null', () => {
    expect(parseFrontmatter('---\nfoo: [unclosed\n---\nbody')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// setSectionIndex
// ---------------------------------------------------------------------------

describe('setSectionIndex', () => {
  it('заменяет существующее значение', () => {
    const src = '---\ntitle: X\nsectionIndex: 5711\n---\nbody';
    const out = setSectionIndex(src, '57.1.1');
    expect(out).toContain('sectionIndex: 57.1.1');
    expect(out).not.toContain('5711');
  });

  it('вставляет после title, если поля нет', () => {
    const src = '---\ntitle: X\n---\nbody';
    const out = setSectionIndex(src, '57.1.1');
    expect(out).toContain('title: X\nsectionIndex: 57.1.1');
  });
});

// ---------------------------------------------------------------------------
// lintSectionIndex — основной сценарий
// ---------------------------------------------------------------------------

describe('lintSectionIndex — lint', () => {
  it('правильный файл → без issues', () => {
    const dir = makeProject({
      'a.md': mdFile({
        title: '57.1.1 Импорт КТД',
        sectionType: 'Page',
        sectionIndex: '57.1.1',
      }),
    });
    const r = lintSectionIndex(dir);
    expect(r.success).toBe(true);
    expect(r.totalIssues).toBe(0);
  });

  it('неправильный файл → 1 warning', () => {
    const dir = makeProject({
      'a.md': mdFile({
        title: '57.1.1 Импорт КТД',
        sectionType: 'Page',
        sectionIndex: '5711',
      }),
    });
    const r = lintSectionIndex(dir);
    expect(r.success).toBe(true);
    expect(r.totalIssues).toBe(1);
    expect(r.issues[0].severity).toBe('warning');
    expect(r.issues[0].expectedIndex).toBe('57.1.1');
    expect(r.issues[0].sectionIndex).toBe('5711');
  });

  it('title без префикса — пропускается', () => {
    const dir = makeProject({
      'a.md': mdFile({
        title: 'Импорт КТД',
        sectionType: 'Page',
        sectionIndex: '5711',
      }),
    });
    expect(lintSectionIndex(dir).totalIssues).toBe(0);
  });

  it('sectionType не Page — пропускается по умолчанию', () => {
    const dir = makeProject({
      'a.md': mdFile({
        title: '57.1.1 X',
        sectionType: 'Chapter',
        sectionIndex: 'XXX',
      }),
    });
    expect(lintSectionIndex(dir).totalIssues).toBe(0);
    // но с types: ['Chapter'] — проверяется
    expect(lintSectionIndex(dir, { types: ['Chapter'] }).totalIssues).toBe(1);
  });

  it('types фильтрует только известные значения', () => {
    const dir = makeProject({
      'a.md': mdFile({ title: '57 X', sectionType: 'Page', sectionIndex: 'X' }),
      'b.md': mdFile({ title: '12 Y', sectionType: 'Section', sectionIndex: 'Y' }),
    });
    const r = lintSectionIndex(dir, { types: ['Page', 'UnknownType'] });
    expect(r.totalIssues).toBe(1);
  });

  it('нет toc.yaml → success=false, reason=no_toc', () => {
    const dir = makeProject(
      { 'a.md': mdFile({ title: '57 X', sectionType: 'Page' }) },
      { toc: null }
    );
    const r = lintSectionIndex(dir);
    expect(r.success).toBe(false);
    expect(r.reason).toBe('no_toc');
  });

  it('title = просто число, sectionIndex = та же строка → ok', () => {
    const dir = makeProject({
      'a.md': mdFile({ title: '12', sectionType: 'Page', sectionIndex: '12' }),
    });
    expect(lintSectionIndex(dir).totalIssues).toBe(0);
  });

  it('sectionIndex как число (YAML), но с точками → сравнение строк', () => {
    const dir = makeProject({
      'a.md': mdFile({ title: '12 X', sectionType: 'Page', sectionIndex: '12' }),
    });
    // YAML: sectionIndex: 12 → число 12, String(12) === '12'
    expect(lintSectionIndex(dir).totalIssues).toBe(0);
  });

  it('тип не из KNOWN_TYPES (например "Topic") — игнорируется даже если передан в types', () => {
    const dir = makeProject({
      'a.md': mdFile({ title: '57 X', sectionType: 'Topic', sectionIndex: 'X' }),
    });
    expect(lintSectionIndex(dir, { types: ['Topic'] }).totalIssues).toBe(0);
  });
});

describe('lintSectionIndex — fix', () => {
  it('исправляет неверное значение', () => {
    const dir = makeProject({
      'a.md': mdFile({ title: '57.1.1 X', sectionType: 'Page', sectionIndex: '5711' }),
    });
    const r = lintSectionIndex(dir, { fix: true });
    expect(r.success).toBe(true);
    expect(r.totalFixed).toBe(1);
    expect(r.totalIssues).toBe(0);

    const content = fs.readFileSync(path.join(dir, 'a.md'), 'utf8');
    expect(content).toContain('sectionIndex: 57.1.1');
  });

  it('добавляет поле после title, если его не было', () => {
    const dir = makeProject({
      'a.md': mdFile({ title: '12 X', sectionType: 'Page' }),
    });
    const r = lintSectionIndex(dir, { fix: true });
    expect(r.totalFixed).toBe(1);
    const content = fs.readFileSync(path.join(dir, 'a.md'), 'utf8');
    expect(content).toMatch(/title: 12 X\nsectionIndex: 12/);
  });

  it('уже валидные — totalFixed = 0', () => {
    const dir = makeProject({
      'a.md': mdFile({ title: '57.1.1 X', sectionType: 'Page', sectionIndex: '57.1.1' }),
    });
    const r = lintSectionIndex(dir, { fix: true });
    expect(r.totalFixed).toBe(0);
    expect(r.totalIssues).toBe(0);
  });
});

describe('extractIndexPrefix — хвостовые разделители', () => {
  it('57.3.1. Рабочие центры → 57.3.1', () => {
    expect(extractIndexPrefix('57.3.1. Рабочие центры')).toBe('57.3.1');
  });
  it('57.3.1.Рабочие (без пробела) → 57.3.1', () => {
    expect(extractIndexPrefix('57.3.1.Рабочие')).toBe('57.3.1');
  });
});

describe('lintSectionIndex — отсутствие sectionIndex', () => {
  it('нет поля → 1 warning', () => {
    const dir = makeProject({
      'a.md': mdFile({
        title: '57.3.1. Рабочие центры',
        sectionType: 'Page',
      }),
    });
    const r = lintSectionIndex(dir);
    expect(r.totalIssues).toBe(1);
    expect(r.issues[0].sectionIndex).toBe('');
    expect(r.issues[0].expectedIndex).toBe('57.3.1');
    expect(r.issues[0].message).toMatch(/отсутствует/);
  });

  it('fix добавляет sectionIndex после title', () => {
    const dir = makeProject({
      'a.md': mdFile({
        title: '57.3.1. Рабочие центры',
        sectionType: 'Page',
      }),
    });
    const r = lintSectionIndex(dir, { fix: true });
    expect(r.totalFixed).toBe(1);
    const content = fs.readFileSync(path.join(dir, 'a.md'), 'utf8');
    expect(content).toMatch(/title: 57\.3\.1\. Рабочие центры\nsectionIndex: 57\.3\.1/);
  });
});

describe('findDocsRoots — BFS по toc.yaml', () => {
  it('останавливается на toc.yaml и не углубляется', () => {
    const dir = makeProject({
      'docs/ru/toc.yaml': 'items: []',
      'docs/ru/a.md': mdFile({ title: '1 A', sectionType: 'Page' }),
      'docs/ru/nested/toc.yaml': 'items: []', // не должно попасть
      'docs/en/toc.yaml': 'items: []',
    }, { toc: null });

    const roots = findDocsRoots(dir).map(p => path.relative(dir, p).replace(/\\/g, '/')).sort();
    expect(roots).toEqual(['docs/en', 'docs/ru']);
  });

  it('если baseDir сам с toc.yaml — только он', () => {
    const dir = makeProject({
      'toc.yaml': 'items: []',
      'docs/en/toc.yaml': 'items: []',
    }, { toc: null });
    expect(findDocsRoots(dir)).toEqual([dir]);
  });
});

describe('lintSectionIndex — multi-root', () => {
  it('находит проблемы во всех деревьях docs/*', () => {
    const dir = makeProject({
      'docs/ru/toc.yaml':
        'items:\n  - name: a\n    href: a.md\n',
      'docs/ru/a.md': mdFile({
        title: '57.3.1. X',
        sectionType: 'Page',
        sectionIndex: '5711',
      }),
      'docs/en/toc.yaml':
        'items:\n  - name: b\n    href: b.md\n',
      'docs/en/b.md': mdFile({
        title: '12 Y',
        sectionType: 'Page',
      }),
    }, { toc: null });

    const r = lintSectionIndex(dir);
    expect(r.success).toBe(true);
    expect(r.roots.length).toBe(2);
    expect(r.totalIssues).toBe(2);
  });
});

describe('deriveIndexFromTitle', () => {
  it('57.3.1. Рабочие центры → 57.3.1', () => {
    expect(deriveIndexFromTitle('57.3.1. Рабочие центры')).toBe('57.3.1');
  });
  it('12 Расцеховка → 12', () => {
    expect(deriveIndexFromTitle('12 Расцеховка')).toBe('12');
  });
  it('без префикса → пустая строка', () => {
    expect(deriveIndexFromTitle('Импорт КТД')).toBe('');
  });
  it('null/undefined → пустая строка', () => {
    expect(deriveIndexFromTitle(undefined)).toBe('');
    expect(deriveIndexFromTitle(null)).toBe('');
  });
});