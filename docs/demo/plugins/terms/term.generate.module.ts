import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./term.generate.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const termGenerateModule: ModuleDef = {
    name: 'term.generate',
    description: 'Собрать список терминов из словаря и разметки (UX / CLI)',
    phase: 'pre',
    defaultOrder: 953,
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