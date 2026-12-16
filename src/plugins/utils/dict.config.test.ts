//@ts-nocheck

import { describe, expect, it } from '@jest/globals';
import {
  footnoteFields,
  keyField, primaryField,
  resolveFootnoteField, serializerConfig
} from './dict.config.js';

import abbrCfg from '../abbrs/abbrs.dictionary.config.js';
import gostCfg from '../gosts/gosts.dictionary.config.js';
import termCfg from '../terms/terms.dictionary.config.js';

describe('dict.config', () => {
  it('01#abbr key/primary', () => {
    expect(keyField(abbrCfg).name).toBe('abbr');
    expect(primaryField(abbrCfg).name).toBe('full');
  });

  it('02#term key/primary', () => {
    expect(keyField(termCfg).name).toBe('term');
    expect(primaryField(termCfg).name).toBe('definition');
  });

  it('03#gost key/primary', () => {
    expect(keyField(gostCfg).name).toBe('code');
    expect(primaryField(gostCfg).name).toBe('title');
  });

  it('04#abbr footnote fields', () => {
    const names = footnoteFields(abbrCfg).map(f => f.name);
    expect(names).toEqual(['full', 'description']);
  });

  it('05#gost footnote fields', () => {
    const names = footnoteFields(gostCfg).map(f => f.name);
    expect(names).toEqual(['code', 'type', 'title', 'description']);
  });

  // it('06#gost code → codeFootNotes, style inline', () => {
  //   const code = fieldByName(gostCfg, 'code');
  //   expect(code.arrayField).toBe('codeFootNotes');
  //   expect(code.style).toBe('inline');
  // });

  it('07#resolveFootnoteField prefers explicit', () => {
    expect(resolveFootnoteField(gostCfg, 'code').name).toBe('code');
    expect(resolveFootnoteField(gostCfg, 'description').name).toBe('description');
  });

  it('08#resolveFootnoteField falls back to primary or first', () => {
    expect(resolveFootnoteField(gostCfg, 'unknown').name).toBe('title');
    expect(resolveFootnoteField(abbrCfg, 'unknown').name).toBe('full');
  });

  it('09#serializerConfig', () => {
    expect(serializerConfig(abbrCfg)).toEqual({ keyField: 'abbr', defField: 'full' });
    expect(serializerConfig(termCfg)).toEqual({ keyField: 'term', defField: 'definition' });
    expect(serializerConfig(gostCfg)).toEqual({ keyField: 'code', defField: 'title' });
  });
});