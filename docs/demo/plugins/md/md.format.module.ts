// src/plugins/md/md.format.module.ts
// @ts-nocheck

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadFn(): Promise<Fn> {
  const mod = await import('./md.format.js');
  const m = mod as unknown as { run: Fn; default?: { run: Fn } };
  return m.run ?? m.default!.run;
}

export const mdFormatModule: ModuleDef = {
  name: 'md.format',
  description: 'Переключить форматирование (bold/italic/mono) в Markdown-тексте',
  phase: 'pre',
  defaultOrder: 991,
  args: [],
  async load() {
    const run = await loadFn();
    return { run };
  },
};