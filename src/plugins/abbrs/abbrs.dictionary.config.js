'use strict';
const { Sanitizer } = require('../utils/sanitize');

module.exports = {
  name: 'abbr',
  fileName: 'abbreviations.yaml',
  pathsYaml: 'abbrs.paths.yaml',
  fallback: {
    ru: 'Дополнительнаяинформация/Списоксокращений',
    en: 'Additional information/List of abbreviations',
  },
  fields: [
    {
      name: 'abbr', key: true, style: 'inline',
      sanitize: Sanitizer.stripTags
    },
    {
      name: 'full', primary: true, style: 'multiline', arrayField: 'footNotes',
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