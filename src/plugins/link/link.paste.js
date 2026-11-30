// @ts-nocheck
'use strict';
const path = require('path');
const fs = require('fs').promises;
const { nls_ts, translate } = require('../../nls_ts.js');
const { buildImageLink } = require('../utils/md.links.figure.js');
const { Link_Build_Path } = require('../utils/link/Link_Build_Path.ts');
const { Link_Format_Markdown } = require('../utils/link/Link_Format_Markdown.ts');
const { extractAnchorsFromMdFile } = require('../utils/link.utils.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

const INDEX_MD = 'index.md';

/**
 * @param {string} clipboardText
 */
function parseClipboardLink(clipboardText) {
    try {
        return JSON.parse(clipboardText);
    } catch {
        return null;
    }
}

/**
 * @param {string} targetFilePath
 * @param {boolean} isDirectory
 */
function getTargetMdFile(targetFilePath, isDirectory) {
    if (isDirectory) {
        return path.join(targetFilePath, INDEX_MD);
    }
    if (targetFilePath.endsWith('.md')) {
        return targetFilePath;
    }
    return null;
}

/**
 * @param {string} clipboardText
 * @param {string} sourceFilePath
 * @param {string} workspaceRoot
 * @param {boolean} shouldRenderAsHtml
 * @param {any} overrideLinkName
 * @param {(arg0: import("../utils/link/Link_Read_Anchors.ts").AnchorItem[]) => any} promptAnchorFn
 */
async function convertDocumentPathToLink(
    clipboardText,
    sourceFilePath,
    workspaceRoot,
    shouldRenderAsHtml,
    overrideLinkName,
    promptAnchorFn
) {
    const data = parseClipboardLink(clipboardText);
    if (data === null || !data.sourceLinkPath || !data.sourceLinkName) {
        throw new Error(translate('plugin.link.paste.error.emptybuffer'));
    }

    const linkName = overrideLinkName ?? data.sourceLinkName;
    const targetFilePath = data.sourceLinkPath;

    if (!workspaceRoot) {
        throw new Error(translate('plugin.link.paste.error.outsideProject', targetFilePath));
    }

    const docsDirName = 'docs';
    try {
        Link_Build_Path.assertInsideDocs(workspaceRoot, targetFilePath, docsDirName);
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(translate('plugin.link.paste.error.outsideProject', targetFilePath));
    }

    const ext = path.extname(targetFilePath).toLowerCase();
    let isDirectory = false;
    let isImage = false;
    try {
        const stat = await fs.stat(targetFilePath);
        isDirectory = stat.isDirectory();
        if (!isDirectory) isImage = ext !== '.md';
    } catch {
        if (!ext) isDirectory = true;
    }

    let mdPath;
    if (shouldRenderAsHtml) {
        mdPath = Link_Build_Path.buildAbsolute(workspaceRoot, targetFilePath, isDirectory, docsDirName);
    } else {
        mdPath = Link_Build_Path.buildRelative(sourceFilePath, targetFilePath, isDirectory);
    }

    if (!isImage) {
        const targetMdFile = getTargetMdFile(targetFilePath, isDirectory);
        if (targetMdFile && typeof promptAnchorFn === 'function') {
            const anchors = await extractAnchorsFromMdFile(targetMdFile);
            if (anchors.length > 0) {
                const selectedAnchor = await promptAnchorFn(anchors);
                if (selectedAnchor) mdPath += `#${selectedAnchor}`;
            }
        }
    }

    if (isImage) {
        return shouldRenderAsHtml
            ? Link_Format_Markdown.format(linkName, mdPath, true, true)
            : buildImageLink(linkName, mdPath);
    }

    return Link_Format_Markdown.format(linkName, mdPath, false, shouldRenderAsHtml);
}

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const clipboardText = options.clipboardText;
    const sourceFilePath = options.sourceFilePath;
    const workspaceRoot = options.workspaceRoot;
    const shouldRenderAsHtml = options.shouldRenderAsHtml || false;
    const overrideLinkName = options.overrideLinkName || null;
    const promptAnchorFn = options.promptAnchor || null;

    if (!clipboardText) {
        throw new Error('link.paste: clipboardText is required');
    }
    if (!sourceFilePath) {
        throw new Error('link.paste: sourceFilePath is required');
    }
    if (!workspaceRoot) {
        throw new Error('link.paste: workspaceRoot is required');
    }

    const linkText = await convertDocumentPathToLink(
        clipboardText,
        sourceFilePath,
        workspaceRoot,
        shouldRenderAsHtml,
        overrideLinkName,
        promptAnchorFn
    );

    return linkText;
}

module.exports = { run, parseClipboardLink, convertDocumentPathToLink };