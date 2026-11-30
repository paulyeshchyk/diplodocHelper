import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./linter.terms.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const linterTermsModule: ModuleDef = {
    name: 'linter.terms',
    description: 'Проверить термины (UX / CLI)',
    phase: 'pre',
    defaultOrder: 932,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};