// @ts-nocheck
'use strict';
const { slugify_latin_alphanumeric } = require('../utils/encoding.slugify.js');

function run(opts) {
    const { text, anchorId } = opts;
    if (!text || !String(text).trim()) {
        throw new Error('link.addAnchor: text is required');
    }
    if (!anchorId || !String(anchorId).trim()) {
        throw new Error('link.addAnchor: anchorId is required');
    }

    const sanitizedId = slugify_latin_alphanumeric(String(anchorId).trim());
    if (!sanitizedId) {
        throw new Error('link.addAnchor: invalid anchorId after sanitization');
    }

    return `<div id='${sanitizedId}' class='diplodocanchor'>${text}</div>`;
}

module.exports = { run };