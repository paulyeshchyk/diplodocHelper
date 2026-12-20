// src/plugins/clipboard/image.paste.list.module.ts

import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => { markdownLink: string };

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./image.paste.list.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const imagePasteListModule: ModuleDef = {
    name: 'image.paste.list',
    description: 'Вставить ссылку на изображение из списка (UX / CLI)',
    phase: 'pre',
    defaultOrder: 944,
    args: [],
    async load() {
        const runImpl = await loadRunImpl();
        return {
            async run(opts: Record<string, unknown>): Promise<void> {
                const result = runImpl(opts);
                if (opts.uiMode === 'console') {
                    console.log(result.markdownLink);
                }
            },
        };
    },
};