// @ts-nocheck
// gosts.js (клиентский скрипт)
(function () {
    'use strict';

    console.log('[gosts.client] v3 loaded', new Date().toISOString());

    // ─────────────────────────────────────────────────────────────
    // Shared state (один на всю жизнь скрипта)
    // ─────────────────────────────────────────────────────────────
    const AppState = {
        column: null,
        direction: 'asc',
        openCardId: null,
        handledHash: null,
        pendingFlash: null,
    };

    const COLSPAN_COUNT = 5;

    const COLUMNS = [
        { key: 'num', label: '#№ п/п', className: 'col-num' },
        { key: 'code', label: 'Обозначение', className: 'col-code' },
        { key: 'title', label: 'Название', className: 'col-title' },
        { key: 'date', label: 'Дата введения', className: 'col-date' },
        { key: 'status', label: 'Статус', className: 'col-status' },
    ];

    // ─────────────────────────────────────────────────────────────
    // Utils — чистые хелперы (не зависят от DOM/state)
    // ─────────────────────────────────────────────────────────────
    const Utils = {
        esc(s) {
            return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
                ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
            );
        },

        sanitizeHtml(html) {
            if (!html) return '';
            const doc = new DOMParser().parseFromString(String(html), 'text/html');
            const ALLOWED_TAGS = new Set([
                'ABBR', 'A', 'SPAN', 'EM', 'STRONG', 'B', 'I', 'U',
                'CODE', 'BR', 'SUB', 'SUP', 'MARK', 'KBD', 'SMALL'
            ]);
            const ALLOWED_ATTRS = new Set([
                'class', 'href', 'title', 'target', 'rel', 'id', 'role', 'tabindex'
            ]);
            const ALLOWED_ATTR_PREFIXES = ['aria-', 'data-'];

            function clean(node) {
                const children = Array.from(node.childNodes);
                for (const child of children) {
                    if (child.nodeType === Node.ELEMENT_NODE) {
                        if (!ALLOWED_TAGS.has(child.tagName)) {
                            node.replaceChild(doc.createTextNode(child.textContent || ''), child);
                            continue;
                        }
                        for (const attr of Array.from(child.attributes)) {
                            const name = attr.name.toLowerCase();
                            const allowed =
                                ALLOWED_ATTRS.has(name) ||
                                ALLOWED_ATTR_PREFIXES.some(p => name.startsWith(p));
                            if (!allowed) child.removeAttribute(attr.name);
                        }
                        if (child.tagName === 'A') {
                            const href = child.getAttribute('href') || '';
                            if (/^\s*(?:javascript|data|vbscript):/i.test(href)) {
                                child.removeAttribute('href');
                            }
                        }
                        clean(child);
                    } else if (child.nodeType === Node.COMMENT_NODE) {
                        node.removeChild(child);
                    }
                }
            }

            clean(doc.body);
            return doc.body.innerHTML;
        },

        formatMarkdown(text) {
            if (!text) return '';
            let safe = Utils.sanitizeHtml(String(text));

            safe = safe.replace(
                /<abbr\b([^>]*?)\bdata-term\s*=\s*(?:"([^"]*)"|'([^']*)')([^>]*)>/gi,
                (match, pre, q1, q2, post) => {
                    if (/\btitle\s*=/.test(pre + post)) return match;
                    const term = (q1 ?? q2 ?? '').replace(/"/g, '&quot;');
                    return `<abbr${pre}data-term="${term}" title="${term}"${post}>`;
                }
            );

            return safe.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, linkText, url) => {
                const isExternal = /^https?:\/\//i.test(url);
                const targetAttr = isExternal ? ' target="_blank" rel="noopener"' : '';
                const safeUrl = url.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                return `<a href="${safeUrl}"${targetAttr}>${linkText}</a>`;
            });
        },

        /** Текущая страница без хэша — защита от <base> */
        currentPageUrl() {
            return location.pathname + location.search;
        },
    };

    // ─────────────────────────────────────────────────────────────
    // Footnotes — всё, что связано со сносками
    // ─────────────────────────────────────────────────────────────
    const Footnotes = {
        applyMarkers(text, gost, field) {
            if (!text || !gost) return text;
            const notes = gost[field + 'FootNotes'];
            if (!Array.isArray(notes) || notes.length === 0) return text;

            const pageUrl = Utils.currentPageUrl();

            return text.replace(/\[\^(\d+)\]/g, (match, nStr) => {
                const n = parseInt(nStr, 10);
                if (!Number.isFinite(n) || n < 1 || n > notes.length) return match;
                const refId = `gost-fn-ref-${gost.anchorId}-${n}`;
                const defId = `gost-fn-def-${gost.anchorId}-${n}`;
                return `<sup class="gost-fn-ref" id="${refId}"><a href="${pageUrl}#${defId}" title="${Utils.esc(notes[n - 1] || '')}">${n}</a></sup>`;
            });
        },

        collect(list) {
            const out = [];
            for (const item of list) {
                if (!item || !item.anchorId) continue;
                for (const key of Object.keys(item)) {
                    if (!key.endsWith('FootNotes')) continue;
                    const field = key.slice(0, -'FootNotes'.length);
                    const notes = item[key];
                    if (!Array.isArray(notes) || notes.length === 0) continue;
                    notes.forEach((noteText, idx) => {
                        const n = idx + 1;
                        out.push({
                            gost: item,
                            field,
                            n,
                            text: noteText,
                            refId: `gost-fn-ref-${item.anchorId}-${n}`,
                            defId: `gost-fn-def-${item.anchorId}-${n}`,
                        });
                    });
                }
            }
            return out;
        },

        renderSection(list, lang) {
            const notes = Footnotes.collect(list);
            if (notes.length === 0) return '';

            const title = lang === 'ru' ? 'Сноски' : 'Footnotes';
            const backLabel = lang === 'ru' ? 'вернуться к месту' : 'back to place';
            const fromLabel = lang === 'ru' ? 'из' : 'from';
            const backSymbol = '\u21A9';
            const pageUrl = Utils.currentPageUrl();

            let html = '<div class="gost-footnotes">';
            html += `<h3 class="gost-footnotes-title">${Utils.esc(title)}</h3>`;
            html += '<ol class="gost-footnotes-list">';

            for (const note of notes) {
                const sourceCode = Utils.sanitizeHtml(
                    String(note.gost.code || '').replace(/\[\^\d+\]/g, '')
                );
                const safeText = Utils.sanitizeHtml(String(note.text || ''));
                const sourceAnchor = note.gost.anchorId;

                html += `<li class="gost-footnote-item" id="${note.defId}"`
                    + ` data-ref="${note.refId}" data-open-card="${sourceAnchor}"`
                    + ` role="link" tabindex="0">`;
                html += `<span class="gost-footnote-num">${note.n}.</span>`;
                html += `<span class="gost-footnote-text">${safeText}</span>`;
                html += `<span class="gost-footnote-source">`
                    + ` — ${fromLabel} <a href="${pageUrl}#${sourceAnchor}">«${sourceCode}»</a>`
                    + `</span>`;
                html += `<a class="gost-footnote-back" href="${pageUrl}#${note.refId}"`
                    + ` aria-label="${Utils.esc(backLabel)}" title="${Utils.esc(backLabel)}">`
                    + `${backSymbol}</a>`;
                html += '</li>';
            }

            html += '</ol></div>';
            return html;
        },
    };

    // ─────────────────────────────────────────────────────────────
    // Table — группировка, сортировка, построение HTML
    // ─────────────────────────────────────────────────────────────
    const Table = {
        getSortedGroups(data) {
            const groups = {};
            data.forEach(item => {
                const type = item.type || 'Прочее';
                if (!groups[type]) groups[type] = [];
                groups[type].push(item);
            });

            const sortedTypes = Object.keys(groups).sort();

            for (const type of sortedTypes) {
                const items = groups[type];
                if (AppState.column && AppState.direction) {
                    const dir = AppState.direction === 'asc' ? 1 : -1;
                    const col = AppState.column;
                    items.sort((a, b) => {
                        const valA = String(a[col] || '');
                        const valB = String(b[col] || '');
                        return valA.localeCompare(valB, 'ru', { numeric: true }) * dir;
                    });
                } else {
                    items.sort((a, b) =>
                        String(a.code).localeCompare(String(b.code), 'ru', { numeric: true })
                    );
                }
            }
            return { groups, sortedTypes };
        },

        indicator(colKey) {
            if (AppState.column !== colKey || !AppState.direction) return '';
            return AppState.direction === 'asc' ? ' \u25B2' : ' \u25BC';
        },

        buildHtml(data, lang) {
            const { groups, sortedTypes } = Table.getSortedGroups(data);
            let totalCount = 0;

            let currentHash = window.location.hash.replace('#', '');
            try { currentHash = decodeURIComponent(currentHash); } catch { /* ignore */ }
            const shouldHandleHash = currentHash && currentHash !== AppState.handledHash;

            let html = '<div class="gost-table-wrapper"><table class="gost-table"><thead><tr>';
            for (const c of COLUMNS) {
                const cls = AppState.column === c.key ? c.className + ' is-active' : c.className;
                const sortAttr = c.key !== 'num' ? ` data-col="${c.key}"` : '';
                html += `<th class="${cls}"${sortAttr}>${Utils.esc(c.label)}`
                    + `<span class="sort-indicator">${Table.indicator(c.key)}</span></th>`;
            }
            html += '</tr></thead><tbody>';

            for (const type of sortedTypes) {
                const items = groups[type];
                let rowNum = 1;

                html += `<tr class="gost-group-header"><td colspan="${COLSPAN_COUNT}">${Utils.esc(type)}</td></tr>`;

                for (const item of items) {
                    const anchorId = item.anchorId;
                    const isOpen = AppState.openCardId === anchorId;
                    const isTarget = (currentHash === anchorId && AppState.pendingFlash === currentHash)
                        ? ' gost-flash'
                        : '';

                    html += `<tr id="${anchorId}" class="gost-main-row${isOpen ? ' is-expanded' : ''}${isTarget}" data-id="${anchorId}">`;
                    html += `<td class="col-num">${rowNum++}</td>`;
                    html += `<td class="col-code"><strong>${Footnotes.applyMarkers(Utils.esc(item.code), item, 'code')}</strong></td>`;
                    html += `<td class="col-title">${Footnotes.applyMarkers(Utils.formatMarkdown(item.title), item, 'title')}</td>`;
                    html += `<td class="col-date">${Utils.esc(item.date || '—')}</td>`;
                    html += `<td class="col-status">${Utils.esc(item.status || '—')}</td>`;
                    html += `</tr>`;

                    // card
                    html += `<tr class="gost-card-row${isOpen ? ' is-open' : ''}">`;
                    html += `<td colspan="${COLSPAN_COUNT}">`;
                    html += `<div class="gost-card-wrapper"><div class="gost-card-inner"><div class="gost-card-content">`;

                    html += `<div class="gost-card-item"><div class="gost-card-label">Обозначение:</div>`
                        + `<div class="gost-card-value">${Footnotes.applyMarkers(Utils.esc(item.code), item, 'code')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Тип:</div>`
                        + `<div class="gost-card-value">${Utils.esc(item.type || '—')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Название:</div>`
                        + `<div class="gost-card-value">${Footnotes.applyMarkers(Utils.formatMarkdown(item.title || '—'), item, 'title')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Дата введения:</div>`
                        + `<div class="gost-card-value">${Utils.esc(item.date || '—')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Статус:</div>`
                        + `<div class="gost-card-value">${Utils.esc(item.status || '—')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Доп. информация:</div>`
                        + `<div class="gost-card-value">${Footnotes.applyMarkers(Utils.formatMarkdown(item.description || '—'), item, 'description')}</div></div>`;

                    // pages
                    if (item.pages && item.pages.length > 0) {
                        const VISIBLE_LIMIT = 5;
                        const sortedPages = [...item.pages].sort((a, b) =>
                            String(a.title).localeCompare(String(b.title), 'ru', { numeric: true })
                        );

                        html += `<div class="gost-card-item"><div class="gost-card-label">Ссылаются:</div><div class="gost-card-value">`;
                        html += `<div class="gost-pages-list">`;

                        sortedPages.forEach((page, idx) => {
                            const pageUrl = `/${lang}/${page.href.replace(/\.md$/i, '.html')}#${item.anchorId}`;
                            const isHidden = idx >= VISIBLE_LIMIT ? ' is-hidden' : '';
                            html += `<div class="gost-page-item${isHidden}">`
                                + `<a href="${pageUrl}" target="_blank">${Utils.esc(page.title)}</a>`
                                + `<span class="gost-page-count" title="Количество упоминаний">${page.occurrences}</span>`
                                + `</div>`;
                        });

                        html += `</div>`;
                        if (item.pages.length > VISIBLE_LIMIT) {
                            html += `<button class="gost-pages-toggle" data-expanded="false">больше</button>`;
                        }
                        html += `</div></div>`;
                    }

                    html += `</div></div></div></td></tr>`;
                }

                html += `<tr class="gost-group-footer"><td colspan="${COLSPAN_COUNT}">`
                    + `Итого по группе ${Utils.esc(type)}: ${items.length}</td></tr>`;
                totalCount += items.length;
            }

            html += '</tbody>';
            html += `<tfoot><tr><td colspan="${COLSPAN_COUNT}" class="gost-total-footer">`
                + `Итого по перечню: ${totalCount}</td></tr></tfoot>`;
            html += '</table></div>';
            html += Footnotes.renderSection(data, lang);

            return { html, shouldHandleHash, currentHash };
        },
    };

    // ─────────────────────────────────────────────────────────────
    // Events — навешивание обработчиков (после innerHTML)
    // ─────────────────────────────────────────────────────────────
    const Events = {
        bind(container, data, lang) {
            // сортировка
            container.querySelectorAll('th[data-col]').forEach(th => {
                th.addEventListener('click', () => {
                    const colKey = th.dataset.col;
                    if (colKey === 'num') return;
                    if (AppState.column !== colKey) {
                        AppState.column = colKey;
                        AppState.direction = 'asc';
                    } else if (AppState.direction === 'asc') {
                        AppState.direction = 'desc';
                    } else {
                        AppState.column = null;
                        AppState.direction = null;
                    }
                    Render.run(container, data, lang);
                });
            });

            // раскрытие карточек
            container.querySelectorAll('.gost-main-row').forEach(row => {
                row.addEventListener('click', () => {
                    const id = row.dataset.id;
                    const willCollapse = AppState.openCardId === id;

                    AppState.openCardId = willCollapse ? null : id;

                    // пользователь свернул строку → сразу сбрасываем flash-признак
                    if (willCollapse) {
                        AppState.pendingFlash = null;
                        const el = container.querySelector(`#${CSS.escape(id)}.gost-flash`);
                        if (el) el.classList.remove('gost-flash');
                    }

                    Render.run(container, data, lang);
                });
            });

            // «больше / меньше»
            container.querySelectorAll('.gost-pages-toggle').forEach(btn => {
                btn.addEventListener('click', e => {
                    e.stopPropagation();
                    const isExpanded = btn.getAttribute('data-expanded') === 'true';
                    const list = btn.previousElementSibling;
                    const items = list.querySelectorAll('.gost-page-item');
                    const limit = 5;

                    if (!isExpanded) {
                        for (let i = limit; i < items.length; i++) items[i].classList.remove('is-hidden');
                        btn.setAttribute('data-expanded', 'true');
                        btn.textContent = '[меньше]';
                    } else {
                        for (let i = limit; i < items.length; i++) items[i].classList.add('is-hidden');
                        btn.setAttribute('data-expanded', 'false');
                        btn.textContent = '[больше]';
                    }
                });
            });

            // клики по сноскам
            container.querySelectorAll('.gost-footnote-item[data-ref]').forEach(li => {
                const jump = e => {
                    if (e.target && e.target.closest && e.target.closest('a')) return;
                    const refId = li.dataset.ref;
                    const anchorId = li.dataset.openCard;
                    if (!refId) return;

                    const target = document.getElementById(refId);
                    const insideCard = target && target.closest('.gost-card-row');

                    if (insideCard && anchorId && AppState.openCardId !== anchorId) {
                        AppState.openCardId = anchorId;
                        Render.run(container, data, lang);
                        requestAnimationFrame(() => {
                            const fresh = document.getElementById(refId);
                            if (fresh) fresh.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        });
                    } else if (target) {
                        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                };
                li.addEventListener('click', jump);
                li.addEventListener('keydown', e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        jump(e);
                    }
                });
            });

            container.querySelectorAll('a[href*="#gost-"]').forEach(a => {
                a.addEventListener('click', e => {
                    const href = a.getAttribute('href') || '';
                    const hashIdx = href.lastIndexOf('#');
                    if (hashIdx === -1) return;

                    const anchorId = href.slice(hashIdx + 1);
                    if (!anchorId.startsWith('gost-')) return;

                    // если хэш уже стоит — браузер ничего не сделает, делаем сами
                    if (location.hash === '#' + anchorId) {
                        e.preventDefault();
                        AppState.pendingFlash = anchorId;
                        AppState.handledHash = null;          // чтобы shouldHandleHash снова стал true
                        // имитируем смену хэша
                        Render.run(container, data, lang);
                    }
                    // если хэш другой — пусть отработает нативно + hashchange
                });
            });
        },
    };

    // ─────────────────────────────────────────────────────────────
    // Render — единственная точка входа для перерисовки
    // ─────────────────────────────────────────────────────────────
    const Render = {
        run(container, data, lang) {
            const { html, shouldHandleHash, currentHash } = Table.buildHtml(data, lang);
            container.innerHTML = html;
            Events.bind(container, data, lang);

            // обработка хэша (один раз)
            if (shouldHandleHash && document.getElementById(currentHash)) {
                AppState.handledHash = currentHash;
                AppState.pendingFlash = currentHash;   // просим подсветку

                const needOpen = AppState.openCardId !== currentHash;
                if (needOpen) {
                    AppState.openCardId = currentHash;
                }

                // один рендер (с классом, если pendingFlash совпал)
                const { html } = Table.buildHtml(data, lang);
                container.innerHTML = html;
                Events.bind(container, data, lang);

                // после того как DOM готов — запускаем «после анимации сбросить»
                const flashedEl = container.querySelector('.gost-flash');
                if (flashedEl) {
                    const onEnd = () => {
                        flashedEl.classList.remove('gost-flash');
                        if (AppState.pendingFlash === currentHash) {
                            AppState.pendingFlash = null;
                        }
                        flashedEl.removeEventListener('animationend', onEnd);
                    };
                    flashedEl.addEventListener('animationend', onEnd);
                }

                // скролл
                const target = document.getElementById(currentHash);
                if (target) {
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        });
                    });
                }
                return; // важный ранний выход — дальше обычный путь рендера не идём
            }
        },
    };

    // ─────────────────────────────────────────────────────────────
    // Boot — инициализация и ожидание данных/контейнера
    // ─────────────────────────────────────────────────────────────
    const Boot = {
        tryInit() {
            const container = document.getElementById('gosts-container');
            if (!container) return false;
            if (container.getAttribute('data-gosts-init') === '1') return true;

            const data = window.__GOSTS_DATA__ || [];
            if (data.length === 0) return false;          // ждём данные

            const lang = window.__GOSTS_LANG__ || 'ru';
            container.setAttribute('data-gosts-init', '1');

            // hashchange
            window.addEventListener('hashchange', () => {
                AppState.handledHash = null;
                AppState.flashedHash = null;
                AppState.openCardId = null;
                Render.run(container, data, lang);
            });

            Render.run(container, data, lang);
            return true;
        },

        start() {
            if (Boot.tryInit()) return;

            let attempts = 0;
            const timer = setInterval(() => {
                attempts++;
                if (Boot.tryInit() || attempts > 120) clearInterval(timer);
            }, 250);

            if (typeof MutationObserver !== 'undefined' && document.body) {
                const obs = new MutationObserver(() => Boot.tryInit());
                obs.observe(document.body, { childList: true, subtree: true });
            }
        },
    };

    // ─────────────────────────────────────────────────────────────
    Boot.start();
})();