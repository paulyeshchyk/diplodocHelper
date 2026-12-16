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
  /** Поля, куда техпис может ставить сноски (status/date — запрещены). */
  allowedFootnoteFields: ['code', 'type', 'title', 'description'],
  fields: [
    { name: 'code', key: true, style: 'inline', sanitize: Sanitizer.stripTags },
    { name: 'type', style: 'inline', sanitize: Sanitizer.stripTags },
    { name: 'title', primary: true, style: 'multiline', sanitize: Sanitizer.sanitizeHtml },
    { name: 'date', style: 'inline', sanitize: Sanitizer.stripTags },
    { name: 'status', style: 'inline', sanitize: Sanitizer.stripTags },
    { name: 'description', style: 'multiline', sanitize: Sanitizer.sanitizeHtml },
  ],
};