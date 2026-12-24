// src/commands/diplodoc-helper.md.format.js
// @ts-nocheck
'use strict';

const { mdFormatModule } = require('../plugins/md/md.format.module.ts');
const { Md_Analyze_Format } = require('../plugins/utils/md-inline/md.analyze-format.ts');
const { SelectionWrapRelation } = require('../plugins/utils/md-inline/format-span.types.ts');
const { runPersistentFormatQuickPick } = require('./format-quickpick.js');

function formatMdItemState(info) {
  if (info.isFormatted) {
    const modeLabel = info.effectiveStyle === 'tag' ? 'HTML' : 'MD';
    return {
      active: true,
      description: `активно (${modeLabel})`,
    };
  }
  if (info.relation === SelectionWrapRelation.Partial) {
    return {
      active: false,
      description: 'неполный захват маркера',
    };
  }
  return {
    active: false,
    description: info.effectiveStyle === 'tag' ? 'HTML' : '',
  };
}

async function ux_md_format_selection() {
  const impl = await mdFormatModule.load();

  await runPersistentFormatQuickPick({
    requiredLanguageId: 'markdown',
    wrongLanguageMessage: 'Команда доступна только для Markdown-файлов',

    getStates(doc, selection) {
      const text = doc.getText();
      const startOff = doc.offsetAt(selection.start);
      const endOff = doc.offsetAt(selection.end);
      const states = Md_Analyze_Format.detectAll(text, startOff, endOff);

      const span = states.italic.span;
      if (span) {
        console.log('Italic span', {
          relation: states.italic.relation,
          open: text.slice(Math.max(0, span.openStart - 40), span.openEnd + 40),
          close: text.slice(Math.max(0, span.closeStart - 40), span.closeEnd + 40),
          openStart: span.openStart,
          closeStart: span.closeStart,
        });
      }

      return {
        bold: formatMdItemState(states.bold),
        italic: formatMdItemState(states.italic),
        mono: formatMdItemState(states.mono),
      };
    },

    async runToggle({ text, startOffset, endOffset, formatKey }) {
      return impl.run({
        text,
        startOffset,
        endOffset,
        formatKey,
      });
    },
  });
}

module.exports = { ux_md_format_selection };