// src/plugins/md/md.note.js
// @ts-nocheck
'use strict';

const { Md_Note_Builder } = require('../utils/md-note/md.note.builder.ts');

async function run(opts) {
  const options = opts || {};
  const text = options.text;
  const startOffset = Number(options.startOffset ?? 0);
  const endOffset = Number(options.endOffset ?? 0);
  const noteType = options.noteType;
  const content = options.content;
  const title = options.title;

  if (typeof text !== 'string' || Number.isNaN(startOffset) || Number.isNaN(endOffset)) {
    throw new Error('md.note: text, startOffset, and endOffset are required');
  }
  if (!noteType) {
    throw new Error('md.note: noteType is required');
  }

  const res = Md_Note_Builder.build({
    text,
    startOffset,
    endOffset,
    noteType,
    content,
    title,
  });

  return {
    text: res.text,
    edits: res.edits,
    newStartOffset: res.newStartOffset,
    newEndOffset: res.newEndOffset,
    hasSelection: res.hasSelection,
  };
}

module.exports = { run };