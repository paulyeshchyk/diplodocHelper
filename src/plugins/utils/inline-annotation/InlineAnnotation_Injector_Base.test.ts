import { afterEach, describe, expect, it } from '@jest/globals';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  injectClientScriptOnce, runPostPhase,
  walkHtmlFiles,
} from './InlineAnnotation_Injector_Base.ts';

const tmp: string[] = [];
function makeTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'injector-base-'));
  tmp.push(dir);
  return dir;
}
afterEach(() => {
  while (tmp.length) {
    try { fs.rmSync(tmp.pop()!, { recursive: true, force: true }); } catch { /* noop */ }
  }
});

describe('InlineAnnotation_Injector_Base', () => {
  it('01#walkHtmlFiles nested', () => {
    const dir = makeTmp();
    fs.mkdirSync(path.join(dir, 'a/b'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'a/b/x.html'), '', 'utf8');
    fs.writeFileSync(path.join(dir, 'a/y.html'), '', 'utf8');
    fs.writeFileSync(path.join(dir, 'ignore.txt'), '', 'utf8');
    expect(walkHtmlFiles(dir).length).toBe(2);
  });

  it('02#injectClientScriptOnce idempotent', () => {
    const html = '<html><body></body></html>';
    const once = injectClientScriptOnce(html, 'm', 'bundle');
    expect(once).toContain('<script id="m">');
    const twice = injectClientScriptOnce(once, 'm', 'bundle');
    expect(twice).toBe(once);
  });

  it('03#runPostPhase aggregates and writes only on change', () => {
    const dir = makeTmp();
    fs.writeFileSync(path.join(dir, 'a.html'), '<p>x</p>', 'utf8');
    fs.writeFileSync(path.join(dir, 'b.html'), '<p>y</p>', 'utf8');

    let transformed = 0;
    const r = runPostPhase({
      buildDir: dir,
      transform: (html) => {
        transformed++;
        return { html: html.replace('<p>', '<p class="hit">') };
      },
      injectClient: (html) => injectClientScriptOnce(html, 'm', 'b'),
    });
    expect(transformed).toBe(2);
    expect(r.filesChanged).toBe(2);
    expect(fs.readFileSync(path.join(dir, 'a.html'), 'utf8')).toContain('id="m"');
  });

  it('04#runPostPhase — no change means no rewrite', () => {
    const dir = makeTmp();
    fs.writeFileSync(path.join(dir, 'a.html'), 'identical', 'utf8');
    const r = runPostPhase({
      buildDir: dir,
      transform: (html) => ({ html }),
      injectClient: (html) => html,   // клиент не внедряем
    });
    expect(r.filesChanged).toBe(0);
  });
});