// @ts-nocheck
import { afterEach, describe, expect, it } from '@jest/globals';
import * as yaml from 'js-yaml';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { run } from './gost.addFootnote.js';

const tmp: string[] = [];
function makeLangDir(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gost-fn-'));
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

function writeGostsDict(langDir: string, entries: any[]): string {
  const dir = path.join(langDir, 'Дополнительнаяинформация/ГОСТы');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'gosts.yaml');
  fs.writeFileSync(file, yaml.dump(entries, { lineWidth: -1 }), 'utf8');
  return file;
}

describe('gost.addFootnote', () => {
  it('01# inserts [^1] into code by default and appends footNotes', async () => {
    const langDir = makeLangDir();
    const dictPath = writeGostsDict(langDir, [
      { code: 'ГОСТ 11371-78', type: 'ГОСТ', title: 'Плиты' },
    ]);
    const fakeFilePath = path.join(langDir, 'some.md');
    fs.writeFileSync(fakeFilePath, '# dummy', 'utf8');

    const r = await run({
      filePath: fakeFilePath,
      langDir,
      dictPath,
      gostCode: 'ГОСТ 11371-78',
      footnoteContent: 'Описание',
      uiMode: 'console',
    });

    expect(r.action).toBe('added');
    expect(r.fieldName).toBe('code');
    expect(r.localNumber).toBe(1);

    const text = fs.readFileSync(dictPath, 'utf8');
    expect(text).toMatch(/code:.*ГОСТ 11371-78\[\^1\]/);
    expect(text).toMatch(/footNotes:/);
    expect(text).toMatch(/- Описание/);

    const reparsed = yaml.load(text) as any[];
    expect(reparsed[0].code).toBe('ГОСТ 11371-78[^1]');
    expect(reparsed[0].footNotes).toEqual(['Описание']);
  });

  it('02# can target description via fieldName', async () => {
    const langDir = makeLangDir();
    const dictPath = writeGostsDict(langDir, [
      { code: 'ГОСТ 1', type: 'ГОСТ', title: 'X', description: 'Y' },
    ]);
    const fakeFilePath = path.join(langDir, 'some.md');
    fs.writeFileSync(fakeFilePath, '# dummy', 'utf8');

    const r = await run({
      filePath: fakeFilePath,
      langDir,
      dictPath,
      gostCode: 'ГОСТ 1',
      footnoteContent: 'К описанию',
      fieldName: 'description',
      uiMode: 'console',
    });
    expect(r.fieldName).toBe('description');

    const reparsed = yaml.load(fs.readFileSync(dictPath, 'utf8')) as any[];
    expect(reparsed[0].description).toBe('Y[^1]');
    expect(reparsed[0].footNotes).toEqual(['К описанию']);
    expect(reparsed[0].code).toBe('ГОСТ 1');
  });

  it('03# preserves type/title/date/status in output', async () => {
    const langDir = makeLangDir();
    const dictPath = writeGostsDict(langDir, [
      {
        code: 'ГОСТ 2', type: 'ГОСТ', title: 'Плиты',
        date: '01.01.2020', status: 'Активен',
      },
    ]);
    const fakeFilePath = path.join(langDir, 'some.md');
    fs.writeFileSync(fakeFilePath, '# dummy', 'utf8');

    await run({
      filePath: fakeFilePath,
      langDir,
      dictPath,
      gostCode: 'ГОСТ 2',
      footnoteContent: 'X',
      uiMode: 'console',
    });

    const reparsed = yaml.load(fs.readFileSync(dictPath, 'utf8')) as any[];
    expect(reparsed[0].type).toBe('ГОСТ');
    expect(reparsed[0].title).toBe('Плиты');
    expect(reparsed[0].date).toBe('01.01.2020');
    expect(reparsed[0].status).toBe('Активен');
  });

  it('04# throws if gost not found', async () => {
    const langDir = makeLangDir();
    const dictPath = writeGostsDict(langDir, [
      { code: 'ГОСТ 1', type: 'ГОСТ', title: 'X' },
    ]);
    const fakeFilePath = path.join(langDir, 'some.md');
    fs.writeFileSync(fakeFilePath, '# dummy', 'utf8');

    await expect(run({
      filePath: fakeFilePath,
      langDir,
      dictPath,
      gostCode: 'ГОСТ 999',
      footnoteContent: 'X',
      uiMode: 'console',
    })).rejects.toThrow(/не найден/);
  });

  it('05# two footnotes on same entry → [^1] and [^2]', async () => {
    const langDir = makeLangDir();
    const dictPath = writeGostsDict(langDir, [
      { code: 'ГОСТ 1', type: 'ГОСТ', title: 'X', description: 'Y' },
    ]);
    const fakeFilePath = path.join(langDir, 'some.md');
    fs.writeFileSync(fakeFilePath, '# dummy', 'utf8');

    await run({
      filePath: fakeFilePath, langDir, dictPath,
      gostCode: 'ГОСТ 1', footnoteContent: 'первая',
      fieldName: 'code', uiMode: 'console',
    });
    await run({
      filePath: fakeFilePath, langDir, dictPath,
      gostCode: 'ГОСТ 1', footnoteContent: 'вторая',
      fieldName: 'description', uiMode: 'console',
    });

    const reparsed = yaml.load(fs.readFileSync(dictPath, 'utf8')) as any[];
    expect(reparsed[0].code).toBe('ГОСТ 1[^1]');
    expect(reparsed[0].description).toBe('Y[^2]');
    expect(reparsed[0].footNotes).toEqual(['первая', 'вторая']);
  });

  it('06# migrates legacy codeFootNotes → footNotes on load', async () => {
    const langDir = makeLangDir();
    const dir = path.join(langDir, 'Дополнительнаяинформация/ГОСТы');
    fs.mkdirSync(dir, { recursive: true });
    const dictPath = path.join(dir, 'gosts.yaml');
    fs.writeFileSync(dictPath, [
      '- code: ГОСТ 1[^1]',
      '  type: ГОСТ',
      '  title: X',
      '  codeFootNotes:',
      '    - legacy note',
      '',
    ].join('\n'), 'utf8');

    const fakeFilePath = path.join(langDir, 'some.md');
    fs.writeFileSync(fakeFilePath, '# dummy', 'utf8');

    await run({
      filePath: fakeFilePath, langDir, dictPath,
      gostCode: 'ГОСТ 1', footnoteContent: 'новая',
      fieldName: 'title', uiMode: 'console',
    });

    const reparsed = yaml.load(fs.readFileSync(dictPath, 'utf8')) as any[];
    expect(reparsed[0].footNotes).toEqual(['legacy note', 'новая']);
    expect(reparsed[0].title).toBe('X[^2]');       // [^1] осталась в code, [^2] — в title
    expect(reparsed[0].codeFootNotes).toBeUndefined();
  });
});