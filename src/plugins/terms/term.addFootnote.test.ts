// @ts-nocheck
import { afterEach, describe, expect, it } from '@jest/globals';
import * as yaml from 'js-yaml';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { run } from './term.addFootnote.js';

const tmp: string[] = [];
function makeLangDir(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'term-fn-'));
  tmp.push(root);
  const langDir = path.join(root, 'ru');
  fs.mkdirSync(langDir, { recursive: true });
  return langDir;
}
afterEach(() => {
  while (tmp.length) {
    try { fs.rmSync(tmp.pop()!, { recursive: true, force: true }); } catch { /* noop */ }
  }
});

function writeTermsDict(langDir: string, entries: any[]): string {
  const dir = path.join(langDir, 'Дополнительнаяинформация/Терминыиопределения');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'terms.yaml');
  fs.writeFileSync(file, yaml.dump(entries, { lineWidth: -1 }), 'utf8');
  return file;
}

describe('term.addFootnote', () => {
  it('01# inserts [^1] into definition, appends footNotes', async () => {
    const langDir = makeLangDir();
    const dictPath = writeTermsDict(langDir, [
      { term: 'Абзац', definition: 'Текст', category: 'Типографика' },
    ]);
    const fakeFilePath = path.join(langDir, 'some.md');
    fs.writeFileSync(fakeFilePath, '# dummy', 'utf8');

    const r = await run({
      filePath: fakeFilePath,
      langDir,
      termKey: 'Абзац',
      footnoteContent: 'Описание',
      uiMode: 'console',
    });

    expect(r.action).toBe('added');
    expect(r.fieldName).toBe('definition');

    const reparsed = yaml.load(fs.readFileSync(dictPath, 'utf8')) as any[];
    expect(reparsed[0].definition).toBe('Текст[^1]');
    expect(reparsed[0].footNotes).toEqual(['Описание']);
    expect(reparsed[0].category).toBe('Типографика');
  });

  it('02# second footnote gets [^2]', async () => {
    const langDir = makeLangDir();
    const dictPath = writeTermsDict(langDir, [
      { term: 'A', definition: 'x[^1]', footNotes: ['first'] },
    ]);
    const fakeFilePath = path.join(langDir, 'some.md');
    fs.writeFileSync(fakeFilePath, '# dummy', 'utf8');

    const r = await run({
      filePath: fakeFilePath,
      langDir,
      termKey: 'A',
      footnoteContent: 'second',
      uiMode: 'console',
    });

    expect(r.newNumber).toBe(2);
    const reparsed = yaml.load(fs.readFileSync(dictPath, 'utf8')) as any[];
    expect(reparsed[0].footNotes).toEqual(['first', 'second']);
  });
});