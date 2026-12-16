import { describe, expect, it } from '@jest/globals';
import { addFootnoteToDictionary } from './dictionary.footnotes.js';

const HEADER = '# header\n\n';

function dictFile(entries: any[]): string {
  // Минимальная сериализация — достаточно для yaml.load
  return HEADER + entries.map(e => {
    const lines: string[] = [];
    for (const [k, v] of Object.entries(e)) {
      if (Array.isArray(v)) {
        lines.push(`  ${k}:`);
        for (const item of v) lines.push(`    - ${JSON.stringify(item)}`);
      } else if (typeof v === 'string' && v.includes('\n')) {
        lines.push(`  ${k}: |-`);
        for (const l of v.split('\n')) lines.push(`    ${l}`);
      } else {
        lines.push(`  ${k}: ${JSON.stringify(v)}`);
      }
    }
    return `- ${lines[0].trimStart()}${lines.slice(1).map(l => `\n${l}`).join('')}`;
  }).join('\n');
}

describe('addFootnoteToDictionary — backward compat', () => {
  it('01#legacy defField / footNotesField', () => {
    const fileText = `- term: A\n  definition: "text"\n  footNotes: []\n`;
    const r = addFootnoteToDictionary({
      fileText, termKey: 'A', footnoteContent: 'Note 1',
      keyField: 'term', defField: 'definition', footNotesField: 'footNotes',
    });
    expect(r.newNumber).toBe(1);
    expect(r.newFileText).toMatch(/definition:[\s\S]*\[\^1\]/);
    expect(r.newFileText).toMatch(/footNotes:[\s\S]*Note 1/);
  });
});

describe('addFootnoteToDictionary — footnoteFields / preferredField', () => {
  it('02#prefers explicit inline field for gost', () => {
    const fileText = `- code: "ГОСТ 11371-78"\n  title: "Плиты"\n`;
    const r = addFootnoteToDictionary({
      fileText, termKey: 'ГОСТ 11371-78', footnoteContent: 'Описание',
      keyField: 'code',
      footnoteFields: [
        { name: 'code', arrayField: 'codeFootNotes', style: 'inline' },
        { name: 'title', arrayField: 'titleFootNotes', style: 'multiline' },
      ],
      preferredField: 'code',
      returnEntries: true,   // ← не гоняем через formatEntry (это Phase 2)
    });
    expect(r.fieldName).toBe('code');
    expect(r.newNumber).toBe(1);
    expect(r.entries![0].code).toBe('ГОСТ 11371-78[^1]');
    expect(r.entries![0].codeFootNotes).toEqual(['Описание']);
  });

  it('02b#standard formatEntry does NOT keep codeFootNotes — gost needs custom formatter (Phase 2)', () => {
    const fileText = `- code: "ГОСТ 11371-78"\n  title: "Плиты"\n`;
    const r = addFootnoteToDictionary({
      fileText, termKey: 'ГОСТ 11371-78', footnoteContent: 'Описание',
      keyField: 'code',
      footnoteFields: [
        { name: 'code', arrayField: 'codeFootNotes', style: 'inline' },
      ],
      preferredField: 'code',
    });
    // Вставка в code — работает, но codeFootNotes теряются при сериализации:
    expect(r.newFileText).toMatch(/code: ГОСТ 11371-78\[\^1\]/);
    expect(r.newFileText).not.toMatch(/codeFootNotes/);
  });

  it('03#returnEntries mode does not serialize', () => {
    const fileText = `- term: A\n  definition: "text"\n`;
    const r = addFootnoteToDictionary({
      fileText, termKey: 'A', footnoteContent: 'X',
      keyField: 'term',
      footnoteFields: [{ name: 'definition', arrayField: 'footNotes', style: 'multiline' }],
      returnEntries: true,
    });
    expect(r.newFileText).toBeUndefined();
    expect(r.entries).toBeDefined();
    expect(r.entries![0].definition).toContain('[^1]');
    expect(r.entries![0].footNotes).toEqual(['X']);
  });

  it('04#numbers per entry, not global', () => {
    const fileText = `- term: A\n  definition: "a [^1]"\n  footNotes: ["first"]\n` +
      `- term: B\n  definition: "b"\n`;
    const r = addFootnoteToDictionary({
      fileText, termKey: 'B', footnoteContent: 'X',
      keyField: 'term',
      footnoteFields: [{ name: 'definition', arrayField: 'footNotes', style: 'multiline' }],
      returnEntries: true,
    });
    expect(r.newNumber).toBe(1);   // не 2 — счётчик локальный
    expect(r.entries![1].definition).toBe('b[^1]');
  });
});