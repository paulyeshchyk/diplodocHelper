// @ts-nocheck
'use strict';
const { getOutputDir, getOutputUrl, getLanguages, inferLang } = require('../utils/dict.paths.js');
const CFG = require('./abbrs.dictionary.config.js');
const __pluginDir = __dirname;

module.exports = {
    getAbbrOutputDir: (langDir, lang) => getOutputDir(CFG, __pluginDir, langDir, lang),
    getAbbrOutputUrl: (lang) => getOutputUrl(CFG, __pluginDir, lang),
    getAbbrLanguages: () => getLanguages(CFG, __pluginDir),
    inferLang,
};