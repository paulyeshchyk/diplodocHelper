// @ts-nocheck

(function () {
  'use strict';

  // =========================================================================
  // 1. STATE — Единственный источник правды (данные)
  // =========================================================================
  const State = {
    STRIPS: [],
    selected: {}, // { [dim]: { include: Set, exclude: Set } }
    hovered: {},  // { [dim]: string | null }
    compactMode: false,
  };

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

  // =========================================================================
  // 4. LAYOUT — Геометрия таблицы и обрезка текста (Line Clamp)
  // =========================================================================
  const Layout = {
    calculateRowHeights: function () {
      let maxRows = 1;
      Dom.cells.forEach(function (td) {
        const chips = td.querySelectorAll('.fm-chip');
        const count = chips.length;
        if (count > 0) {
          const cols = Math.ceil(Math.sqrt(count));
          const rows = Math.ceil(count / cols);
          td.style.setProperty('--fm-cell-cols', cols);
          if (rows > maxRows) maxRows = rows;
        }
      });
      
      const rowHeight = Math.max(60, maxRows * 26 + 10);
      Dom.root.style.setProperty('--fm-row-height', rowHeight + 'px');
    },

    applyChipLineClamp: function () {
      void Dom.root.offsetHeight; // Форсируем reflow

      Dom.cells.forEach(function (td) {
        const chipsInCell = td.querySelectorAll('.fm-chip');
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
          
          // Оборачиваем текст при первом запуске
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
    }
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
      
      Dom.moduleChips.forEach(function (chip) {
        // ВАЖНО: useHover = false, чтобы таблица не прыгала при наведении
        if (FilterEngine.matchesFilters(Utils.attrsOf(chip), false)) {
          kept.add(chip);
        }
      });

      // Скрываем строки
      const bodyRows = Dom.grid.querySelectorAll('tbody tr');
      bodyRows.forEach(function (tr) {
        let hasKept = false;
        tr.querySelectorAll('.fm-chip').forEach(function (c) {
          if (kept.has(c)) hasKept = true;
        });
        tr.classList.toggle('fm-compact-hidden', !hasKept);
      });

      // Скрываем колонки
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
    },

    clearCompactView: function () {
      Dom.grid.querySelectorAll('.fm-compact-hidden').forEach(function (el) {
        el.classList.remove('fm-compact-hidden');
      });
    }
  };

  // =========================================================================
  // 6. VIEW — Отрисовка (Render) и обновление интерфейса
  // =========================================================================
  const View = {
    updateStripCounts: function () {
      const visibleModules = [];
      Dom.moduleChips.forEach(function (c) {
        if (FilterEngine.matchesFilters(Utils.attrsOf(c), !State.compactMode)) {
          visibleModules.push(Utils.attrsOf(c));
        }
      });

      Dom.filterChips.forEach(function (chip) {
        const dim = chip.dataset.strip;
        const val = chip.dataset.value;
        let count = 0;

        visibleModules.forEach(function (a) {
          if (a[dim] && a[dim].indexOf(val) >= 0) count++;
        });

        const countEl = chip.querySelector('.fm-chip-count');
        if (countEl) countEl.textContent = count;

        const isSelected = State.selected[dim].include.has(val) || State.selected[dim].exclude.has(val);

        if (count === 0 && !isSelected) {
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

    init: function () {
      if (!Dom.init()) return false;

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

      // Первичная верстка и расчёты
      Layout.calculateRowHeights();
      Layout.applyChipLineClamp();
      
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