// src/utils/dict.paths.js
'use strict';
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const cache = new Map();

/**
 * @param {string} pluginDir
 * @param {string} yamlName
 */
function findPathsFile(pluginDir, yamlName) {
  const candidates = [
    path.join(pluginDir, yamlName),
    path.join(pluginDir, '..', '..', 'src', 'plugins', path.basename(pluginDir), yamlName),
    path.join(process.cwd(), 'src', 'plugins', path.basename(pluginDir), yamlName),
  ];
  return candidates.find(p => fs.existsSync(p)) || candidates[0];
}

/**
 * @param {string} value
 */
function normalizeSubdir(value) {
  return String(value).trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

/**
 * @param {import('./dict.config.js').DictConfig} cfg
 * @param {string} pluginDir — `__dirname` плагина
 * @returns {Record<string,string>}
 */
function loadPaths(cfg, pluginDir) {
  const key = cfg.name;
  if (cache.has(key)) return cache.get(key);

  const file = findPathsFile(pluginDir, cfg.pathsYaml);
  if (!fs.existsSync(file)) {
    console.warn(`[${cfg.name}] ${file} не найден — использую встроенные пути.`);
    cache.set(key, { ...cfg.fallback });
    return cache.get(key);
  }
  try {
    const raw = yaml.load(fs.readFileSync(file, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('ожидался объект { lang: path }');
    }

    /** @type Record<string,string> */
    const result = {};
    for (const [lang, subdir] of Object.entries(raw)) {
      if (typeof subdir !== 'string' || !subdir.trim()) {
        console.warn(`[${cfg.name}] ${file}: пропущен язык "${lang}" (пустой путь).`);
        continue;
      }
      result[lang] = normalizeSubdir(subdir);
    }

    if (Object.keys(result).length === 0) throw new Error('ни одной валидной записи');
    cache.set(key, result);
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[${cfg.name}] Ошибка чтения ${file}: ${msg} — использую встроенные пути.`);
    cache.set(key, { ...cfg.fallback });
    return cache.get(key);
  }
}

/**
 * @param {string} langDir
 */
function inferLang(langDir) {
  return path.basename(path.resolve(langDir));
}

/**
 * @param {import('./dict.config.js').DictConfig} cfg
 * @param {string} pluginDir
 * @param {string | number} lang
 */
function getSubdir(cfg, pluginDir, lang) {
  const paths = loadPaths(cfg, pluginDir);
  if (!paths[lang]) {
    throw new Error(
      `[${cfg.name}] В ${cfg.pathsYaml} нет пути для языка "${lang}". ` +
      `Добавьте строку "${lang}: <путь>". Сейчас есть: ${Object.keys(paths).join(', ')}.`
    );
  }
  return paths[lang];
}

/**
 * @param {import("./dict.config.js").DictConfig} cfg
 * @param {string} pluginDir
 * @param {string} langDir
 * @param {string | undefined} [lang]
 */
function getOutputDir(cfg, pluginDir, langDir, lang) {
  return path.join(langDir, getSubdir(cfg, pluginDir, lang || inferLang(langDir)));
}

/**
 * @param {import("./dict.config.js").DictConfig} cfg
 * @param {string} pluginDir
 * @param {string | number} lang
 */
function getOutputUrl(cfg, pluginDir, lang) {
  return `/${lang}/${getSubdir(cfg, pluginDir, lang)}/`;
}

/**
 * @param {import("./dict.config.js").DictConfig} cfg
 * @param {string} pluginDir
 */
function getLanguages(cfg, pluginDir) {
  return Object.keys(loadPaths(cfg, pluginDir));
}

/** Только для тестов. */
function _resetCache() { cache.clear(); }

module.exports = {
  loadPaths, getSubdir, getOutputDir, getOutputUrl, getLanguages,
  inferLang, _resetCache,
};