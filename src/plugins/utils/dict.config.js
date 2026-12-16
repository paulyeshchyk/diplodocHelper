// @ts-nocheck
// src/plugins/utils/dict.config.js
'use strict';

/**
 * @typedef {Object} DictFieldConfig
 * @property {string} name
 * @property {boolean} [key]           ключ идентичности записи
 * @property {boolean} [primary]       основное текстовое поле
 * @property {string}  [arrayField]    куда писать массив footnotes
 * @property {'multiline'|'inline'} [style]
 * @property {(raw: any) => string} [sanitize]
 */

/**
 * @typedef {Object} DictConfig
 * @property {string} name
 * @property {string} fileName
 * @property {string} pathsYaml
 * @property {Record<string,string>} fallback
 * @property {DictFieldConfig[]} fields
 * @property {DictFieldConfig[]} allowedFootnoteFields
 */

/** @param {DictConfig} cfg @param {string} name */
function fieldByName(cfg, name) {
  return cfg.fields.find(f => f.name === name) || null;
}

/** @param {DictConfig} cfg */
function keyField(cfg) {
  return cfg.fields.find(f => f.key) || null;
}

/** @param {DictConfig} cfg */
function primaryField(cfg) {
  return cfg.fields.find(f => f.primary) || null;
}

/** Поля, в которые разрешено вводить `[^N]`. 
 * @param {DictConfig} cfg 
 * */
function footnoteFields(cfg) {
  if (Array.isArray(cfg.allowedFootnoteFields)) {
    return cfg.allowedFootnoteFields
      .map(name => cfg.fields.find(f => f.name === name))
      .filter(Boolean);
  }
  return cfg.fields.filter(f => typeof f.arrayField === 'string' && f.arrayField.length > 0);
}

/**
 * Выбор поля для новой сноски.
 * Приоритет: preferredField → primary с arrayField → первый с arrayField.
 * @param {DictConfig} cfg
 * @param {string} [preferredField]
 * @returns {DictFieldConfig|null}
 */
function resolveFootnoteField(cfg, preferredField) {
  const allowed = footnoteFields(cfg);
  if (preferredField) {
    const found = allowed.find(f => f.name === preferredField);
    if (found) return found;
  }
  const primary = allowed.find(f => f.primary);
  return primary || allowed[0] || null;
}

/** Метаданные для dictionary.serializer. @param {DictConfig} cfg */
function serializerConfig(cfg) {
  const k = keyField(cfg);
  const d = primaryField(cfg);
  return { keyField: k ? k.name : 'abbr', defField: d ? d.name : 'full' };
}

module.exports = {
  fieldByName, keyField, primaryField,
  footnoteFields, resolveFootnoteField, serializerConfig,
};