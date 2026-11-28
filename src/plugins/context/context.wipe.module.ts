import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./context.wipe.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const contextWipeModule: ModuleDef = {
    name: 'context.wipe',
    description: 'Очистить пустые директории (UX / CLI)',
    phase: 'pre',
    defaultOrder: 923,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};