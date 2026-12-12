// src/plugins/reindexer/reindex.config.js
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const CONFIG_FILE = '.diplodoc-helper.yaml';

/**
 * @typedef {'sequential'|'prefixed'|'none'} IndexMode
 * @typedef {'document'|'part'|'parent'} IndexScope
 * @typedef {'preserve'|'byIndex'} SortPolicy
 *
 * @typedef {Object} SectionTypeRule
 * @property {IndexMode} indexMode
 * @property {IndexScope} scope
 * @property {boolean} indexRequired
 * @property {SortPolicy} sortPolicy
 *
 * @typedef {Object} ReindexConfig
 * @property {number} version
 * @property {{ unknown:'none'|'skip', missingSectionType:'warn'|'skip'|'error',
 *              sectionTypes: Record<string, SectionTypeRule> }} reindex
 */

/** @type {ReindexConfig} */
const DEFAULT_CONFIG = {
    version: 1,
    reindex: {
        unknown: 'none',
        missingSectionType: 'warn',
        sectionTypes: {
            Part: { indexMode: 'sequential', scope: 'document', indexRequired: false, sortPolicy: 'preserve' },
            Section: { indexMode: 'sequential', scope: 'part', indexRequired: false, sortPolicy: 'preserve' },
            Chapter: { indexMode: 'sequential', scope: 'part', indexRequired: true, sortPolicy: 'preserve' },
            Page: { indexMode: 'prefixed', scope: 'parent', indexRequired: false, sortPolicy: 'byIndex' },
        },
    },
};


/**
 * Ищет .diplodoc-helper.yaml от startDir вверх по дереву.
 * @param {string} startDir
 * @returns {string|null}
 */
function findConfigFile(startDir) {
    let dir = path.resolve(startDir);
    for (let i = 0; i < 10; i++) {
        const p = path.join(dir, CONFIG_FILE);
        if (fs.existsSync(p)) return p;
        const parent = path.dirname(dir);
        if (parent === dir) break;
        dir = parent;
    }
    return null;
}

/**
 * Читает и валидирует конфиг. Возвращает DEFAULT_CONFIG при отсутствии/ошибке.
 * @param {string} rootDir
 * @param {string} [explicitPath]
 * @returns {{ config: ReindexConfig, source: string }}
 */
function loadReindexConfig(rootDir, explicitPath) {
    const filePath = explicitPath ? path.resolve(explicitPath) : findConfigFile(rootDir);
    if (!filePath || !fs.existsSync(filePath)) {
        return { config: DEFAULT_CONFIG, source: 'default' };
    }
    try {
        const raw = yaml.load(fs.readFileSync(filePath, 'utf8')) || {};
        return { config: mergeConfig(DEFAULT_CONFIG, raw), source: filePath };
    } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.warn(`⚠️  Не удалось прочитать ${filePath}: ${msg}. Используем дефолт.`);
        return { config: DEFAULT_CONFIG, source: 'default' };
    }
}

/**
 * Глубокий merge: пользовательский конфиг дополняет дефолт, а не заменяет целиком.
 * @param {ReindexConfig} base
 * @param {any} override
 * @returns {ReindexConfig}
 */
function mergeConfig(base, override) {
    const out = {
        version: override.version ?? base.version,
        reindex: {
            unknown: override.reindex?.unknown ?? base.reindex.unknown,
            missingSectionType:
                override.reindex?.missingSectionType ?? base.reindex.missingSectionType,
            sectionTypes: { ...base.reindex.sectionTypes },
        },
    };
    const ovTypes = override.reindex?.sectionTypes || {};
    for (const [name, rule] of Object.entries(ovTypes)) {
        if (!rule || typeof rule !== 'object') continue;
        out.reindex.sectionTypes[name] = {
            ...base.reindex.sectionTypes[name],
            ...rule,
        };
    }
    return out;
}

/**
 * @param {ReindexConfig} config
 * @param {string | number} sectionType
 * @returns {import('./reindex.config').SectionTypeRule}
 */
function resolveRule(config, sectionType) {
    if (!sectionType) {
        return { indexMode: 'none', scope: 'parent', indexRequired: false, sortPolicy: 'preserve' };
    }
    return config.reindex.sectionTypes[sectionType]
        ?? { indexMode: 'none', scope: 'parent', indexRequired: false, sortPolicy: 'preserve' };
}

module.exports = {
    CONFIG_FILE,
    DEFAULT_CONFIG,
    loadReindexConfig,
    findConfigFile,
    mergeConfig,
    resolveRule,
};