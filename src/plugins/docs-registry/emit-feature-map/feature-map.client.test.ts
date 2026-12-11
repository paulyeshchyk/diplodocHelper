/**
 * @jest-environment jsdom
 */
import { beforeEach, describe, expect, it } from '@jest/globals';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Feature Map Client: updateStripCounts', () => {
  beforeEach(() => {
    document.body.innerHTML = `
            <div data-feature-map data-uniq-counts="1" data-dims="family,layer">
                <div class="fm-strip" data-strip="family">
                    <button class="fm-chip fm-strip-chip" data-strip="family" data-value="f1">
                        <span class="fm-chip-count">0</span>
                    </button>
                </div>
                <table data-modules>
                    <thead>
                        <tr>
                            <th></th>
                            <th>
                                <button class="fm-hdr-btn" data-strip="layer" data-value="l1">
                                    <span class="fm-chip-count">0</span>
                                </button>
                            </th>
                            <th>
                                <button class="fm-hdr-btn" data-strip="layer" data-value="l2">
                                    <span class="fm-chip-count">0</span>
                                </button>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <th>
                                <button class="fm-hdr-btn" data-strip="family" data-value="f1">
                                    <span class="fm-chip-count">0</span>
                                </button>
                            </th>
                            <!-- Модуль 1: имеет family=f1 и layer=l1 -->
                            <td>
                                <a class="fm-chip" data-module="m1" data-attrs='{"family":["f1"],"layer":["l1"]}'></a>
                            </td>
                            <!-- Модуль 1: имеет family=f1 и layer=l2 (тот же модуль, другой слой) -->
                            <td>
                                <a class="fm-chip" data-module="m1" data-attrs='{"family":["f1"],"layer":["l2"]}'></a>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        `;

    const clientCode = fs.readFileSync(path.resolve(__dirname, './feature-map.client.js'), 'utf8');
    eval(clientCode);
  });

  it('должен считать физические чипсы для строк и колонок', () => {
    // В строке f1 должно быть 2 чипса (по одному в l1 и l2)
    const rowCount = document.querySelector('tbody .fm-hdr-btn .fm-chip-count')?.textContent;
    expect(rowCount).toBe('2');

    // В колонке l1 должен быть 1 чипс
    const col1Count = document.querySelectorAll('thead .fm-hdr-btn')[0].querySelector('.fm-chip-count')?.textContent;
    expect(col1Count).toBe('1');

    // В колонке l2 должен быть 1 чипс
    const col2Count = document.querySelectorAll('thead .fm-hdr-btn')[1].querySelector('.fm-chip-count')?.textContent;
    expect(col2Count).toBe('1');

    // Верхний strip-чип (f1) должен показать 1, так как это ОДИН уникальный модуль (m1)
    const stripCount = document.querySelector('.fm-strip .fm-chip-count')?.textContent;
    expect(stripCount).toBe('1');
  });
});