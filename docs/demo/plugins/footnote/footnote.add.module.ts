import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => { edits: any[]; newNumber: number };

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./footnote.add.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const footnoteAddModule: ModuleDef = {
    name: 'footnote.add',
    description: 'Добавить сноску с автоперенумерацией (UX / CLI)',
    phase: 'pre',
    defaultOrder: 954,
    args: [],
    async load() {
        const runImpl = await loadRunImpl();
        return {
            async run(opts: Record<string, unknown>): Promise<void> {
                const result = runImpl(opts);
                if (opts.uiMode === 'console') {
                    console.log(`Footnote #${result.newNumber} edits generated:`, result.edits.length);
                }
            },
        };
    },
};