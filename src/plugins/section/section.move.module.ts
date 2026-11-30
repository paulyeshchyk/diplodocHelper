import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./section.move.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const sectionMoveModule: ModuleDef = {
    name: 'section.move',
    description: 'Переместить раздел документации (UX / CLI)',
    phase: 'pre',
    defaultOrder: 902,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};