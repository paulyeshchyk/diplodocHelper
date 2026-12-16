// @ts-nocheck

(function () {
  'use strict';

  // =========================================================================
  // 1. STATE — Единственный источник правды (данные)
  // =========================================================================
  const State = {
    STRIPS: [],
    selected: {},
    hovered: {},
    compactMode: false,
    expanded: false,
    fontScale: 1,
    chipScale: 1,        // NEW — коэффициент габаритов чипа
    uniqCounts: false,
    rowDim: '',
    colDim: '',
  };

  const ZOOM_LEVELS = [0.75, 0.85, 1, 1.15, 1.3, 1.5, 1.75, 2];
  const ZOOM_MIN = ZOOM_LEVELS[0];
  const ZOOM_MAX = ZOOM_LEVELS[ZOOM_LEVELS.length - 1];

  // =========================================================================
  // 2. DOM — Кэш DOM-элементов и их инициализация
  // =========================================================================
  const Dom = {
    root: null,
    grid: null,
    filterChips: [],
    moduleChips: [],
    cells: [],
    counterEl: null,
    resetBtn: null,

    init: function () {
      this.root = document.querySelector('[data-feature-map]');
      if (!this.root) return false;

      // Защита от повторного запуска
      if (this.root.dataset.fmInit === '1') return true;
      this.root.dataset.fmInit = '1';

      this.grid = this.root.querySelector('[data-modules]');
      if (!this.grid) return false;

      this.filterChips = this.root.querySelectorAll('[data-strip][data-value]');
      this.moduleChips = this.grid.querySelectorAll('.fm-chip');
      this.cells = this.grid.querySelectorAll('td');
      this.counterEl = this.root.querySelector('.fm-counter');
      this.resetBtn = this.root.querySelector('.fm-reset-all');

      return true;
    }
  };

  // =========================================================================
  // 3. UTILS — Вспомогательные функции
  // =========================================================================
  const Utils = {
    attrsOf: function (chip) {
      let source = null;
      if (chip.dataset.attrs) {
        try { source = JSON.parse(chip.dataset.attrs); } catch (e) { source = null; }
      }
      if (!source) source = {};

      const result = {};
      for (let i = 0; i < State.STRIPS.length; i++) {
        const k = State.STRIPS[i];
        const v = source[k];
        result[k] = Array.isArray(v) ? v : [];
      }
      return result;
    }
  };

  function zoomIndexFor(scale) {
    let idx = 0;
    for (let i = 0; i < ZOOM_LEVELS.length; i++) {
      if (ZOOM_LEVELS[i] <= scale + 1e-6) idx = i;
    }
    return idx;
  }

  // =========================================================================
  // 4. LAYOUT — Геометрия таблицы и обрезка текста (Line Clamp)
  // =========================================================================
  const Layout = {
    calculateRowHeights: function () {
      let maxRows = 1;
      Dom.cells.forEach(function (td) {
        // Игнорируем чипсы, скрытые компактным режимом
        const chips = Array.from(td.querySelectorAll('.fm-chip')).filter(function (c) {
          return !c.classList.contains('fm-compact-hidden');
        });
        const count = chips.length;
        if (count > 0) {
          const cols = Math.ceil(Math.sqrt(count));
          const rows = Math.ceil(count / cols);
          td.style.setProperty('--fm-cell-cols', cols);
          if (rows > maxRows) maxRows = rows;
        } else {
          td.style.setProperty('--fm-cell-cols', 1);
        }
      });

      const chipScale = State.chipScale || 1;
      const rowHeight = Math.max(60 * chipScale, maxRows * 26 * chipScale + 10);
      Dom.root.style.setProperty('--fm-row-height', rowHeight + 'px');
    },

    applyChipLineClamp: function () {
      void Dom.root.offsetHeight; // Форсируем reflow

      Dom.cells.forEach(function (td) {
        // Игнорируем чипсы, скрытые компактным режимом
        const chipsInCell = Array.from(td.querySelectorAll('.fm-chip')).filter(function (c) {
          return !c.classList.contains('fm-compact-hidden');
        });
        const count = chipsInCell.length;
        if (!count) return;

        const cols = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / cols);
        const content = td.querySelector('.fm-cell-content') || td;
        const cellH = content.clientHeight;
        if (!cellH) return;

        const gap = 1;
        const availablePerChip = (cellH - (rows - 1) * gap) / rows;

        chipsInCell.forEach(function (chip) {
          let textEl = chip.querySelector('.fm-chip-text');

          if (!textEl) {
            const fullText = chip.textContent.trim();
            chip.textContent = '';
            textEl = document.createElement('span');
            textEl.className = 'fm-chip-text';
            textEl.textContent = fullText;
            chip.appendChild(textEl);
            chip.dataset.fullText = fullText;
            chip.title = fullText;
          }

          const style = window.getComputedStyle(textEl);
          let lh = parseFloat(style.lineHeight);
          if (isNaN(lh) || style.lineHeight === 'normal') {
            const fs = parseFloat(style.fontSize) || 12;
            lh = fs * 1.25;
          }

          const maxLines = Math.max(1, Math.floor(availablePerChip / lh));
          textEl.style.setProperty('-webkit-line-clamp', maxLines);
          textEl.style.setProperty('line-clamp', maxLines);
        });
      });
    },

    restructureStrips: function () {
      const strips = Dom.root.querySelectorAll('.fm-strip');
      strips.forEach(function (strip) {
        if (strip.dataset.fmStripReady === '1') return;

        const label = strip.querySelector('.fm-strip-label');
        const body = document.createElement('div');
        body.className = 'fm-strip-body';

        // Переносим всё, кроме метки, внутрь нового контейнера
        Array.from(strip.children).forEach(function (child) {
          if (child === label) return;
          body.appendChild(child);
        });

        strip.appendChild(body);
        strip.dataset.fmStripReady = '1';
      });
    },
  };

  // =========================================================================
  // 5. FILTER ENGINE — Логика сопоставления и компактного вида
  // =========================================================================
  const FilterEngine = {
    matchesFilters: function (attrs, useHover) {
      for (let i = 0; i < State.STRIPS.length; i++) {
        const k = State.STRIPS[i];
        const s = State.selected[k];

        // 1. Include (Должен содержать ВСЕ выбранные)
        if (s.include.size) {
          let ok = true;
          s.include.forEach(function (x) { if (attrs[k].indexOf(x) < 0) ok = false; });
          if (!ok) return false;
        }

        // 2. Exclude (Не должен содержать НИ ОДНОГО исключенного)
        if (s.exclude.size) {
          let hasExcluded = false;
          s.exclude.forEach(function (x) { if (attrs[k].indexOf(x) >= 0) hasExcluded = true; });
          if (hasExcluded) return false;
        }

        // 3. Hover (Временный фильтр, если разрешен)
        if (useHover && State.hovered[k]) {
          if (attrs[k].indexOf(State.hovered[k]) < 0) return false;
        }
      }
      return true;
    },

    applyCompactView: function () {
      const kept = new Set();

      // 1. Скрываем несовпавшие чипсы и показываем совпавшие
      Dom.moduleChips.forEach(function (chip) {
        if (FilterEngine.matchesFilters(Utils.attrsOf(chip), false)) {
          kept.add(chip);
          chip.classList.remove('fm-compact-hidden');
        } else {
          chip.classList.add('fm-compact-hidden');
        }
      });

      // 2. Скрываем пустые строки
      const bodyRows = Dom.grid.querySelectorAll('tbody tr');
      bodyRows.forEach(function (tr) {
        let hasKept = false;
        tr.querySelectorAll('.fm-chip').forEach(function (c) {
          if (kept.has(c)) hasKept = true;
        });
        tr.classList.toggle('fm-compact-hidden', !hasKept);
      });

      // 3. Скрываем пустые колонки
      const headerRow = Dom.grid.querySelector('thead tr');
      if (!headerRow) return;

      const colCount = headerRow.children.length;
      const colHasKept = new Array(colCount).fill(false);
      colHasKept[0] = true; // Первый столбец (заголовки строк) всегда виден

      bodyRows.forEach(function (tr) {
        const cells = tr.children;
        for (let i = 1; i < cells.length; i++) {
          cells[i].querySelectorAll('.fm-chip').forEach(function (c) {
            if (kept.has(c)) colHasKept[i] = true;
          });
        }
      });

      for (let i = 1; i < colCount; i++) {
        const hidden = !colHasKept[i];
        if (headerRow.children[i]) {
          headerRow.children[i].classList.toggle('fm-compact-hidden', hidden);
        }
        bodyRows.forEach(function (tr) {
          if (tr.children[i]) {
            tr.children[i].classList.toggle('fm-compact-hidden', hidden);
          }
        });
      }

      // 4. Пересчитываем сетку с учётом скрытых чипсов
      Layout.calculateRowHeights();
      Layout.applyChipLineClamp();
    },

    clearCompactView: function () {
      // Показываем все чипсы, строки и колонки
      Dom.grid.querySelectorAll('.fm-compact-hidden').forEach(function (el) {
        el.classList.remove('fm-compact-hidden');
      });
      // Пересчитываем сетку обратно
      Layout.calculateRowHeights();
      Layout.applyChipLineClamp();
    }
  };

  // =========================================================================
  // 6. VIEW — Отрисовка (Render) и обновление интерфейса
  // =========================================================================
  const View = {
    updateStripCounts: function () {
      // 1. Собираем видимые чипсы (DOM-элементы), прошедшие фильтр
      const visibleChips = [];
      Dom.moduleChips.forEach(function (c) {
        if (FilterEngine.matchesFilters(Utils.attrsOf(c), !State.compactMode)) {
          visibleChips.push(c);
        }
      });

      // 2. Считаем точное кол-во чипсов по строкам и колонкам (если uniqCounts)
      const rowCounts = {};
      const colCounts = {};

      if (State.uniqCounts) {
        const headerTr = Dom.grid.querySelector('thead tr');
        visibleChips.forEach(function (c) {
          const td = c.closest('td');
          if (!td) return;
          const tr = td.closest('tr');
          if (!tr) return;

          // Считаем по строкам
          const rowTh = tr.querySelector('th');
          if (rowTh) {
            const btn = rowTh.querySelector('.fm-hdr-btn');
            if (btn && btn.dataset.value) {
              const rVal = btn.dataset.value;
              rowCounts[rVal] = (rowCounts[rVal] || 0) + 1;
            }
          }

          // Считаем по колонкам
          if (headerTr) {
            const colIndex = Array.from(tr.children).indexOf(td);
            if (colIndex > 0 && headerTr.children[colIndex]) {
              const btn = headerTr.children[colIndex].querySelector('.fm-hdr-btn');
              if (btn && btn.dataset.value) {
                const cVal = btn.dataset.value;
                colCounts[cVal] = (colCounts[cVal] || 0) + 1;
              }
            }
          }
        });
      }

      // 3. Обновляем текст счётчиков
      Dom.filterChips.forEach(function (chip) {
        const dim = chip.dataset.strip;
        const val = chip.dataset.value;
        const isSelected = State.selected[dim].include.has(val) || State.selected[dim].exclude.has(val);

        const isHdr = chip.classList.contains('fm-hdr-btn');
        const isRow = isHdr && chip.closest('tbody') !== null;

        let count = 0;
        let anyMatch = false;

        if (State.uniqCounts && isHdr) {
          // Если это шапка строки/колонки и флаг включен — берём посчитанное из DOM
          count = isRow ? (rowCounts[val] || 0) : (colCounts[val] || 0);
          // anyMatch проверяем, чтобы не блокировать клик, если чипсы есть, но они "пересекаются"
          anyMatch = visibleChips.some(function (c) {
            return (Utils.attrsOf(c)[dim] || []).indexOf(val) >= 0;
          });
        } else {
          // Старое поведение для strip-чипов и при выключенном флаге
          const seenModules = new Set();
          visibleChips.forEach(function (c) {
            const a = Utils.attrsOf(c);
            if ((a[dim] || []).indexOf(val) >= 0) {
              anyMatch = true;
              // Если это strip-чип, считаем УНИКАЛЬНЫЕ модули, чтобы избежать дублей
              const isHdrChip = c.classList.contains('fm-hdr-btn');
              if (!isHdrChip) {
                const modId = c.dataset.module || c; // fallback на сам DOM-элемент
                if (!seenModules.has(modId)) {
                  seenModules.add(modId);
                  count++;
                }
              } else {
                count++; // Для шапок при выключенном флаге считаем просто количество чипсов
              }
            }
          });
        }

        const countEl = chip.querySelector('.fm-chip-count');
        if (countEl) countEl.textContent = count;

        if (!anyMatch && !isSelected) {
          chip.style.opacity = '0.4';
          chip.style.pointerEvents = 'none';
          chip.style.cursor = 'default';
          if (State.hovered[dim] === val) State.hovered[dim] = null;
        } else {
          chip.style.opacity = '1';
          chip.style.pointerEvents = 'auto';
          chip.style.cursor = 'pointer';
        }
      });
    },

    updateCounter: function () {
      if (!Dom.counterEl) return;
      const total = Dom.moduleChips.length;

      let hasSelected = false, hasHovered = false;
      State.STRIPS.forEach(function (k) {
        if (State.selected[k].include.size || State.selected[k].exclude.size) hasSelected = true;
        if (State.hovered[k]) hasHovered = true;
      });

      let shown = 0;
      Dom.moduleChips.forEach(function (c) {
        if (FilterEngine.matchesFilters(Utils.attrsOf(c), !State.compactMode)) shown++;
      });

      if (!hasSelected && !hasHovered) {
        Dom.counterEl.textContent = (State.compactMode ? 'Показано: ' : 'Выбрано: ') + total + ' из ' + total + ' модулей';
        if (Dom.resetBtn) Dom.resetBtn.disabled = true;
        return;
      }

      if (State.compactMode) {
        Dom.counterEl.textContent = 'Показано: ' + shown + ' из ' + total + ' модулей';
      } else {
        const prefix = hasHovered ? 'Будет выбрано: ' : 'Выбрано: ';
        Dom.counterEl.textContent = prefix + shown + ' из ' + total + ' модулей';
      }

      if (Dom.resetBtn) Dom.resetBtn.disabled = false;
    },

    render: function () {
      const isAnyFilterActive = State.STRIPS.some(k =>
        State.selected[k].include.size || State.selected[k].exclude.size || State.hovered[k]
      );

      const hasHovered = State.STRIPS.some(k => State.hovered[k]);
      const hasPositiveFilters = State.STRIPS.some(k =>
        State.selected[k].include.size > 0 || State.hovered[k]
      );
      const onlyExclude = isAnyFilterActive && !hasPositiveFilters;

      // 1. Раскраска чипсов
      Dom.moduleChips.forEach(function (chip) {
        const a = Utils.attrsOf(chip);
        const mSel = FilterEngine.matchesFilters(a, false);
        let mHov = true;

        if (hasHovered) {
          for (let i = 0; i < State.STRIPS.length; i++) {
            const k = State.STRIPS[i];
            if (State.hovered[k] && a[k].indexOf(State.hovered[k]) < 0) {
              mHov = false;
              break;
            }
          }
        }

        chip.classList.remove('is-highlight', 'is-preview-add', 'is-preview-drop', 'is-dimmed');

        if (isAnyFilterActive) {
          if (hasHovered) {
            if (mSel && mHov) chip.classList.add('is-highlight');
            else if (!mSel && mHov) chip.classList.add('is-preview-add');
            else if (mSel && !mHov) chip.classList.add('is-preview-drop');
            else chip.classList.add('is-dimmed');
          } else if (onlyExclude) {
            if (!mSel) chip.classList.add('is-dimmed');
          } else {
            if (mSel) chip.classList.add('is-highlight');
            else chip.classList.add('is-dimmed');
          }
        }
      });

      // 2. Раскраска ячеек (td)
      Dom.cells.forEach(function (td) {
        const chips = td.querySelectorAll('.fm-chip');
        td.classList.remove('is-dimmed', 'is-cell-highlight', 'is-cell-preview-add');
        if (!isAnyFilterActive) return;

        if (onlyExclude) {
          let hasAlive = false;
          chips.forEach(function (c) {
            if (!c.classList.contains('is-dimmed')) hasAlive = true;
          });
          if (!hasAlive && chips.length > 0) td.classList.add('is-dimmed');
          return;
        }

        let hasHighlight = false, hasPreviewAdd = false;
        chips.forEach(function (c) {
          if (c.classList.contains('is-highlight')) hasHighlight = true;
          if (c.classList.contains('is-preview-add')) hasPreviewAdd = true;
        });

        if (hasHighlight) td.classList.add('is-cell-highlight');
        else if (hasPreviewAdd) td.classList.add('is-cell-preview-add');
        else td.classList.add('is-dimmed');
      });

      // 3. Обновление верхних фильтров
      Dom.filterChips.forEach(function (chip) {
        const t = chip.dataset.strip;
        const v = chip.dataset.value;
        chip.classList.toggle('is-active', State.selected[t].include.has(v));
        chip.classList.toggle('is-exclude', State.selected[t].exclude.has(v));
        chip.classList.toggle('is-peer', State.hovered[t] === v);
      });

      // 4. Компактный вид
      if (State.compactMode) {
        FilterEngine.applyCompactView();
      } else {
        FilterEngine.clearCompactView();
      }

      this.updateCounter();
      this.updateStripCounts();
    }
  };

  // =========================================================================
  // 7. APP — Инициализация и привязка событий
  // =========================================================================
  const App = {
    bindEvents: function () {
      // Клики по верхним фильтрам (include -> exclude -> reset)
      Dom.filterChips.forEach(function (chip) {
        const t = chip.dataset.strip;
        const v = chip.dataset.value;

        chip.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          const s = State.selected[t];

          if (s.include.has(v)) {
            s.include.delete(v);
            s.exclude.add(v);
          } else if (s.exclude.has(v)) {
            s.exclude.delete(v);
          } else {
            s.include.add(v);
          }
          View.render();
        });

        chip.addEventListener('mouseenter', function () { State.hovered[t] = v; View.render(); });
        chip.addEventListener('mouseleave', function () { State.hovered[t] = null; View.render(); });
      });

      // Переключатель компактного режима (счётчик)
      if (Dom.counterEl) {
        Dom.counterEl.style.cursor = 'pointer';
        Dom.counterEl.title = 'Нажмите, чтобы переключить компактный / полный вид таблицы';
        Dom.counterEl.addEventListener('click', function () {
          State.compactMode = !State.compactMode;
          View.render();
        });
      }

      // Кнопка сброса
      if (Dom.resetBtn) {
        Dom.resetBtn.addEventListener('click', function (e) {
          e.preventDefault();
          State.STRIPS.forEach(function (k) {
            State.selected[k].include.clear();
            State.selected[k].exclude.clear();
            State.hovered[k] = null;
          });
          State.compactMode = false;
          View.render();
        });
      }

      // Клавиша Esc
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        State.STRIPS.forEach(function (k) {
          State.selected[k].include.clear();
          State.selected[k].exclude.clear();
          State.hovered[k] = null;
        });
        State.compactMode = false;
        View.render();
      });
    },

    // --- Панель доступности ---
    createA11yPanel: function () {
      const firstStrip = Dom.root.querySelector('.fm-strip');
      if (!firstStrip) return false;
      if (Dom.root.querySelector('.fm-a11y-panel')) return true;

      const panel = document.createElement('div');
      panel.className = 'fm-a11y-panel';
      panel.innerHTML =
        '<label class="fm-a11y-expand-label">' +
        '<input type="checkbox" class="fm-a11y-expand-checkbox">' +
        '<span>Развернуть карту (со скроллом)</span>' +
        '</label>' +
        '<div class="fm-a11y-zoom-group">' +
        '<button type="button" class="fm-a11y-btn fm-a11y-zoom-out" title="Уменьшить шрифт">A−</button>' +
        '<button type="button" class="fm-a11y-btn fm-a11y-zoom-reset" title="Сбросить размер">Сброс</button>' +
        '<button type="button" class="fm-a11y-btn fm-a11y-zoom-in" title="Увеличить шрифт">A+</button>' +
        '</div>';

      firstStrip.parentNode.insertBefore(panel, firstStrip);

      const checkbox = panel.querySelector('.fm-a11y-expand-checkbox');
      const btnOut = panel.querySelector('.fm-a11y-zoom-out');
      const btnReset = panel.querySelector('.fm-a11y-zoom-reset');
      const btnIn = panel.querySelector('.fm-a11y-zoom-in');
      const self = this;

      checkbox.addEventListener('change', function () {
        State.expanded = checkbox.checked;
        Dom.root.classList.toggle('is-expanded', State.expanded);
        document.body.style.overflow = State.expanded ? 'hidden' : '';

        // Дождаться отрисовки нового layout и пересчитать высоты/перенос текста
        requestAnimationFrame(function () {
          Layout.calculateRowHeights();
          Layout.applyChipLineClamp();
        });
      });

      btnOut.addEventListener('click', function () { self.changeZoom(-1); });
      btnIn.addEventListener('click', function () { self.changeZoom(1); });
      btnReset.addEventListener('click', function () {
        checkbox.checked = false;
        State.expanded = false;
        Dom.root.classList.remove('is-expanded');
        document.body.style.overflow = '';
        self.setZoom(1);
      });

      return true;
    },

    changeZoom: function (dir) {
      const cur = State.fontScale;
      let idx = 0;
      for (let i = 0; i < ZOOM_LEVELS.length; i++) {
        if (ZOOM_LEVELS[i] >= cur) { idx = i; break; }
        idx = i;
      }
      let next = idx + dir;
      if (next < 0) next = 0;
      if (next >= ZOOM_LEVELS.length) next = ZOOM_LEVELS.length - 1;
      this.setZoom(ZOOM_LEVELS[next]);
    },

    setZoom: function (scale) {
      State.fontScale = scale;
      Dom.root.style.setProperty('--fm-zoom', String(scale));

      // Anticipatory growth: при зуме > 1 шаг шрифта — габариты идут на шаг вперёд.
      // При baseline (=1) и ниже — без опережения (визуально совпадает с дефолтом).
      let chipScale = scale;
      if (scale > 1) {
        const idx = zoomIndexFor(scale);
        chipScale = ZOOM_LEVELS[Math.min(idx + 1, ZOOM_LEVELS.length - 1)];
      }
      State.chipScale = chipScale;
      Dom.root.style.setProperty('--fm-chip-zoom', String(chipScale));

      Layout.calculateRowHeights();
      Layout.applyChipLineClamp();

      const btnOut = Dom.root.querySelector('.fm-a11y-zoom-out');
      const btnIn = Dom.root.querySelector('.fm-a11y-zoom-in');
      if (btnOut) btnOut.disabled = (scale <= ZOOM_MIN + 1e-6);
      if (btnIn) btnIn.disabled = (scale >= ZOOM_MAX - 1e-6);
    },

    init: function () {
      if (!Dom.init()) return false;

      Layout.restructureStrips();

      // Инициализация состояния из DOM
      State.STRIPS = (Dom.root.dataset.dims || '')
        .split(',')
        .map(function (s) { return s.trim(); })
        .filter(Boolean);
      if (State.STRIPS.length === 0) {
        State.STRIPS = ['actor', 'capability', 'layer', 'family'];
      }

      State.STRIPS.forEach(function (k) {
        State.selected[k] = { include: new Set(), exclude: new Set() };
        State.hovered[k] = null;
      });

      State.uniqCounts = Dom.root.dataset.uniqCounts === '1';
      State.rowDim = Dom.root.dataset.rowDim || '';
      State.colDim = Dom.root.dataset.colDim || '';

      Layout.calculateRowHeights();
      Layout.applyChipLineClamp();

      this.createA11yPanel();

      // Привязка событий и первая отрисовка
      this.bindEvents();
      View.render();

      console.log('[feature-map] initialized successfully');
      return true;
    }
  };

  // =========================================================================
  // 8. BOOTSTRAP — Точка входа (с поллингом для React)
  // =========================================================================
  if (!App.init()) {
    let timer = setInterval(function () {
      if (App.init()) {
        clearInterval(timer);
      }
    }, 200);
    setTimeout(function () { clearInterval(timer); }, 10000);
  }

})();