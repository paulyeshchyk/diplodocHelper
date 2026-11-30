import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./context.generate.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const contextGenerateModule: ModuleDef = {
    name: 'context.generate',
    description: 'Сгенерировать страницу контекстов (UX / CLI)',
    phase: 'pre',
    defaultOrder: 922,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};