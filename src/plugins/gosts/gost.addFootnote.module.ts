import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRunImpl(): Promise<RunImpl> {
  const mod = await import('./gost.addFootnote.js');
  const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
  return m.run ?? m.default!.run;
}

export const gostAddFootnoteModule: ModuleDef = {
  name: 'gost.addFootnote',
  description: 'Добавить сноску к записи ГОСТа в gosts.yaml (UX / CLI)',
  phase: 'pre',
  defaultOrder: 962,
  args: [],
  async load() {
    const runImpl = await loadRunImpl();
    return {
      async run(opts) {
        await runImpl(opts);
      },
    };
  },
};