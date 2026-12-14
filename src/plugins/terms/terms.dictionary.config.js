'use strict';
const { Sanitizer } = require('../utils/sanitize');

module.exports = {
  name: 'term',
  fileName: 'terms.yaml',
  pathsYaml: 'terms.paths.yaml',
  fallback: {
    ru: 'Дополнительнаяинформация/Терминыиопределения',
    en: 'Additional information/Terms and definitions',
  },
  fields: [
    {
      name: 'term', key: true, style: 'inline',
      sanitize: Sanitizer.stripTags
    },
    {
      name: 'definition', primary: true, style: 'multiline', arrayField: 'footNotes',
      sanitize: Sanitizer.sanitizeHtml
    },
    {
      name: 'category', style: 'inline',
      sanitize: Sanitizer.stripTags
    },
    {
      name: 'description', style: 'multiline', arrayField: 'descriptionFootNotes',
      sanitize: Sanitizer.sanitizeHtml
    },
  ],
};