import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./context.update.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const contextUpdateModule: ModuleDef = {
    name: 'context.update',
    description: 'Обновить контексты раздела (UX / CLI)',
    phase: 'pre',
    defaultOrder: 920,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};