// @ts-nocheck

import { resolveBuildDir, resolveLangDir } from '../cli/module-helpers.ts';
import type { ModuleDef } from '../cli/types.ts';

type InjectMiniTocLevelsFn = (opts: { docsDir: string; outputDir: string }) => {
  success: boolean;
  total: number;
  changed: number;
};

async function loadFn(): Promise<InjectMiniTocLevelsFn> {
  const mod = await import('./mini-toc-levels.js');
  const m = mod as unknown as {
    injectMiniTocLevels: InjectMiniTocLevelsFn;
    default?: { injectMiniTocLevels: InjectMiniTocLevelsFn };
  };
  return m.injectMiniTocLevels ?? m.default!.injectMiniTocLevels;
}

export const miniTocLevelsModule: ModuleDef = {
  name: 'miniTocLevels',
  description: 'Инжектит клиентский скрипт для простановки data-level (2..6) у пунктов dc-mini-toc',
  phase: 'post',
  defaultOrder: 45,
  args: [],
  async load() {
    const injectMiniTocLevels = await loadFn();
    return {
      async run(opts) {
        const lang = String(opts.lang ?? 'ru');
        const docsDir = resolveLangDir(opts, lang);
        const outputDir = resolveBuildDir(opts);
        const r = injectMiniTocLevels({ docsDir, outputDir });
        if (!r.success) {
          throw new Error('miniTocLevels: injectMiniTocLevels returned success=false');
        }
      },
    };
  },
};