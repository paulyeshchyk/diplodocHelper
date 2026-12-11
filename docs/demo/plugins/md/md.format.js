// src/plugins/md/md.format.js
// @ts-nocheck
'use strict';

const { Md_Format_Engine } = require('../utils/md-inline/md.format.engine.ts');

async function run(opts) {
  const options = opts || {};
  const text = options.text;
  const startOffset = Number(options.startOffset);
  const endOffset = Number(options.endOffset);
  const formatKey = options.formatKey; // 'bold' | 'italic' | 'mono'

  if (typeof text !== 'string' || Number.isNaN(startOffset) || Number.isNaN(endOffset) || !formatKey) {
    throw new Error('md.format: text, startOffset, endOffset, and formatKey are required');
  }

  const res = Md_Format_Engine.run(text, startOffset, endOffset, formatKey);

  return {
    action: res.action,
    syntaxMode: res.syntaxMode,
    newText: res.text,
    edits: res.edits,
    newStartOffset: res.newStart,
    newEndOffset: res.newEnd,
  };
}

module.exports = { run };