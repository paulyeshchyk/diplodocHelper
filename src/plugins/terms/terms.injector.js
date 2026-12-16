// @ts-nocheck
const fs = require("fs");
const path = require("path");
const { loadTermDictionary } = require("./terms.dictionary");
const { renderTemplate } = require("./terms.template.js");
const TERM_CONFIG = require("./terms.config.js");
const { getTermOutputUrl, getTermLanguages } = require("./terms.paths");
const { InlineAnnotation_Mask } = require("../utils/inline-annotation/InlineAnnotation_Mask.ts");
const { InlineAnnotation_Make_AnchorId } = require("../utils/inline-annotation/InlineAnnotation_Make_AnchorId.ts");
const { Html_Escape_Text } = require("../utils/html/Html_Escape_Text.ts");
const { Html_Escape_JsonString } = require("../utils/html/Html_Escape_JsonString.ts");
const { runPostPhase } = require('../utils/inline-annotation/InlineAnnotation_Injector_Base.ts');

const maskCodeBlocks = InlineAnnotation_Mask.maskCodeBlocks;
const termAnchorId = (/** @type {string} */ s) => InlineAnnotation_Make_AnchorId.makeAnchorId("term", s);
const termOccurrenceId = (/** @type {string} */ s, /** @type {string | number} */ n) => InlineAnnotation_Make_AnchorId.makeOccurrenceId("term", s, n);
const escapeHtml = Html_Escape_Text.escape;
const jsonEscapeHtmlForDiplodoc = Html_Escape_JsonString.escape;

/**
 * Убирает маркеры сносок `[^N]` из текста, который попадёт в tooltip.
 * @param {any} text
 */
function stripFootnoteMarkers(text) {
  return String(text || "").replace(/\[\^\d+\]/g, "");
}

/**
 * @param {string} html
 * @param {any} matchIndex
 */
function isInsideAnchor(html, matchIndex) {
  const before = html.substring(0, matchIndex);
  return before.lastIndexOf("<a ") > before.lastIndexOf("</a>");
}

/**
 * @param {string} attrs
 */
function extractDataTerm(attrs, jsonEscaped = false) {
  const re = jsonEscaped
    ? /\bdata-term\s*=\s*\\"([^\\"]*)\\"/i
    : /\bdata-term\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
  const m = attrs.match(re);
  if (!m) return "";
  const raw = m[1] !== undefined ? m[1] : m[2];
  return (raw || "").trim();
}

/**
 * @param {{ term: any; lang: any; definition: any; description: any; attrs: any; idAttr: any; inner: any; linkHref: any; linkText: any; }} p
 */
function renderTooltipHtml(p) {
  const lang = p.lang || "ru";
  const ariaLabel = lang === "ru" ? "Определение термина" : "Term definition";

  const def = stripFootnoteMarkers(p.definition);
  const desc = p.description ? stripFootnoteMarkers(p.description) : "";

  let content = renderTemplate("tooltip.title.html", {
    TERM: escapeHtml(p.term),
    DEFINITION: def,
  });
  if (desc) {
    content += renderTemplate("tooltip.description.html", {
      DESCRIPTION: desc,
    });
  }
  if (p.linkHref) {
    content += renderTemplate("tooltip.link.html", {
      HREF: escapeHtml(p.linkHref),
      TEXT: escapeHtml(p.linkText || ""),
    });
  }

  return renderTemplate("tooltip.html", {
    ATTRS: p.attrs,
    ID_ATTR: p.idAttr,
    ARIA_LABEL: ariaLabel,
    INNER: escapeHtml(p.inner),
    CONTENT: content,
  });
}

function renderTooltipForJson(p) {
  return jsonEscapeHtmlForDiplodoc(renderTooltipHtml(p));
}

/**
 * @param {string} html
 * @param {Map<any, any>} dictionary
 * @param {string} lang
 */
function injectTermTitlesIntoHtml(html, dictionary, lang) {
  const masked = maskCodeBlocks(html);
  const linkText = lang === "ru" ? "см. Термины" : "see Terms";
  const outputUrl = getTermOutputUrl(lang);

  let replaced = 0;
  let unmatched = 0;
  const unmatchedSet = new Set();
  const occurrences = new Map();

  // ---- Ветка 1: raw HTML ----
  let result = masked.masked.replace(
    /<abbr(\b[^>]*\bclass\s*=\s*["'][^"']*\bterm\b[^"']*["'][^>]*)>([^<]+)<\/abbr>/gi,
    (match, attrs, inner, offset, full) => {
      const innerText = inner.trim();
      if (!innerText) return match;

      const dataTerm = extractDataTerm(attrs, false);
      const lookupTerm = dataTerm || innerText;

      const hasId = /\bid\s*=/.test(attrs);
      const def = dictionary.get(lookupTerm);

      if (/\btitle\s*=/.test(attrs)) {
        if (hasId) return match;
        const n = (occurrences.get(lookupTerm) || 0) + 1;
        occurrences.set(lookupTerm, n);
        return `<abbr${attrs} id="${termOccurrenceId(lookupTerm, n)}">${inner}</abbr>`;
      }

      if (!def) {
        unmatched++;
        unmatchedSet.add(lookupTerm);
        if (hasId) return match;
        const n = (occurrences.get(lookupTerm) || 0) + 1;
        occurrences.set(lookupTerm, n);
        return `<abbr${attrs} id="${termOccurrenceId(lookupTerm, n)}">${inner}</abbr>`;
      }

      replaced++;
      const n = (occurrences.get(lookupTerm) || 0) + 1;
      occurrences.set(lookupTerm, n);

      const occId = termOccurrenceId(lookupTerm, n);
      const idAttr = hasId ? "" : ` id="${occId}"`;
      const anchor = termAnchorId(lookupTerm);
      const href = `${outputUrl}#${anchor}`;
      const skipLink = isInsideAnchor(full, offset);

      return renderTooltipHtml({
        term: lookupTerm,
        lang,
        definition: def.definition,
        description: def.description,
        attrs,
        idAttr,
        inner: innerText,
        linkHref: skipLink ? undefined : href,
        linkText,
      });
    }
  );

  // ---- Ветка 2: JSON-escaped HTML ----
  result = result.replace(
    /&lt;abbr(\b[^&]*?\bclass=\\"[^\\"]*\bterm\b[^\\"]*\\"[^&]*?)&gt;([^&]+)&lt;\/abbr&gt;/gi,
    (match, attrs, inner) => {
      const innerText = inner.trim();
      if (!innerText) return match;

      const dataTerm = extractDataTerm(attrs, true);
      const lookupTerm = dataTerm || innerText;

      const hasId = /\bid\s*=/.test(attrs);
      const def = dictionary.get(lookupTerm);

      if (/\btitle\s*=/.test(attrs)) {
        if (hasId) return match;
        const n = (occurrences.get(lookupTerm) || 0) + 1;
        occurrences.set(lookupTerm, n);
        return `&lt;abbr${attrs} id=\\"${termOccurrenceId(lookupTerm, n)}\\"&gt;${inner}&lt;/abbr&gt;`;
      }

      if (!def) {
        unmatched++;
        unmatchedSet.add(lookupTerm);
        if (hasId) return match;
        const n = (occurrences.get(lookupTerm) || 0) + 1;
        occurrences.set(lookupTerm, n);
        return `&lt;abbr${attrs} id=\\"${termOccurrenceId(lookupTerm, n)}\\"&gt;${inner}&lt;/abbr&gt;`;
      }

      replaced++;
      const n = (occurrences.get(lookupTerm) || 0) + 1;
      occurrences.set(lookupTerm, n);

      const occId = termOccurrenceId(lookupTerm, n);
      const idAttr = hasId ? "" : ` id="${occId}"`;
      const anchor = termAnchorId(lookupTerm);
      const href = `${outputUrl}#${anchor}`;
      const rawAttrs = attrs.replace(/\\"/g, '"');

      return renderTooltipForJson({
        term: lookupTerm,
        lang,
        definition: def.definition,
        description: def.description,
        attrs: rawAttrs,
        idAttr,
        inner: innerText,
        linkHref: href,
        linkText,
      });
    }
  );

  return { html: masked.unmask(result), replaced, unmatched, unmatchedSet };
}

const CLIENT_MARKER = "dl-term-occ-client";

/**
 * @param {string} html
 * @param {string} lang
 */
function injectTermsClientScript(html, lang) {
  if (html.includes(`id="${CLIENT_MARKER}"`)) return html;
  const clientPath = path.join(__dirname, "terms.client.js");
  if (!fs.existsSync(clientPath)) return html;

  const client = fs.readFileSync(clientPath, "utf8");

  const cfgJson = JSON.stringify({
    visible: TERM_CONFIG.usageVisibleCount || 5,
    more: lang === "ru" ? "ещё" : "more",
    collapse: lang === "ru" ? "свернуть" : "collapse",
  });

  const bundle = `<script id="${CLIENT_MARKER}">\nwindow.__DL_TERM_CFG__ = ${cfgJson};\n${client}\n</script>\n`;

  if (html.includes("</body>")) return html.replace("</body>", `${bundle}</body>`);
  return html + bundle;
}

function runGeneration({ buildDir, docsRoot }) {
  const results = { success: [], failed: [] };

  for (const lang of getTermLanguages()) {
    const langBuildDir = path.join(buildDir, lang);
    const langDocsDir = path.join(docsRoot, lang);
    if (!fs.existsSync(langBuildDir) || !fs.existsSync(langDocsDir)) continue;

    const dict = loadTermDictionary(langDocsDir, lang);
    if (dict.size === 0) continue;

    try {
      const r = runPostPhase({
        buildDir: langBuildDir,
        transform: (html) => injectTermTitlesIntoHtml(html, dict, lang),
        injectClient: (html) => injectTermsClientScript(html, lang),
      });

      if (r.unmatched > 0) {
        console.warn(
          `[termTitles] ${lang}: ${r.unmatched} <abbr class="term"> без определений ` +
          `в словаре. Не найдены: ${Array.from(r.unmatchedSet).join(', ')}`
        );
      }
      results.success.push(lang);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`❌ [termTitles] ${lang}: ${msg}`);
      results.failed.push(lang);
    }
  }

  return results;
}

module.exports = {
  runGeneration,
  injectTermTitlesIntoHtml,
  injectTermsClientScript,
  extractDataTerm,
  renderTooltipHtml,
  stripFootnoteMarkers,
};