// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const DEFAULT_CONFIG_NAME = 'mdcopier.config.yaml';

/**
 * Корень путей (baseDir):
 * 1) explicit config.baseDir (относительно каталога mdcopier.config.yaml)
 * 2) opts.docsProjectRoot
 * 3) родитель каталога config/, если конфиг лежит в …/config/mdcopier.config.yaml
 *    (типично: docs/config/mdcopier.config.yaml → base = docs/)
 * 4) каталог самого конфига
 *
 * Итог: destination `docs/ru/...` от base `…/docs` → `…/docs/docs/ru/...`
 *
 * @param {string} configDir dirname(configPath)
 * @param {string | undefined} baseDirFromYaml
 * @param {Record<string, unknown>} opts
 */
function resolveBaseDir(configDir, baseDirFromYaml, opts) {
  if (baseDirFromYaml != null && String(baseDirFromYaml).trim()) {
    return path.resolve(configDir, String(baseDirFromYaml).trim());
  }
  if (typeof opts.docsProjectRoot === 'string' && opts.docsProjectRoot.trim()) {
    return path.resolve(String(opts.docsProjectRoot).trim());
  }
  // docs/config/mdcopier.config.yaml → base = docs/
  if (path.basename(configDir).toLowerCase() === 'config') {
    return path.dirname(configDir);
  }
  return configDir;
}

/**
 * Ищет конфиг:
 * 1) opts.config
 * 2) cwd / mdcopier.config.yaml
 * 3) cwd / config / mdcopier.config.yaml
 * 4) docsProjectRoot / config / …
 * 5) docsDir / ../config / …
 *
 * @param {Record<string, unknown>} opts
 * @returns {string | null}
 */
function resolveConfigPath(opts) {
  const options = opts || {};
  if (typeof options.config === 'string' && options.config.trim()) {
    return path.resolve(String(options.config).trim());
  }

  const candidates = [];
  const cwd = process.cwd();
  candidates.push(path.resolve(cwd, DEFAULT_CONFIG_NAME));
  candidates.push(path.resolve(cwd, 'config', DEFAULT_CONFIG_NAME));

  if (typeof options.docsProjectRoot === 'string' && options.docsProjectRoot.trim()) {
    const root = path.resolve(options.docsProjectRoot);
    candidates.push(path.join(root, DEFAULT_CONFIG_NAME));
    candidates.push(path.join(root, 'config', DEFAULT_CONFIG_NAME));
  }
  if (typeof options.docsDir === 'string' && options.docsDir.trim()) {
    const docsDir = path.resolve(options.docsDir);
    // docsDir = …/docs/docs → parent = …/docs
    candidates.push(path.join(docsDir, '..', DEFAULT_CONFIG_NAME));
    candidates.push(path.join(docsDir, '..', 'config', DEFAULT_CONFIG_NAME));
    candidates.push(path.join(docsDir, 'config', DEFAULT_CONFIG_NAME));
  }

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * @param {string} configPath abs
 * @param {Record<string, unknown>} [opts]
 * @returns {{ config: import('./mdcopier.types.ts').MdcopierConfig, configDir: string }}
 */
function loadConfig(configPath, opts) {
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = yaml.load(raw);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`mdcopier: конфиг пуст или не объект: ${configPath}`);
  }
  if (!Array.isArray(parsed.groups)) {
    throw new Error(`mdcopier: в конфиге нет groups[]: ${configPath}`);
  }

  const configDir = path.dirname(configPath);
  const baseDir = resolveBaseDir(configDir, parsed.baseDir, opts || {});

  /** @type {import('./mdcopier.types.ts').MdcopierConfig} */
  const config = {
    baseDir,
    wipeDestination: Boolean(parsed.wipeDestination),
    toc: parsed.toc
      ? {
        path: String(parsed.toc.path || ''),
        title: parsed.toc.title != null ? String(parsed.toc.title) : undefined,
        titleFields: Array.isArray(parsed.toc.titleFields)
          ? parsed.toc.titleFields.map(String)
          : undefined,
        writeModuleToc:
          parsed.toc.writeModuleToc === undefined
            ? true
            : Boolean(parsed.toc.writeModuleToc),
        updateName: Boolean(parsed.toc.updateName),
      }
      : undefined,
    groups: parsed.groups.map((g, gi) => {
      if (!g || typeof g !== 'object') {
        throw new Error(`mdcopier: groups[${gi}] не объект`);
      }
      const items = Array.isArray(g.items) ? g.items : [];
      return {
        title: String(g.title || `Group ${gi + 1}`),
        items: items.map((it, ii) => normalizeItem(it, gi, ii)),
      };
    }),
  };

  return { config, configDir };
}

/**
 * @param {any} it
 * @param {number} gi
 * @param {number} ii
 */
function normalizeItem(it, gi, ii) {
  if (!it || typeof it !== 'object') {
    throw new Error(`mdcopier: groups[${gi}].items[${ii}] не объект`);
  }
  const dest = it.destination != null ? String(it.destination).trim() : '';
  if (!dest) {
    throw new Error(`mdcopier: groups[${gi}].items[${ii}]: destination обязателен`);
  }

  let sourceRel = '';
  const src = it.source;
  if (typeof src === 'string') {
    sourceRel = src.trim();
  } else if (src && typeof src === 'object') {
    if (src.relativePath) sourceRel = String(src.relativePath).trim();
    else if (src.uri) sourceRel = String(src.uri).trim();
  }
  if (!sourceRel) {
    throw new Error(`mdcopier: groups[${gi}].items[${ii}]: source обязателен`);
  }

  return {
    source: sourceRel,
    destination: dest,
    title: it.title != null ? String(it.title) : undefined,
  };
}

/**
 * @param {string} source
 * @param {string} baseDir
 * @returns {{ abs: string | null, kind: 'path' | 'uri' | 'missing' }}
 */
function resolveSourcePath(source, baseDir) {
  if (/^file:\/\//i.test(source) || /^[a-z][a-z0-9+.-]*:/i.test(source)) {
    return { abs: null, kind: 'uri' };
  }
  const abs = path.resolve(baseDir, source);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    return { abs, kind: 'missing' };
  }
  return { abs, kind: 'path' };
}

module.exports = {
  DEFAULT_CONFIG_NAME,
  resolveConfigPath,
  resolveBaseDir,
  loadConfig,
  resolveSourcePath,
  normalizeItem,
};
