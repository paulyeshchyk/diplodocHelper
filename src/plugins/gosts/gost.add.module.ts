import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => unknown;

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./gost.add.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const gostAddModule: ModuleDef = {
    name: 'gost.add',
    description: 'Добавить ГОСТ в словарь (UX / CLI)',
    phase: 'pre',
    defaultOrder: 960,
    args: [],
    async load() {
        const runImpl = await loadRunImpl();
        return {
            async run(opts: Record<string, unknown>): Promise<void> {
                runImpl(opts);
            },
        };
    },
};