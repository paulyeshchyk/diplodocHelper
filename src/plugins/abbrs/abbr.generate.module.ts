import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./abbr.generate.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const abbrGenerateModule: ModuleDef = {
    name: 'abbr.generate',
    description: 'Собрать список сокращений из словаря и разметки (UX / CLI)',
    phase: 'pre',
    defaultOrder: 951,
    args: [],
    async load() {
        const runImpl = await loadRunImpl();
        return {
            async run(opts: Record<string, unknown>): Promise<void> {
                await runImpl(opts);
            },
        };
    },
};