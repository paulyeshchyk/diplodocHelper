// src/plugins/decorators/FrontmatterScanner.js

'use strict';


/**
 * Scans Markdown frontmatter.
 *
 * This class has no VS Code dependencies.
 * It receives source text and returns a list of errors.
 */
class FrontmatterScanner {
  /**
   * @param {FrontmatterConfig} config
   */
  constructor(config) {
    this.config = config;
  }

  /**
   * Scans source text for frontmatter errors.
   *
   * @param {string} text
   * @returns {FrontmatterError[]}
   */
  scan(text) {
    /**
     * @type {FrontmatterError[]}
     */
    const errors = [];

    const match = /^---[ \t]*(?:\r\n|\n|\r)([\s\S]*?)(?:\r\n|\n|\r)---[ \t]*(?:\r\n|\n|\r|$)/.exec(text);

    if (!match) {
      return errors;
    }

    const content = match[1];
    const contentOffset = match.index + match[0].indexOf(content);

    // Match non-empty lines while preserving their original offsets.
    for (const lineMatch of content.matchAll(/[^\r\n]+/g)) {
      const line = lineMatch[0];
      const lineOffset = contentOffset + lineMatch.index;

      const fieldMatch = /^([a-zA-Z][\w-]*):[ \t]*(.*)$/.exec(line);

      if (!fieldMatch) {
        continue;
      }

      const field = fieldMatch[1];
      const value = fieldMatch[2];
      const config = this.config[field];

      if (!config?.multiple || !value) {
        continue;
      }

      const valueOffset = lineOffset + fieldMatch[0].length - value.length;

      this.scanMultipleValues({
        errors,
        field,
        value,
        offset: valueOffset,
        config,
      });
    }

    return errors;
  }

  /**
   * Checks multiple values for duplicates.
   *
   * @param {Object} options
   * @param {FrontmatterError[]} options.errors
   * @param {string} options.field
   * @param {string} options.value
   * @param {number} options.offset
   * @param {FrontmatterFieldConfig} options.config
   * @returns {void}
   */
  scanMultipleValues({ errors, field, value, offset, config }) {
    const separator = config.separator ?? ',';
    const caseSensitive = config.caseSensitive ?? false;
    const seen = new Set();

    if (!separator) {
      return;
    }

    let segmentStart = 0;

    while (segmentStart <= value.length) {
      const separatorIndex = value.indexOf(separator, segmentStart);
      const segmentEnd = separatorIndex === -1
        ? value.length
        : separatorIndex;

      const raw = value.slice(segmentStart, segmentEnd);
      const item = raw.trim();

      if (item) {
        const leadingWhitespace = raw.length - raw.trimStart().length;
        const start = offset + segmentStart + leadingWhitespace;
        const end = start + item.length;

        const normalized = caseSensitive
          ? item
          : item.toLowerCase();

        if (seen.has(normalized)) {
          errors.push({
            code: 'duplicate-value',
            message: `Повторное значение "${item}" в поле "${field}"`,
            field,
            value: item,
            start,
            end,
            severity: 'warning',
          });
        } else {
          seen.add(normalized);
        }
      }

      if (separatorIndex === -1) {
        break;
      }

      segmentStart = separatorIndex + separator.length;
    }
  }
}

module.exports = { FrontmatterScanner };