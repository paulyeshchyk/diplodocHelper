// src/plugins/clipboard/image.paste.module.ts

import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./image.paste.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const imagePasteModule: ModuleDef = {
    name: 'image.paste',
    description: 'Вставить картинку из буфера обмена как <figure> (UX / CLI)',
    phase: 'pre',
    defaultOrder: 941,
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