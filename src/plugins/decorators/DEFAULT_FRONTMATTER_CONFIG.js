// src/plugins/decorators/DEFAULT_FRONTMATTER_CONFIG.js

'use strict';
/**
 * Default configuration.
 *
 * In production, the configuration will be loaded externally
 * and passed to FrontmatterFormatDecorator.
 *
 * @type {FrontmatterConfig}
 */
const DEFAULT_FRONTMATTER_CONFIG = {
  context: {
    multiple: true,
    separator: ',',
  },
  arm: {
    multiple: false,
  },
  actor: {
    multiple: false,
  },
  doctype: {
    multiple: false,
  },
  specialization: {
    multiple: false,
  },
  layer: {
    multiple: false,
  },
  family: {
    multiple: false,
  },
  capability: {
    multiple: false,
  },
};

module.exports = { DEFAULT_FRONTMATTER_CONFIG };