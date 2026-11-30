// @ts-nocheck

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./file.delete.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const fileDeleteModule: ModuleDef = {
    name: 'file.delete',
    description: 'Удалить файл или папку с обновлением ссылок (UX / CLI)',
    phase: 'pre',
    defaultOrder: 980,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};