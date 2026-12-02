// src/commands/diplodoc-helper.yaml.format.js
// @ts-nocheck
'use strict';

const { nls_ts, translate } = require('../nls_ts.js');
const { yamlFormatModule } = require('../plugins/yaml/yaml.format.module.ts');
const { Yaml_Analyze_Selection, Yaml_Read_ValueRange } = require('../plugins/utils/yaml-inline/index.ts');
const { Yaml_Detect_Format } = require('../plugins/utils/yaml-inline/format-detect.ts');
const { runPersistentFormatQuickPick } = require('./format-quickpick.js');

async function ux_yaml_format_selection() {
  const impl = await yamlFormatModule.load();

  await runPersistentFormatQuickPick({
    requiredLanguageId: 'yaml',
    wrongLanguageMessage: translate(nls_ts.plugin.yaml.format.error.notYaml),

    getStates(doc, selection) {
      const analysis = Yaml_Analyze_Selection.analyze(doc, selection);
      if (!analysis.ok) {
        throw new Error(`yaml.format: ${analysis.reason}`);
      }

      const range = Yaml_Read_ValueRange.read(doc, selection, analysis.kind, analysis.owner);
      const startOff = doc.offsetAt(range.start);
      const endOff = doc.offsetAt(range.end);
      const flags = Yaml_Detect_Format.detect(doc.getText(), startOff, endOff);

      return {
        bold: { active: flags.bold },
        italic: { active: flags.italic },
        mono: { active: flags.mono },
      };
    },

    async runToggle({ text, startOffset, endOffset, formatKey }) {
      return impl.run({
        text,
        startOffset,
        endOffset,
        formatKey,
        uiMode: 'vscode',
      });
    },
  });
}

module.exports = { ux_yaml_format_selection };