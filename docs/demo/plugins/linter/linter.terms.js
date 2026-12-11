// @ts-nocheck
'use strict';
const path = require('path');
const fs = require('fs');
const { nls_ts, translate } = require('../../nls_ts.js');
const { lintTerms } = require('../terms/terms.linter.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

function resolveDocsRoot(uri) {
    if (uri && uri.fsPath && fs.existsSync(uri.fsPath)) {
        const stat = fs.statSync(uri.fsPath);
        let current = stat.isDirectory() ? uri.fsPath : path.dirname(uri.fsPath);
        while (current && current !== path.parse(current).root) {
            if (path.basename(current).toLowerCase() === 'docs') return current;
            const parent = path.dirname(current);
            if (parent === current) break;
            current = parent;
        }
    }
    return null;
}

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;
    const workspaceFolders = options.workspaceFolders;

    let docsRoot = resolveDocsRoot(uri);
    if (!docsRoot && workspaceFolders && workspaceFolders.length > 0) {
        const projectRoot = workspaceFolders[0].uri.fsPath;
        const candidate = path.join(projectRoot, 'docs');
        if (fs.existsSync(candidate)) docsRoot = candidate;
    }

    if (!docsRoot) {
        throw new Error(translate(nls_ts.plugin.linter.terms.error.noDocsRoot));
    }

    const issues = lintTerms(docsRoot);

    if (issues.length === 0) {
        ui.info(translate(nls_ts.plugin.linter.terms.info.clean));
        return;
    }

    const projectRoot = path.dirname(docsRoot);
    const summary = issues
        .map(issue => `${issue.term} — ${path.relative(projectRoot, issue.filePath)}:${issue.line + 1}`)
        .join('\n');

    ui.warn(translate(nls_ts.plugin.linter.terms.pick.placeholder, issues.length) + '\n' + summary);
}

module.exports = { run };