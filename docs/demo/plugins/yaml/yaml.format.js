// @ts-nocheck

// src/plugins/yaml/yaml.format.js

'use strict';
const { Yaml_Analyze_Selection } = require('../utils/yaml-inline/index.ts');
const { Yaml_Read_ValueRange } = require('../utils/yaml-inline/value-range.ts');
const { Yaml_Toggle_Format } = require('../utils/yaml-inline/toggle-format.ts');
const { resolveModuleUi } = require('../utils/module-ui.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);

    const text = options.text;
    const startOffset = Number(options.startOffset);
    const endOffset = Number(options.endOffset);
    const formatKey = options.formatKey; // 'bold', 'italic', 'mono'

    if (!text || startOffset === undefined || endOffset === undefined || !formatKey) {
        throw new Error('yaml.format: text, startOffset, endOffset, and formatKey are required');
    }

    const doc = new MockDocument(text);
    const selection = {
        start: doc.positionAt(startOffset),
        end: doc.positionAt(endOffset),
        isEmpty: startOffset === endOffset,
    };

    // 1. Анализ
    const analysis = Yaml_Analyze_Selection.analyze(doc, selection);
    if (!analysis.ok) {
        throw new Error(`yaml.format: ${analysis.reason}`);
    }

    // 2. Определение диапазона значения
    const range = Yaml_Read_ValueRange.read(doc, selection, analysis.kind, analysis.owner);
    const rangeStart = doc.offsetAt(range.start);
    const rangeEnd = doc.offsetAt(range.end);

    // 3. Переключение формата
    const toggleResult = Yaml_Toggle_Format.toggle(text, rangeStart, rangeEnd, formatKey);

    return {
        action: toggleResult.action,
        newText: toggleResult.text,
        edits: toggleResult.edits,
        newStartOffset: toggleResult.newStart,
        newEndOffset: toggleResult.newEnd,
    };
}


class MockDocument {
    /**
     * @param {string} text
     */
    constructor(text) {
        this.text = text;
        this.lines = text.split('\n');
    }
    get lineCount() { return this.lines.length; }

    /**
     * @param {number } line
     */
    lineAt(line) { return { text: this.lines[line] || '' }; }
    /**
     * @param {{ start: any; end: any; }} selection
     */
    getText(selection) {
        if (!selection) return this.text;
        const start = this.offsetAt(selection.start);
        const end = this.offsetAt(selection.end);
        return this.text.slice(start, end);
    }
    /**
     * @param {import("../utils/yaml-inline/yaml-inline.types.ts").Position} position
     */
    offsetAt(position) {
        let offset = 0;
        for (let i = 0; i < position.line; i++) {
            offset += this.lines[i].length + 1;
        }
        return offset + position.character;
    }
    /**
     * @param {number} offset
     */
    positionAt(offset) {
        let remaining = offset;
        for (let i = 0; i < this.lines.length; i++) {
            if (remaining <= this.lines[i].length) {
                return { line: i, character: remaining };
            }
            remaining -= this.lines[i].length + 1;
        }
        return { line: this.lines.length - 1, character: this.lines[this.lines.length - 1].length };
    }
}

module.exports = { run };