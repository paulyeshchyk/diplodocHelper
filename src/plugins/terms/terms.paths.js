// @ts-nocheck
'use strict';
const { getOutputDir, getOutputUrl, getLanguages, inferLang } = require('../utils/dict.paths.js');
const CFG = require('./terms.dictionary.config.js');
const __pluginDir = __dirname;

module.exports = {
    getTermOutputDir: (langDir, lang) => getOutputDir(CFG, __pluginDir, langDir, lang),
    getTermOutputUrl: (lang) => getOutputUrl(CFG, __pluginDir, lang),
    getTermLanguages: () => getLanguages(CFG, __pluginDir),
    inferLang,
};