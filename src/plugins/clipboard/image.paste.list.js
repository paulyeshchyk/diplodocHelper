// @ts-nocheck
'use strict';
const path = require('path');
const fs = require('fs');
const { ExtractFigures, ExtractMdLinks } = require('../utils/md.links.extract.js');
const { getRelativeLink } = require('../utils/path.extract.js');

/**
 * @param {string} dir
 * @param {string[]} results
 */
function findMdFilesSync(dir, results = []) {
    if (!fs.existsSync(dir)) return results;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory() && !entry.name.startsWith('.')) {
            findMdFilesSync(fullPath, results);
        } else if (entry.name.endsWith('.md')) {
            results.push(fullPath);
        }
    }
    return results;
}

/**
 * @param {string | undefined} caption
 */
function extractFigureNumber(caption) {
    if (!caption) return 0;
    const match = caption.match(/(?:Рисунок|Figure)\s*(\d+)/i);
    return match ? parseInt(match[1], 10) : 0;
}

/**
 * @param {string} rootDir
 */
async function collectAllImages(rootDir) {
    const mdFiles = findMdFilesSync(rootDir);
    const imageByNormalizedPath = new Map();
    /** @type {import('../model/imageitem.model.js').ImageItem[]} */
    const images = [];

    for (const filePath of mdFiles) {
        await ExtractFigures(filePath, (key, image) => {
            if (!imageByNormalizedPath.has(key)) {
                images.push(image);
                imageByNormalizedPath.set(key, image);
            }
        });
        await ExtractMdLinks(filePath, (key, image) => {
            if (!imageByNormalizedPath.has(key)) {
                images.push(image);
                imageByNormalizedPath.set(key, image);
            }
        });
    }

    images.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'figure' ? -1 : 1;
        const numA = extractFigureNumber(a.caption);
        const numB = extractFigureNumber(b.caption);
        if (numA !== numB) return numA - numB;
        return (a.caption || '').localeCompare(b.caption || '', 'ru');
    });

    return images;
}

function run(opts) {
    const { currentFilePath, selectedImage } = opts;
    if (!currentFilePath || !selectedImage) {
        throw new Error('image.paste.list: missing required options');
    }
    const relativeLink = getRelativeLink(currentFilePath, selectedImage);
    const caption = selectedImage.caption || path.basename(selectedImage.targetPath, path.extname(selectedImage.targetPath));
    const markdownLink = `![*${caption}*](${relativeLink})`;
    return { markdownLink };
}

module.exports = { run, collectAllImages };