'use strict';
const { Sanitizer } = require('../utils/sanitize');

module.exports = {
  name: 'gost',
  fileName: 'gosts.yaml',
  pathsYaml: 'gosts.paths.yaml',
  fallback: {
    ru: 'Дополнительнаяинформация/ГОСТы',
    en: 'Additional information/Standards',
  },
  fields: [
    // ⬇️ code допускает сноски: `code: '…[^1]'` + `codeFootNotes: [...]`
    {
      name: 'code', key: true, style: 'inline', arrayField: 'codeFootNotes',
      sanitize: Sanitizer.stripTags
    },
    {
      name: 'type', style: 'inline',
      sanitize: Sanitizer.stripTags
    },
    {
      name: 'title', primary: true, style: 'multiline',
      sanitize: Sanitizer.sanitizeHtml
    },
    {
      name: 'date', style: 'inline',
      sanitize: Sanitizer.stripTags
    },
    {
      name: 'status', style: 'inline',
      sanitize: Sanitizer.stripTags
    },
    {
      name: 'description', style: 'multiline', arrayField: 'descriptionFootNotes',
      sanitize: Sanitizer.sanitizeHtml
    },
  ],
};