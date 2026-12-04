// @ts-nocheck

// TODO(step-3): функции ниже дублируют FeatureMap_Filter_Engine.ts.
// При переходе client.js → client.ts (через esbuild-бандл) заменить:
//   attrsOf(chip)          → FeatureMap_Filter_Engine.attrsOf(chip.dataset)
//   needs(k)               → FeatureMap_Filter_Engine.needs(state, k)
//   chipMatches(chip)      → (удалить, dead code)
//   anyActive()            → FeatureMap_Filter_Engine.anyActive(state)
//   inline chip-class      → FeatureMap_Filter_Engine.computeChipClass(attrs, state)
//   inline cell-class      → FeatureMap_Filter_Engine.computeCellClass(attrs[], state)
//   inline counter         → FeatureMap_Filter_Engine.computeVisibility(attrs[], state)
// Контракт зафиксирован тестами 57.3#01..#27.

(function () {
  function init() {
    var root = document.querySelector('[data-feature-map]');
    if (!root) {
      // Diplodoc (React) ещё не отрисовал таблицу — ждём
      return false;
    }

    // Защита от повторного запуска, если скрипт вызовется ещё раз
    if (root.dataset.fmInit === '1') return true;
    root.dataset.fmInit = '1';

    console.log('[feature-map] root found, initializing...');

    // Phase B: измерения из data-dims на root. Fallback — legacy 4 для
    // старого закешированного HTML без data-dims.
    var STRIPS = (root.dataset.dims || '')
      .split(',')
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
    if (STRIPS.length === 0) {
      STRIPS = ['actor', 'capability', 'layer', 'family'];
    }

    var selected = {}, hovered = {};
    STRIPS.forEach(function (k) { selected[k] = new Set(); hovered[k] = null; });

    var filterChips = root.querySelectorAll('[data-strip][data-value]');
    var grid = root.querySelector('[data-modules]');
    if (!grid) {
      console.warn('[feature-map] grid [data-modules] not found inside root');
      return true; // root есть, но таблицы нет — значит что-то не так с HTML
    }

    var moduleChips = grid.querySelectorAll('.fm-chip');
    var cells = grid.querySelectorAll('td');
    var counterEl = root.querySelector('.fm-counter');
    var resetBtn = root.querySelector('.fm-reset-all');

    // --- Расчёт высоты и колонок для "Таблицы Менделеева" ---
    var maxRows = 1;
    cells.forEach(function (td) {
      var chips = td.querySelectorAll('.fm-chip');
      var count = chips.length;

      if (count > 0) {
        // Строим квадрат: сколько колонок нужно?
        var cols = Math.ceil(Math.sqrt(count));
        // Сколько рядов получится при таком количестве колонок?
        var rows = Math.ceil(count / cols);

        // Записываем количество колонок в CSS-переменную для этой конкретной ячейки
        td.style.setProperty('--fm-cell-cols', cols);

        if (rows > maxRows) maxRows = rows;
      }
    });

    function updateStripCounts() {
      // 1. Собираем видимые модули
      var visibleModules = [];
      moduleChips.forEach(function (c) {
        var a = attrsOf(c);
        var mSel = true, mHov = true;
        for (var i = 0; i < STRIPS.length; i++) {
          var k = STRIPS[i];
          if (selected[k].size) {
            selected[k].forEach(function (x) {
              if (a[k].indexOf(x) < 0) mSel = false;
            });
          }
          if (hovered[k]) {
            if (a[k].indexOf(hovered[k]) < 0) mHov = false;
          }
        }
        if (mSel && mHov) visibleModules.push(a);
      });

      // 2. Пересчитываем и обновляем чипсы
      filterChips.forEach(function (chip) {
        var dim = chip.dataset.strip;
        var val = chip.dataset.value;
        var count = 0;

        visibleModules.forEach(function (a) {
          if (a[dim] && a[dim].indexOf(val) >= 0) count++;
        });

        var countEl = chip.querySelector('.fm-chip-count');
        if (countEl) {
          countEl.textContent = count;
        }

        // 3. Управляем состояниями и событиями
        if (count === 0) {
          chip.style.opacity = '0.4';
          chip.style.pointerEvents = 'none';  // Отключаем события
          chip.style.cursor = 'default';

          // Защита от "зависшего" ховера
          if (hovered[dim] === val) {
            hovered[dim] = null;
          }
        } else {
          chip.style.opacity = '1';
          chip.style.pointerEvents = 'auto';  // ВОССТАНАВЛИВАЕМ события
          chip.style.cursor = 'pointer';
        }
      });
    }


    // Высота строки: примерно 24px на один ряд чипов + отступы (минимум 60px)
    var rowHeight = Math.max(60, maxRows * 26 + 10);
    root.style.setProperty('--fm-row-height', rowHeight + 'px');
    // ---------------------------------------------

    console.log('[feature-map] found: filterChips=' + filterChips.length +
      ' moduleChips=' + moduleChips.length +
      ' cells=' + cells.length +
      ' (row height: ' + rowHeight + 'px)');

    function attrsOf(chip) {
      // Phase C: source of truth — data-attrs (JSON). Legacy individual
      // data-actor/cap/layer/family больше не генерируются — fallback
      // удалён. На старом закешированном HTML чип получит пустые attrs
      // и просто не будет участвовать в фильтрации по hover/selected
      // (сетка и strips при этом рендерятся).
      var source = null;
      if (chip.dataset.attrs) {
        try { source = JSON.parse(chip.dataset.attrs); }
        catch (e) { source = null; }
      }
      if (!source) source = {};
      var result = {};
      for (var i = 0; i < STRIPS.length; i++) {
        var k = STRIPS[i];
        var v = source[k];
        result[k] = Array.isArray(v) ? v : [];
      }
      return result;
    }


    function needs(k) {
      var s = new Set(selected[k]);
      if (hovered[k]) s.add(hovered[k]);
      return s;
    }

    function chipMatches(chip) {
      var a = attrsOf(chip);
      for (var i = 0; i < STRIPS.length; i++) {
        var k = STRIPS[i];
        var need = needs(k);
        if (!need.size) continue;
        var have = a[k], ok = true;
        need.forEach(function (x) { if (have.indexOf(x) < 0) ok = false; });
        if (!ok) return false;
      }
      return true;
    }

    function anyActive() {
      for (var i = 0; i < STRIPS.length; i++) {
        if (selected[STRIPS[i]].size || hovered[STRIPS[i]]) return true;
      }
      return false;
    }

    function updateCounter() {
      if (!counterEl) return;
      var total = moduleChips.length;

      var hasSelected = false, hasHovered = false;
      STRIPS.forEach(function (k) {
        if (selected[k].size) hasSelected = true;
        if (hovered[k]) hasHovered = true;
      });

      if (!hasSelected && !hasHovered) {
        counterEl.textContent = 'Показано: ' + total + ' модулей';
        if (resetBtn) resetBtn.disabled = true;
        return;
      }

      var stateSel = {}, stateHov = {};
      STRIPS.forEach(function (k) {
        stateSel[k] = selected[k];
        stateHov[k] = new Set(hovered[k] ? [hovered[k]] : []);
      });

      var shown = 0;
      moduleChips.forEach(function (c) {
        var a = attrsOf(c);
        var mSel = true, mHov = true;

        STRIPS.forEach(function (k) {
          if (stateSel[k].size) {
            stateSel[k].forEach(function (x) { if (a[k].indexOf(x) < 0) mSel = false; });
          }
          if (stateHov[k].size) {
            stateHov[k].forEach(function (x) { if (a[k].indexOf(x) < 0) mHov = false; });
          }
        });

        if (mSel && mHov) shown++;
      });

      var prefix = hasHovered ? 'Будет показано: ' : 'Показано: ';
      counterEl.textContent = prefix + shown + ' из ' + total + ' модулей';
      if (resetBtn) resetBtn.disabled = false;
    }

    function render() {
      var active = anyActive();
      var hasHovered = false;
      STRIPS.forEach(function (k) { if (hovered[k]) hasHovered = true; });

      // 1. Обработка чипов модулей
      moduleChips.forEach(function (chip) {
        var a = attrsOf(chip);
        var mSel = true, mHov = true;

        STRIPS.forEach(function (k) {
          if (selected[k].size) {
            selected[k].forEach(function (x) { if (a[k].indexOf(x) < 0) mSel = false; });
          }
          if (hovered[k]) {
            if (a[k].indexOf(hovered[k]) < 0) mHov = false;
          }
        });

        chip.classList.remove('is-highlight', 'is-preview-add', 'is-preview-drop', 'is-dimmed');

        if (active) {
          if (hasHovered) {
            if (mSel && mHov) chip.classList.add('is-highlight');
            else if (!mSel && mHov) chip.classList.add('is-preview-add'); // Добавится
            else if (mSel && !mHov) chip.classList.add('is-preview-drop'); // Исчезнет
            else chip.classList.add('is-dimmed');
          } else {
            if (mSel) chip.classList.add('is-highlight');
            else chip.classList.add('is-dimmed');
          }
        }
      });

      // 2. Обработка самих ячеек (td)
      cells.forEach(function (td) {
        var chips = td.querySelectorAll('.fm-chip');
        td.classList.remove('is-dimmed', 'is-cell-highlight', 'is-cell-preview-add');

        if (!active) return;

        var hasHighlight = false, hasPreviewAdd = false;
        chips.forEach(function (c) {
          if (c.classList.contains('is-highlight')) hasHighlight = true;
          if (c.classList.contains('is-preview-add')) hasPreviewAdd = true;
        });

        if (hasHighlight) {
          td.classList.add('is-cell-highlight');
        } else if (hasPreviewAdd) {
          td.classList.add('is-cell-preview-add');
        } else {
          td.classList.add('is-dimmed'); // Всё остальное становится единым серым
        }
      });

      // 3. Обновление кнопок фильтров
      filterChips.forEach(function (chip) {
        var t = chip.dataset.strip, v = chip.dataset.value;
        chip.classList.toggle('is-active', selected[t].has(v));
        chip.classList.toggle('is-peer', hovered[t] === v);
      });

      updateCounter();
      updateStripCounts();
    }

    // --- клики и hover на фильтрах
    filterChips.forEach(function (chip) {
      var t = chip.dataset.strip, v = chip.dataset.value;

      chip.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        console.log('[feature-map] click filter:', t, '=', v);
        if (selected[t].has(v)) selected[t].delete(v); else selected[t].add(v);
        render();
      });
      chip.addEventListener('mouseenter', function () { hovered[t] = v; render(); });
      chip.addEventListener('mouseleave', function () { hovered[t] = null; render(); });
    });

    // --- сброс
    if (resetBtn) {
      resetBtn.addEventListener('click', function (e) {
        e.preventDefault();
        console.log('[feature-map] reset');
        STRIPS.forEach(function (k) { selected[k].clear(); hovered[k] = null; });
        render();
      });
    }

    // --- Esc
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      console.log('[feature-map] escape reset');
      STRIPS.forEach(function (k) { selected[k].clear(); hovered[k] = null; });
      render();
    });

    render();
    return true;
  }

  // Пытаемся запуститься сразу, если не выходит — опрашиваем DOM каждые 200 мс
  if (!init()) {
    var timer = setInterval(function () {
      if (init()) {
        clearInterval(timer);
      }
    }, 200);

    // Защита от бесконечного цикла (10 секунд)
    setTimeout(function () { clearInterval(timer); }, 10000);
  }
})();