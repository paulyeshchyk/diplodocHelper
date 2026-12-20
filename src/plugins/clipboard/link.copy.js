// src/plugins/clipboard/link.copy.js

// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { IndexMdFileRead } = require('../utils/md.index.file');
const { resolveModuleUi } = require('../utils/module-ui.js');

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|svg|webp)$/i;

/**
 * @param {string} fsPath
 */
function buildTitle(fsPath) {
    const stats = fs.statSync(fsPath);
    if (stats.isDirectory()) {
        const section = IndexMdFileRead(fsPath);
        return (section && section.pureTitle) || path.basename(fsPath);
    }
    return path.basename(fsPath);
}

/**
 * @param {string} fsPath
 */
function buildClipboardData(fsPath) {
    return {
        sourceLinkName: buildTitle(fsPath),
        sourceLinkPath: fsPath,
        isImage: IMAGE_EXT_RE.test(fsPath),
    };
}

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;

    if (!uri || !uri.fsPath) {
        throw new Error('link.copy: uri is required');
    }

    const fsPath = uri.fsPath;
    if (!fs.existsSync(fsPath)) {
        throw new Error(`link.copy: path does not exist: ${fsPath}`);
    }

    const data = buildClipboardData(fsPath);
    const json = JSON.stringify(data);

    await ui.writeClipboard(json);
    ui.info(translate(nls_ts.plugin.link.copy.info.success, data.sourceLinkName));
}

module.exports = { run, buildClipboardData, buildTitle };