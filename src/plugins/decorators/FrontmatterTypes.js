// src/plugins/decorators/FrontmatterTypes.js
/**
 * @typedef {Object} FrontmatterError
 * @property {string} code
 * @property {string} message
 * @property {string} field
 * @property {string} value
 * @property {number} start Absolute start offset in source text.
 * @property {number} end Absolute end offset in source text.
 * @property {'warning'|'error'|'information'|'hint'} severity
 */

/**
 * @typedef {Object} FrontmatterFieldConfig
 * @property {boolean} multiple
 * @property {string} [separator]
 * @property {boolean} [caseSensitive]
 */


/**
 * @typedef {Object<string, FrontmatterFieldConfig>} FrontmatterConfig
 */

