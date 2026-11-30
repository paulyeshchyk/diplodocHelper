import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./term.add.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const termAddModule: ModuleDef = {
    name: 'term.add',
    description: 'Обернуть текст в <abbr class="term"> / добавить термин в словарь (UX / CLI)',
    phase: 'pre',
    defaultOrder: 952,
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