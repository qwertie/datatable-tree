import { describe, expect, test } from 'vitest';

import { ListVirtualizer } from '../ListVirtualizer.js';

describe('ListVirtualizer.buildPlan', () => {
    test('collapses contiguous non-visible items', () => {
        const virtualizer = new ListVirtualizer<number, number>({
            height: 10,
            onVisibilityChange: () => {},
        });
        const items = [0, 1, 2, 3].map((item, index) => ({
            item,
            key: index,
            index,
            reactKey: index,
        }));
        virtualizer.visible = new Set([1]);

        const plan = virtualizer.buildPlan(items);

        expect(plan).toEqual([
            { real: false, height: 10, key: 'gap-0-1', keys: [0] },
            { real: true, item: 1, key: 1, index: 1, reactKey: 1 },
            { real: false, height: 20, key: 'gap-2-2', keys: [2, 3] },
        ]);
    });

    test('does not virtualize items with height=false', () => {
        const virtualizer = new ListVirtualizer<{ id: number }, number>({
            height: item => (item.id === 2 ? false : 20),
            onVisibilityChange: () => {},
        });
        const items = [0, 1, 2, 3].map((id, index) => ({
            item: { id },
            key: id,
            index,
            reactKey: id,
        }));

        const plan = virtualizer.buildPlan(items);

        expect(plan).toEqual([
            { real: false, height: 40, key: 'gap-0-2', keys: [0, 1] },
            { real: true, item: { id: 2 }, key: 2, index: 2, reactKey: 2 },
            { real: false, height: 20, key: 'gap-3-1', keys: [3] },
        ]);
    });
});
