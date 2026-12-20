// src/plugins/clipboard/image.paste.js

// @ts-nocheck

'use strict';
const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { getImageFromClipboard } = require('../utils/clipboard.image');
const { buildFigure, buildFigureId } = require('../utils/md.links.figure.js');
const { slugify_latin_alphanumeric } = require('../utils/encoding.slugify.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;
    const fileName = options.fileName;

    if (!uri || !uri.fsPath) {
        throw new Error('image.paste: uri is required');
    }
    if (!fileName || !String(fileName).trim()) {
        throw new Error('image.paste: fileName is required');
    }

    const fsPath = uri.fsPath;
    const clipboardImage = await getImageFromClipboard();
    if (!clipboardImage) {
        ui.warn(translate(nls_ts.paste.image.warning.emptybuffer));
        return null;
    }

    const mdDir = path.dirname(fsPath);
    const imagesDir = path.join(mdDir, 'images');
    if (!fs.existsSync(imagesDir)) {
        fs.mkdirSync(imagesDir, { recursive: true });
    }

    const cleanName = slugify_latin_alphanumeric(fileName);
    if (!cleanName) {
        throw new Error(translate(nls_ts.screenshot.name.error.wrongcharacters));
    }

    const fileNameWithExt = `${cleanName}.png`;
    const imagePath = path.join(imagesDir, fileNameWithExt);

    if (fs.existsSync(imagePath)) {
        throw new Error(translate(nls_ts.screenshot.error.alreadyexists.async));
    }

    fs.writeFileSync(imagePath, clipboardImage);

    let relativePath = path.relative(mdDir, imagePath).replace(/\\/g, '/');
    if (!relativePath.startsWith('.')) {
        relativePath = './' + relativePath;
    }

    const altText = String(fileName).trim();
    const customId = buildFigureId(cleanName);
    const figureBlock = buildFigure(relativePath, altText, customId);

    ui.info(translate(nls_ts.screenshot.saved.info, fileNameWithExt));

    return {
        imagePath,
        relativePath,
        figureBlock,
        fileName: fileNameWithExt,
        cleanName,
    };
}

module.exports = { run };