import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./linter.abbrs.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const linterAbbrsModule: ModuleDef = {
    name: 'linter.abbrs',
    description: 'Проверить сокращения (UX / CLI)',
    phase: 'pre',
    defaultOrder: 931,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};