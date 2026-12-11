# План миграции Feature Map на ES-модули (TypeScript + esbuild)

## 1. Анализ целевой среды и выбор стратегии интеграции

Прежде чем писать код, нужно определить, как именно скрипт будет попадать на страницу. У Diplodoc есть два ключевых механизма, которые нам подходят:

*   **Стандартное подключение ресурсов** (`.yfm` -> `resources.script`). Это самый простой путь, но он требует флага `--allow-custom-resources` при сборке и, судя по документации, свободное подключение JS разрешено только в статических сборках[reference:0][reference:1]. Скрипт подключается как обычный `<script>` (не `type="module"`), поэтому ES-модули нужно будет собрать в один бандл (IIFE или UMD).
*   **Diplodoc Extensions API** (хуки `BeforeAnyRun`, `Dump` и сервис `meta`). Это более глубокий и «правильный» путь. Мы можем использовать расширение, чтобы программно добавлять скрипты и стили в метаданные страницы через `metaService.addResources()`[reference:2][reference:3]. Это позволит избежать ручного редактирования `.yfm` и даст больше контроля.

**Рекомендация:** Начать с первого варианта (проще), но заложить архитектуру так, чтобы второй вариант (через Extensions API) можно было внедрить позже без переписывания клиентского кода.

## 2. Настройка сборки (esbuild)

Поскольку браузеры (и Diplodoc в частности) не всегда готовы нативно исполнять множество мелких ES-модулей, нам нужен сборщик. `esbuild` идеально подходит: он быстрый и умеет собирать всё в один файл.

**Шаг 2.1. Структура проекта**

Предлагается следующая структура исходников:

```text
src/
  client/
    ├── index.ts          # Точка входа (bootstrap)
    ├── app.ts            # Инициализация и связывание модулей
    ├── state.ts          # Глобальное состояние (State)
    ├── dom.ts            # Кэш DOM-элементов (Dom)
    ├── utils.ts          # Вспомогательные функции (Utils)
    ├── layout.ts         # Геометрия и Line Clamp (Layout)
    ├── filter-engine.ts  # Логика фильтрации (FilterEngine)
    ├── view.ts           # Рендеринг (View)
    └── events.ts         # Привязка событий (App.bindEvents)
  core/
    └── FeatureMap_Filter_Engine.ts # Ваш существующий движок (импортируется в client)
```

**Шаг 2.2. Конфигурация esbuild**

В `package.json` добавляется скрипт сборки. Важно собрать код в формате `iife` (Immediately Invoked Function Expression), чтобы он не засорял глобальную область видимости при подключении обычным тегом `<script>`.

```json
{
  "scripts": {
    "build:client": "esbuild src/client/index.ts --bundle --minify --format=iife --target=es2017 --outfile=docs/_assets/feature-map.client.js"
  }
}
```

*   `--bundle`: собирает все импорты в один файл.
*   `--minify`: сжимает код.
*   `--format=iife`: оборачивает всё в функцию, изолируя область видимости.
*   `--target=es2017`: обеспечивает совместимость с большинством браузеров.

## 3. Рефакторинг кода (Уровень 3)

Теперь нужно превратить объекты из Уровня 1 в отдельные модули.

**Шаг 3.1. `state.ts`**

```typescript
// state.ts
export interface FilterState {
  STRIPS: string[];
  selected: Record<string, { include: Set<string>; exclude: Set<string> }>;
  hovered: Record<string, string | null>;
  compactMode: boolean;
}

export const State: FilterState = {
  STRIPS: [],
  selected: {},
  hovered: {},
  compactMode: false,
};
```

**Шаг 3.2. `dom.ts`**

```typescript
// dom.ts
export const Dom = {
  root: null as HTMLElement | null,
  grid: null as HTMLElement | null,
  filterChips: [] as NodeListOf<HTMLElement>,
  moduleChips: [] as NodeListOf<HTMLElement>,
  cells: [] as NodeListOf<HTMLElement>,
  counterEl: null as HTMLElement | null,
  resetBtn: null as HTMLButtonElement | null,

  init(): boolean {
    this.root = document.querySelector('[data-feature-map]');
    if (!this.root || this.root.dataset.fmInit === '1') return false;
    this.root.dataset.fmInit = '1';

    this.grid = this.root.querySelector('[data-modules]');
    if (!this.grid) return false;

    this.filterChips = this.root.querySelectorAll('[data-strip][data-value]');
    this.moduleChips = this.grid.querySelectorAll('.fm-chip');
    this.cells = this.grid.querySelectorAll('td');
    this.counterEl = this.root.querySelector('.fm-counter');
    this.resetBtn = this.root.querySelector('.fm-reset-all');
    return true;
  },
};
```

**Шаг 3.3. `utils.ts` (и интеграция с `FeatureMap_Filter_Engine`)**

Здесь мы используем ваш существующий движок. Важно, чтобы `FeatureMap_Filter_Engine` был экспортирован как ES-модуль (или мы могли его импортировать).

```typescript
// utils.ts
import { FeatureMap_Filter_Engine } from '../../core/FeatureMap_Filter_Engine';

export const Utils = {
  attrsOf(chip: HTMLElement) {
    // ... парсинг data-attrs, как в Уровне 1 ...
    // Или, если движок уже умеет это делать:
    return FeatureMap_Filter_Engine.attrsOf(chip.dataset);
  },
};
```

**Шаг 3.4. `layout.ts`, `filter-engine.ts`, `view.ts`**

Этот шаг — механический перенос логики из соответствующих объектов Уровня 1 в отдельные файлы с добавлением `export`.

**Шаг 3.5. `app.ts` (связывание)**

```typescript
// app.ts
import { Dom } from './dom';
import { State } from './state';
import { Layout } from './layout';
import { View } from './view';
import { bindEvents } from './events';

export function init(): boolean {
  if (!Dom.init()) return false;

  State.STRIPS = /* ... парсинг data-dims ... */;

  State.STRIPS.forEach((k) => {
    State.selected[k] = { include: new Set(), exclude: new Set() };
    State.hovered[k] = null;
  });

  Layout.calculateRowHeights();
  Layout.applyChipLineClamp();
  bindEvents();
  View.render();

  console.log('[feature-map] initialized successfully');
  return true;
}
```

**Шаг 3.6. `index.ts` (точка входа с поллингом)**

```typescript
// index.ts
import { init } from './app';

if (!init()) {
  let timer = setInterval(() => {
    if (init()) {
      clearInterval(timer);
    }
  }, 200);
  setTimeout(() => clearInterval(timer), 10000);
}
```

## 4. Интеграция с Diplodoc

### Вариант А: Пост-обработка (Самый простой)

1.  Соберите бандл командой `npm run build:client`.
2.  Убедитесь, что файл `docs/_assets/feature-map.client.js` существует.
3.  Добавьте в `docs/.yfm`:

    ```yaml
    resources:
      script:
        - _assets/feature-map.client.js
    ```

4.  При сборке используйте флаг `--allow-custom-resources`.

### Вариант Б: Использование Meta Service (Рекомендуемый)

Если вы хотите автоматизировать добавление скрипта и избежать ручного редактирования `.yfm`, можно написать небольшое расширение для Diplodoc.

1.  Создайте файл расширения (например, `extension.ts`):

    ```typescript
    import { getBaseHooks, getMetaHooks, Build, Run } from 'diplodoc/extensions';

    export class FeatureMapExtension {
      apply(program: Build) {
        getBaseHooks(program).BeforeAnyRun.tap('FeatureMapExtension', (run: Run) => {
          const { meta } = run;

          // Добавляем скрипт и стили ко всем страницам
          // (или можно фильтровать по пути, если нужно только для определенных страниц)
          meta.addResources('**/*.md', { // '**/*.md' — это условный путь
            script: ['_assets/feature-map.client.js'],
            style: ['_assets/feature-map.css'],
          });
        });
      }
    }
    ```

2.  Зарегистрируйте расширение в конфигурации Diplodoc.

Этот подход использует `metaService.addResources`, который является частью Meta Service[reference:4][reference:5]. Он позволяет управлять ресурсами (скриптами и стилями) централизованно.

## 5. Тестирование и валидация

1.  **Юнит-тесты:** Убедитесь, что `FeatureMap_Filter_Engine.test.ts` проходит после рефакторинга (он не должен пострадать, так как это отдельный модуль).
2.  **Интеграционные тесты:** Соберите документацию (`npm run build`) и проверьте:
    *   Скрипт и стили подключаются на странице.
    *   Инициализация `[data-feature-map]` происходит корректно.
    *   Фильтрация, компактный режим и Line Clamp работают как раньше.
3.  **Проверка CSP:** Если в проекте настроены строгие правила Content-Security-Policy, убедитесь, что скрипт не блокируется. Возможно, потребуется добавить `'nonce-...'` или хэш в конфигурацию `meta.addResources`[reference:6].

## 6. Постепенное внедрение (Стратегия)

1.  **Этап 1:** Выполните рефакторинг кода в `src/` (Уровень 3), но пока собирайте бандл вручную и подключайте его через `.yfm` (Вариант А). Это позволит проверить работоспособность без риска сломать сборку Diplodoc.
2.  **Этап 2:** После успешного тестирования внедрите расширение (Вариант Б) и удалите ручную запись из `.yfm`.
3.  **Этап 3 (Опционально):** Если в будущем Diplodoc начнет поддерживать `<script type="module">` нативно, можно будет перейти на прямую загрузку ES-модулей без бандла, но пока это не обязательно.