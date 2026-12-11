// src/plugins/md/md.note.module.ts
// @ts-nocheck

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadFn(): Promise<Fn> {
  const mod = await import('./md.note.js');
  const m = mod as unknown as { run: Fn; default?: { run: Fn } };
  return m.run ?? m.default!.run;
}

export const mdNoteModule: ModuleDef = {
  name: 'md.note',
  description: 'Вставить note-блок Diplodoc ({% note ... %})',
  phase: 'pre',
  defaultOrder: 992,
  args: [
    {
      name: 'noteType',
      flag: '--note-type',
      type: 'string',
      description: 'Тип заметки: alert | info | tip',
      required: false,
    },
    {
      name: 'title',
      flag: '--title',
      type: 'string',
      description: 'Заголовок заметки',
      required: false,
    },
  ],
  async load() {
    const run = await loadFn();
    return { run };
  },
};