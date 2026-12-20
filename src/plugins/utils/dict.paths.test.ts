import { afterEach, describe, expect, it } from '@jest/globals';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  _resetCache,
  getLanguages,
  getOutputDir, getOutputUrl,
  inferLang,
  loadPaths,
} from './dict.paths.js';
import { DictConfig } from './dict.config.js';

const tmp: string[] = [];
function makeTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dict-paths-'));
  tmp.push(dir);
  return dir;
}
afterEach(() => {
  while (tmp.length) {
    try { fs.rmSync(tmp.pop()!, { recursive: true, force: true }); } catch { /* noop */ }
  }
  _resetCache();
});


const cfg: DictConfig = {
  name: 'test',
  fileName: 'test.yaml',
  pathsYaml: 'test.paths.yaml',
  fallback: { ru: 'fallback-ru', en: 'fallback-en' },
  fields: [],
  allowedFootnoteFields: []
};

describe('dict.paths', () => {
  it('01#loads from yaml', () => {
    const pluginDir = makeTmp();
    fs.writeFileSync(
      path.join(pluginDir, 'test.paths.yaml'),
      'ru: foo/bar\nen: baz/qux\n',
      'utf8'
    );
    expect(loadPaths(cfg, pluginDir)).toEqual({ ru: 'foo/bar', en: 'baz/qux' });
  });

  it('02#falls back when yaml missing', () => {
    const pluginDir = makeTmp();
    expect(loadPaths(cfg, pluginDir)).toEqual({ ru: 'fallback-ru', en: 'fallback-en' });
  });

  it('03#normalizes slashes and leading/trailing slashes', () => {
    const pluginDir = makeTmp();
    fs.writeFileSync(
      path.join(pluginDir, 'test.paths.yaml'),
      // '/with/leading/'  → strip leading + trailing slash
      // 'trailing/'       → strip trailing slash
      // 'with\backslash'  → backslash → slash
      'ru: /with/leading/\nen: trailing/\nwin: with\\backslash\n',
      'utf8'
    );
    const r = loadPaths(cfg, pluginDir);
    expect(r.ru).toBe('with/leading');
    expect(r.en).toBe('trailing');
    expect(r.win).toBe('with/backslash');
  });

  it('04#getOutputDir / getOutputUrl', () => {
    const pluginDir = makeTmp();
    fs.writeFileSync(path.join(pluginDir, 'test.paths.yaml'), 'ru: sub/dir\n', 'utf8');
    expect(getOutputDir(cfg, pluginDir, '/docs/ru', 'ru')).toBe(path.join('/docs/ru', 'sub/dir'));
    expect(getOutputUrl(cfg, pluginDir, 'ru')).toBe('/ru/sub/dir/');
  });

  it('05#getLanguages returns keys', () => {
    const pluginDir = makeTmp();
    fs.writeFileSync(path.join(pluginDir, 'test.paths.yaml'), 'ru: a\nen: b\n', 'utf8');
    expect(getLanguages(cfg, pluginDir).sort()).toEqual(['en', 'ru']);
  });

  it('06#inferLang derives from path basename', () => {
    expect(inferLang('/a/b/ru')).toBe('ru');
    expect(inferLang('/a/b/en')).toBe('en');
  });
});