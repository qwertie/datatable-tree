// Integration tests: <DataTable> rendered with the DEFAULT reactivity adapter (plain React,
// no MobX). Sorting, tree expansion, selection and theming must all work without MobX.
import '@testing-library/jest-dom/vitest';

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';

import { TableConfig } from '../config.js';
import { DataTable, DataTableColumn, SortDirection } from '../DataTable.js';
import { WatchableArray, WatchableSet } from '../reactivity.js';
import { darkTheme } from '../theme.js';

afterEach(cleanup); // Unmounts React trees that were mounted with render.

type Fruit = { name: string, size: number };
const fruits: Fruit[] = [
    { name: 'banana', size: 2 },
    { name: 'apple', size: 3 },
    { name: 'cherry', size: 1 },
];
const fruitColumns: DataTableColumn<Fruit>[] = [
    { name: 'name', heading: 'Name' },
    { name: 'size', heading: 'Size' },
];

function getColumnTexts(container: HTMLElement, column = 1) {
    return Array.from(container.querySelectorAll(`tbody tr td:nth-child(${column})`))
        .map(td => td.textContent);
}

describe('DataTable with the default reactivity adapter', () => {
    test('renders rows and headings', () => {
        const { container, getByText } = render(<DataTable list={fruits} columns={fruitColumns}/>);
        expect(getByText('Name')).toBeInTheDocument();
        expect(getColumnTexts(container)).toEqual(['banana', 'apple', 'cherry']);
    });

    test('clicking a column heading sorts ascending, then descending', () => {
        const { container, getByText } = render(<DataTable list={fruits} columns={fruitColumns}/>);

        fireEvent.click(getByText('Name'));
        expect(getColumnTexts(container)).toEqual(['apple', 'banana', 'cherry']);

        fireEvent.click(getByText('Name'));
        expect(getColumnTexts(container)).toEqual(['cherry', 'banana', 'apple']);

        fireEvent.click(getByText('Size'));
        expect(getColumnTexts(container)).toEqual(['cherry', 'banana', 'apple']); // sizes 1,2,3
    });

    test('reports the sort order through a WatchableArray', () => {
        const columnsToSortBy = new WatchableArray<[string, SortDirection]>();
        const { getByText } = render(
            <DataTable list={fruits} columns={fruitColumns} columnsToSortBy={columnsToSortBy}/>);

        fireEvent.click(getByText('Size'));
        expect([...columnsToSortBy]).toEqual([['size', SortDirection.Ascending]]);
    });

    test('clicking a row selects it; external WatchableSet mutations re-render', () => {
        const selection = new WatchableSet<Fruit>();
        const { container, getByText } = render(
            <DataTable list={fruits} columns={fruitColumns} selection={selection}/>);

        fireEvent.click(getByText('banana'));
        expect(selection.size).toBe(1);
        expect(getByText('banana').closest('tr')).toHaveClass('dtbl-selected');

        // Mutate the selection from "outside"; useWatched should re-render the table
        act(() => {
            selection.clear();
            selection.add(fruits[2]);
        });
        expect(getByText('banana').closest('tr')).not.toHaveClass('dtbl-selected');
        expect(getByText('cherry').closest('tr')).toHaveClass('dtbl-selected');
    });

    test('tree rows expand and collapse', () => {
        // The child of each number is its square (like the TreeListCore doc example)
        const columns: DataTableColumn<{n: number}>[] = [{ name: 'n', heading: 'N', isTreeCol: true }];
        const { getByLabelText, queryByText, getByText } = render(
            <DataTable<{n: number}, number>
                list={[{ n: 3 }]}
                columns={columns}
                getChildren={x => x.n < 10 ? [{ n: x.n * x.n }] : undefined}
                getSelKey={x => x.n}/>);

        expect(queryByText('9')).toBeNull();
        fireEvent.click(getByLabelText('Expand'));
        expect(getByText('9')).toBeInTheDocument();
        fireEvent.click(getByLabelText('Collapse'));
        expect(queryByText('9')).toBeNull();
    });

    test('themes apply CSS variables to the outer element', () => {
        const { container } = render(
            <DataTable list={fruits} columns={fruitColumns} theme={darkTheme}/>);
        const outer = container.firstElementChild as HTMLElement;
        expect(outer.getAttribute('style')).toContain('--dtbl-row-bg');

        const { container: container2 } = render(
            <TableConfig theme="my-table-style">
                <DataTable list={fruits} columns={fruitColumns}/>
            </TableConfig>);
        expect((container2.firstElementChild as HTMLElement).className)
            .toContain('my-table-style');
    });

    test('TableConfig can replace the sort and expander icons app-wide', () => {
        const { getByText, getByTestId } = render(
            <TableConfig icons={{ sortAscending: <span data-testid="my-sort-icon">UP</span> }}>
                <DataTable list={fruits} columns={fruitColumns}/>
            </TableConfig>);

        fireEvent.click(getByText('Name'));
        expect(getByTestId('my-sort-icon')).toBeInTheDocument();
    });
});

describe('WatchableSet / WatchableArray', () => {
    test('WatchableSet notifies on add/delete/clear, not on no-ops', () => {
        const set = new WatchableSet<number>();
        let notified = 0;
        const unsubscribe = set.subscribe(() => notified++);

        set.add(1);
        set.add(1); // no-op
        expect(notified).toBe(1);
        set.delete(2); // no-op
        set.delete(1);
        expect(notified).toBe(2);
        set.clear(); // already empty: no-op
        expect(notified).toBe(2);

        unsubscribe();
        set.add(3);
        expect(notified).toBe(2);
    });

    test('Bug_2026_12_WatchableSetWithInitialItemsThrew', () => {
        const set = new WatchableSet(['a', 'b']);
        expect([...set]).toEqual(['a', 'b']);
        let count = 0;
        set.subscribe(() => count++);
        set.add('c');
        expect(count).toBe(1);
    });

    test('WatchableArray notifies on mutators and clear()', () => {
        const array = new WatchableArray<number>();
        let notified = 0;
        array.subscribe(() => notified++);

        array.push(1, 2, 3);
        array.splice(1, 1);
        array.unshift(0);
        array.sort();
        expect([...array]).toEqual([0, 1, 3]);
        expect(notified).toBe(4);

        array.clear();
        expect(array.length).toBe(0);
        expect(notified).toBe(5);

        // Derived arrays (map/filter/slice) must not throw or share subscribers
        expect([...array.concat([5]).map(x => x * 2)]).toEqual([10]);
    });
});
