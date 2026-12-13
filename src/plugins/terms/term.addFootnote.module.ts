import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./term.addFootnote.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const termAddFootnoteModule: ModuleDef = {
    name: 'term.addFootnote',
    description: 'Добавить сноску к термину в terms.yaml (UX / CLI)',
    phase: 'pre',
    defaultOrder: 953,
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