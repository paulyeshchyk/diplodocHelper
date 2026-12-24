// src/plugins/mdcopier/mdcopier.module.ts

import type { ModuleDef } from '../cli/types.ts';

type RunFn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRun(): Promise<RunFn> {
  const mod = await import('./mdcopier.js');
  const m = mod as unknown as { run: RunFn; default?: { run: RunFn } };
  return m.run ?? m.default!.run;
}

export const mdcopierModule: ModuleDef = {
  name: 'mdcopier',
  description:
    'Копирует внешние MD (и YFM include) в docs/<lang>/Модули/Registry и пишет toc.yaml',
  phase: 'pre',
  defaultOrder: 10,
  args: [
    {
      name: 'config',
      flag: '--config',
      type: 'string',
      description: 'Путь к mdcopier.config.yaml (default: ./mdcopier.config.yaml)',
    },
  ],
  async load() {
    const runImpl = await loadRun();
    return {
      async run(opts: Record<string, unknown>): Promise<void> {
        await runImpl(opts);
      },
    };
  },
};
