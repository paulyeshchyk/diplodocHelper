// src/plugins/mdcopier/mdcopier.js

// @ts-nocheck
'use strict';

const path = require('path');
const { resolveConfigPath, loadConfig, resolveSourcePath } = require('./mdcopier.config.js');
const { copyItems } = require('./mdcopier.copy.js');
const { writeToc } = require('./mdcopier.toc.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

/**
 * @param {Record<string, unknown>} opts
 * @returns {Promise<import('./mdcopier.types.ts').MdcopierRunResult>}
 */
async function run(opts) {
  const options = opts || {};
  const ui = resolveModuleUi(options);
  const dryRun = Boolean(options.dryRun);

  const configPath = resolveConfigPath(options);
  if (!configPath) {
    ui.warn(
      '[mdcopier] конфиг не найден (ожидался mdcopier.config.yaml / config/mdcopier.config.yaml ' +
      'или --config). Модуль пропущен.',
    );
    return { copied: [], includesCopied: [], missing: [] };
  }

  const { config, configDir } = loadConfig(configPath, options);
  const baseDir = config.baseDir;

  ui.info(`[mdcopier] config=${configPath}`);
  ui.info(`[mdcopier] configDir=${configDir}`);
  ui.info(`[mdcopier] baseDir=${baseDir}${dryRun ? ' (dryRun)' : ''}`);

  /** @type {import('./mdcopier.types.ts').ResolvedItem[]} */
  const resolved = [];
  /** @type {string[]} */
  const missing = [];

  for (const group of config.groups) {
    for (const item of group.items) {
      const { abs, kind } = resolveSourcePath(item.source, baseDir);

      if (kind === 'uri') {
        ui.warn(`[mdcopier] source uri пока не поддерживается: ${item.source}`);
        missing.push(String(item.source));
        continue;
      }

      if (kind === 'missing' || !abs) {
        ui.warn(`[mdcopier] файл не найден: ${item.source} → ${abs || '?'}`);
        missing.push(abs || String(item.source));
        continue;
      }

      const destinationAbs = path.resolve(baseDir, item.destination);
      const destinationRel = path
        .relative(baseDir, destinationAbs)
        .replace(/\\/g, '/');

      resolved.push({
        groupTitle: group.title,
        sourceAbs: abs,
        destinationAbs,
        destinationRel,
        title: item.title,
      });
    }
  }

  if (resolved.length === 0) {
    ui.warn('[mdcopier] нечего копировать (все source отсутствуют или пустой groups).');
    return { copied: [], includesCopied: [], missing };
  }

  // ── Фаза 2: копирование + YFM includes ──
  const copyResult = copyItems({
    resolved,
    wipeDestination: config.wipeDestination,
    dryRun,
    ui,
  });
  missing.push(...copyResult.missing);

  ui.info(
    `[mdcopier] copy: files=${copyResult.copied.length}, ` +
    `includes=${copyResult.includesCopied.length}, missing=${missing.length}`,
  );

  // ── Фаза 3: toc.yaml (merge / create) ──
  let tocMeta = { tocPath: undefined, added: 0, updated: 0 };
  if (config.toc && config.toc.path) {
    tocMeta = writeToc({
      tocPathRel: config.toc.path,
      tocTitle: config.toc.title || 'Registry',
      titleFields: config.toc.titleFields,
      writeModuleToc: config.toc.writeModuleToc !== false,
      updateName: Boolean(config.toc.updateName),
      resolved,
      baseDir,
      dryRun,
      ui,
    });
  } else {
    ui.warn('[mdcopier] toc.path не задан — toc.yaml не будет создан');
  }

  return {
    copied: copyResult.copied,
    includesCopied: copyResult.includesCopied,
    missing: [...new Set(missing)],
    tocPath: tocMeta.tocPath || undefined,
    tocAdded: tocMeta.added,
    tocUpdated: tocMeta.updated,
  };
}

module.exports = { run };
