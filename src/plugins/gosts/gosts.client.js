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

        /** Убирает маркеры сносок `[^N]` (для сортировки/сравнения) */
        stripMarkers(s) {
            return String(s == null ? '' : s).replace(/\[\^\d+\]/g, '').trim();
        },

        /** Текущая страница без хэша — защита от <base> */
        currentPageUrl() {
            return location.pathname + location.search;
        },
    };

    // ─────────────────────────────────────────────────────────────
    // Footnotes — всё, что связано со сносками
    //
    // В данных у записи: `footNotes: [text1, text2, …]`, а в полях
    // маркеры `[^N]` (N — сквозной номер, см. ниже).
    // Номера СКВОЗНЫЕ и хранятся в данных (их расставляет реиндексатор): маркер
    // `[^N]` — это и есть номер сноски, у записи он идёт непрерывным диапазоном
    // base … base+footNotes.length-1. Клиент ничего не пересчитывает, поэтому
    // сортировка/группировка таблицы номера не меняет; список — по возрастанию.
    // ─────────────────────────────────────────────────────────────
    const FOOTNOTE_FIELDS = ['code', 'title', 'description'];

    const Footnotes = {
        /**
         * Первый номер диапазона записи (зеркало getEntryFootnoteBase на сервере):
         * кандидат, диапазон которого накрывает больше всего маркеров; при равенстве — меньший.
         */
        entryBase(item, len) {
            const nums = [];
            for (const field of FOOTNOTE_FIELDS) {
                const re = /\[\^(\d+)\]/g;
                const text = String(item[field] || '');
                let m;
                while ((m = re.exec(text)) !== null) nums.push(parseInt(m[1], 10));
            }
            if (nums.length === 0) return 1;
            let best = null;
            let bestCover = -1;
            for (const b of [...new Set(nums)].sort((x, y) => x - y)) {
                const cover = nums.filter(n => n >= b && n < b + len).length;
                if (cover > bestCover) { best = b; bestCover = cover; }
            }
            return best;
        },

        /**
         * @param {Array<object>} items записи
         * @returns {{ byEntry: Map<object, Map<number, number>>,
         *             byNumber: Map<number, object>, list: Array<object> }}
         */
        build(items) {
            const byEntry = new Map();   // entry → Map(номер маркера → номер сноски)
            const byNumber = new Map();  // номер → сноска
            const list = [];

            for (const item of items) {
                const notes = Array.isArray(item.footNotes) ? item.footNotes : [];
                if (notes.length === 0) continue;

                const base = Footnotes.entryBase(item, notes.length);
                const markerMap = new Map();

                for (let i = 0; i < notes.length; i++) {
                    const n = base + i;
                    markerMap.set(n, n); // номера сквозные: хранятся в yaml, реиндексатор
                    const re = new RegExp('\\[\\^' + n + '\\]');
                    const field = FOOTNOTE_FIELDS.find(f => re.test(String(item[f] || ''))) || null;
                    const note = {
                        gost: item,
                        n,
                        text: notes[i],
                        field,
                        defId: `fn-${n}`,
                        // у description маркер живёт только в раскрывающейся карточке
                        refId: field === null ? '' : (field === 'description' ? `fnref-${n}-card` : `fnref-${n}`),
                    };
                    byNumber.set(n, note);
                    list.push(note);
                }
                byEntry.set(item, markerMap);
            }
            list.sort((a, b) => a.n - b.n);
            return { byEntry, byNumber, list };
        },

        /**
         * Заменяет `[^localN]` на `<sup>globalN</sup>`.
         * @param {string} text
         * @param {object} gost
         * @param {ReturnType<typeof Footnotes.build>} numbering
         * @param {'row'|'card'} scope  — чтобы id не дублировались (строка / карточка)
         */
        applyMarkers(text, gost, numbering, scope) {
            if (!text || !gost) return text;
            const localToGlobal = numbering.byEntry.get(gost);
            if (!localToGlobal) return text;
            const pageUrl = Utils.currentPageUrl();

            return text.replace(/\[\^(\d+)\]/g, (match, nStr) => {
                const n = localToGlobal.get(parseInt(nStr, 10));
                if (!n) return match;
                const note = numbering.byNumber.get(n);
                const id = scope === 'card' ? `fnref-${n}-card` : `fnref-${n}`;
                return `<sup class="gost-fn-ref" id="${id}">`
                    + `<a href="${pageUrl}#fn-${n}" data-target="fn-${n}"`
                    + ` title="${Utils.esc(note ? note.text : '')}">${n}</a></sup>`;
            });
        },

        renderSection(numbering, lang) {
            const notes = numbering.list;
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
                const safeText = Utils.formatMarkdown(String(note.text || ''));
                const sourceAnchor = note.gost.anchorId;
                const hasRef = !!note.refId;

                html += `<li class="gost-footnote-item" id="${note.defId}"`
                    + (hasRef ? ` data-ref="${note.refId}"` : '')
                    + ` data-open-card="${sourceAnchor}"`
                    + (hasRef ? ` role="link" tabindex="0"` : '')
                    + `>`;
                html += `<span class="gost-footnote-num">${note.n}.</span>`;
                html += `<span class="gost-footnote-text">${safeText}</span>`;
                html += `<span class="gost-footnote-source">`
                    + ` — ${fromLabel} <a href="${pageUrl}#${sourceAnchor}">«${sourceCode}»</a>`
                    + `</span>`;
                if (hasRef) {
                    html += `<a class="gost-footnote-back" href="${pageUrl}#${note.refId}"`
                        + ` aria-label="${Utils.esc(backLabel)}" title="${Utils.esc(backLabel)}">`
                        + `${backSymbol}</a>`;
                }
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
                        const valA = Utils.stripMarkers(a[col]);
                        const valB = Utils.stripMarkers(b[col]);
                        return valA.localeCompare(valB, 'ru', { numeric: true }) * dir;
                    });
                } else {
                    items.sort((a, b) =>
                        Utils.stripMarkers(a.code).localeCompare(Utils.stripMarkers(b.code), 'ru', { numeric: true })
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
            const numbering = Footnotes.build(sortedTypes.flatMap(t => groups[t]));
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
                    html += `<td class="col-code"><strong>${Footnotes.applyMarkers(Utils.esc(item.code), item, numbering, 'row')}</strong></td>`;
                    html += `<td class="col-title">${Footnotes.applyMarkers(Utils.formatMarkdown(item.title), item, numbering, 'row')}</td>`;
                    html += `<td class="col-date">${Utils.esc(item.date || '—')}</td>`;
                    html += `<td class="col-status">${Utils.esc(item.status || '—')}</td>`;
                    html += `</tr>`;

                    html += `<tr class="gost-card-row${isOpen ? ' is-open' : ''}">`;
                    html += `<td colspan="${COLSPAN_COUNT}">`;
                    html += `<div class="gost-card-wrapper"><div class="gost-card-inner"><div class="gost-card-content">`;

                    html += `<div class="gost-card-item"><div class="gost-card-label">Обозначение:</div>`
                        + `<div class="gost-card-value">${Footnotes.applyMarkers(Utils.esc(item.code), item, numbering, 'card')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Тип:</div>`
                        + `<div class="gost-card-value">${Utils.esc(item.type || '—')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Название:</div>`
                        + `<div class="gost-card-value">${Footnotes.applyMarkers(Utils.formatMarkdown(item.title || '—'), item, numbering, 'card')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Дата введения:</div>`
                        + `<div class="gost-card-value">${Utils.esc(item.date || '—')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Статус:</div>`
                        + `<div class="gost-card-value">${Utils.esc(item.status || '—')}</div></div>`;
                    html += `<div class="gost-card-item"><div class="gost-card-label">Доп. информация:</div>`
                        + `<div class="gost-card-value">${Footnotes.applyMarkers(Utils.formatMarkdown(item.description || '—'), item, numbering, 'card')}</div></div>`;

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
            html += Footnotes.renderSection(numbering, lang);

            return { html, shouldHandleHash, currentHash };
        },
    };

    // ─────────────────────────────────────────────────────────────
    // Events — навешивание обработчиков (после innerHTML)
    // ─────────────────────────────────────────────────────────────
    const Events = {
        /** Перейти к элементу; если он внутри свёрнутой карточки — сперва раскрыть её */
        jumpTo(container, data, lang, targetId, cardAnchorId) {
            const target = document.getElementById(targetId);
            if (!target) return;
            const insideCard = target.closest('.gost-card-row');
            if (insideCard && cardAnchorId && AppState.openCardId !== cardAnchorId) {
                AppState.openCardId = cardAnchorId;
                Render.run(container, data, lang);
                requestAnimationFrame(() => {
                    const fresh = document.getElementById(targetId);
                    if (fresh) fresh.scrollIntoView({ behavior: 'smooth', block: 'center' });
                });
            } else {
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        },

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

            // клики по сноскам (без смены location.hash, чтобы не дёргать hashchange)
            container.querySelectorAll('.gost-footnote-item[data-ref]').forEach(li => {
                const jump = e => {
                    if (e.target && e.target.closest && e.target.closest('a')) return;
                    Events.jumpTo(container, data, lang, li.dataset.ref, li.dataset.openCard);
                };
                li.addEventListener('click', jump);
                li.addEventListener('keydown', e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        jump(e);
                    }
                });
            });

            // «↩» в списке сносок → к месту в таблице
            container.querySelectorAll('.gost-footnote-back').forEach(a => {
                a.addEventListener('click', e => {
                    e.preventDefault();
                    e.stopPropagation();
                    const li = a.closest('.gost-footnote-item');
                    if (li) Events.jumpTo(container, data, lang, li.dataset.ref, li.dataset.openCard);
                });
            });

            // верхний индекс в таблице → к тексту сноски (не раскрываем/сворачиваем строку)
            container.querySelectorAll('.gost-fn-ref a').forEach(a => {
                a.addEventListener('click', e => {
                    e.preventDefault();
                    e.stopPropagation();
                    Events.jumpTo(container, data, lang, a.dataset.target, null);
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