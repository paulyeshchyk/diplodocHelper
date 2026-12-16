// @ts-nocheck
'use strict';
const { getOutputDir, getOutputUrl, getLanguages, inferLang } = require('../utils/dict.paths.js');
const CFG = require('./gosts.dictionary.config.js');
const __pluginDir = __dirname;

module.exports = {
    getGostOutputDir: (langDir, lang) => getOutputDir(CFG, __pluginDir, langDir, lang),
    getGostOutputUrl: (lang) => getOutputUrl(CFG, __pluginDir, lang),
    getGostLanguages: () => getLanguages(CFG, __pluginDir),
    inferLang,
};