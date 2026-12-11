const vscode = require('vscode');

class TableStrategyResolver {
  /**
   * Определяет тип операции для существующей таблицы
   * @param {{
   *   detectedRows: number,
   *   detectedCols: number,
   *   targetRows: number,
   *   targetCols: number
   * }} params
   * @returns {Promise<'insert-rows' | 'insert-cols' | 'insert-rows-and-cols' | undefined>}
   */
  static async resolve(params) {
    const { targetRows, targetCols } = params;

    // 1. Детерминированный выбор по нулевому значению (например, пользователь ввёл "3x0" или "0x2")
    if (targetRows > 0 && targetCols === 0) {
      return 'insert-rows';
    }
    if (targetCols > 0 && targetRows === 0) {
      return 'insert-cols';
    }

    // 2. Если оба числа > 0 — даём пользователю явный контроль через QuickPick
    const items = [
      {
        label: `$(add) Добавить строки (${targetRows} шт.)`,
        description: 'Вставить новые строки ниже выделения',
        strategy: 'insert-rows',
      },
      {
        label: `$(split-horizontal) Добавить столбцы (${targetCols} шт.)`,
        description: 'Вставить новые колонки правее выделения',
        strategy: 'insert-cols',
      },
      {
        label: `$(table) Добавить и строки (${targetRows}), и столбцы (${targetCols})`,
        description: 'Расширить таблицу в обоих направлениях',
        strategy: 'insert-rows-and-cols',
      },
    ];

    const picked = await vscode.window.showQuickPick(items, {
      placeHolder: 'Выберите способ применения изменений к текущей таблице',
    });

    // @ts-ignore
    return picked?.strategy;
  }
}

module.exports = { TableStrategyResolver };