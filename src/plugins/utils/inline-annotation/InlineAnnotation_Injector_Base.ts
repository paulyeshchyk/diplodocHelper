// src/plugins/utils/inline-annotation/InlineAnnotation_Injector_Base.ts

import * as fs from 'node:fs';
import * as path from 'node:path';

export interface TransformResult {
  html: string;
  replaced?: number;
  unmatched?: number;
  unmatchedSet?: Set<string>;
}

export interface RunPostPhaseOptions {
  buildDir: string;
  transform: (html: string) => TransformResult;
  injectClient: (html: string) => string;
}

export interface RunPostPhaseResult {
  filesTotal: number;
  filesChanged: number;
  replaced: number;
  unmatched: number;
  unmatchedSet: Set<string>;
}

/** Рекурсивно собирает все .html-файлы. */
export function walkHtmlFiles(buildDir: string): string[] {
  const out: string[] = [];
  (function walk(dir: string) {
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.html')) out.push(full);
    }
  })(buildDir);
  return out;
}

/** Идемпотентно вставляет `<script id="marker">bundle</script>` перед `</body>`. */
export function injectClientScriptOnce(html: string, marker: string, bundle: string): string {
  if (html.includes(`id="${marker}"`)) return html;
  const wrapped = `<script id="${marker}">\n${bundle}\n</script>\n`;
  return html.includes('</body>')
    ? html.replace('</body>', `${wrapped}</body>`)
    : html + wrapped;
}

/** Прогоняет transform + injectClient по каждому файлу. Возвращает агрегаты. */
export function runPostPhase(opts: RunPostPhaseOptions): RunPostPhaseResult {
  const files = walkHtmlFiles(opts.buildDir);
  let filesChanged = 0;
  let replaced = 0;
  let unmatched = 0;
  const unmatchedSet = new Set<string>();

  for (const f of files) {
    const original = fs.readFileSync(f, 'utf8');
    const t = opts.transform(original);
    replaced += t.replaced ?? 0;
    unmatched += t.unmatched ?? 0;
    if (t.unmatchedSet) for (const u of t.unmatchedSet) unmatchedSet.add(u);

    const withClient = opts.injectClient(t.html);
    if (withClient !== original) {
      fs.writeFileSync(f, withClient, 'utf8');
      filesChanged++;
    }
  }

  return { filesTotal: files.length, filesChanged, replaced, unmatched, unmatchedSet };
}