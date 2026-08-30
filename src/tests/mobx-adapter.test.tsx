// Tests for the MobX reactivity adapter: components must behave as mobx-react observers,
// including fine-grained re-rendering of rows when observable row data mutates.
import '@testing-library/jest-dom/vitest';

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { observable, runInAction } from 'mobx';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { DataTable, DataTableColumn, SortDirection } from '../DataTable.js';
import { mobxReactivityAdapter } from '../mobx-adapter.js';
import { plainReactivityAdapter, setReactivityAdapter } from '../reactivity.js';

afterEach(cleanup); // Unmounts React trees that were mounted with render.

type Fruit = { name: string, size: number };
const fruitColumns: DataTableColumn<Fruit>[] = [
    { name: 'name', heading: 'Name' },
    { name: 'size', heading: 'Size' },
];

describe('DataTable with the MobX reactivity adapter', () => {
    beforeEach(() => setReactivityAdapter(mobxReactivityAdapter));
    afterEach(() => setReactivityAdapter(plainReactivityAdapter));

    test('rows re-render when observable row data mutates', () => {
        const fruits = observable([{ name: 'banana', size: 2 }, { name: 'apple', size: 3 }]);
        const { getByText, queryByText } = render(
            <DataTable list={fruits} columns={fruitColumns}/>);

        expect(getByText('banana')).toBeInTheDocument();
        act(() => {
            runInAction(() => { fruits[0].name = 'blueberry'; });
        });
        expect(queryByText('banana')).toBeNull();
        expect(getByText('blueberry')).toBeInTheDocument();
    });

    test('the table re-renders when an observable selection mutates externally', () => {
        const fruits = [{ name: 'banana', size: 2 }, { name: 'apple', size: 3 }];
        // deep: false so that the set stores the fruit itself, not an observable proxy of it
        // (with default deep observability, `has(fruits[1])` wouldn't find the proxy).
        // Real MobX apps typically select items that are already observables, where this
        // distinction doesn't arise.
        const selection = observable.set<Fruit>([], { deep: false });
        const { getByText } = render(
            <DataTable list={fruits} columns={fruitColumns} selection={selection}/>);

        act(() => {
            runInAction(() => selection.add(fruits[1]));
        });
        expect(getByText('apple').closest('tr')).toHaveClass('dtbl-selected');
    });

    test('sorting works and reports through an observable array', () => {
        const fruits = [{ name: 'banana', size: 2 }, { name: 'apple', size: 3 }];
        const columnsToSortBy = observable.array<[string, SortDirection]>();
        const { container, getByText } = render(
            <DataTable list={fruits} columns={fruitColumns} columnsToSortBy={columnsToSortBy}/>);

        fireEvent.click(getByText('Name'));
        expect([...columnsToSortBy]).toEqual([['name', SortDirection.Ascending]]);
        expect(Array.from(container.querySelectorAll('tbody tr td:first-child')).map(td => td.textContent))
            .toEqual(['apple', 'banana']);
    });
});
