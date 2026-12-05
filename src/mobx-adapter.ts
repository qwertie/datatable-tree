// Optional entry point (`datatable-tree/mobx`): a ReactivityAdapter backed by MobX.
// Requires the optional peer dependencies `mobx` and `mobx-react` to be installed.
import { computed, observable, runInAction } from 'mobx';
import { observer } from 'mobx-react';

import { ReactivityAdapter } from './reactivity.js';

/** A `ReactivityAdapter` backed by MobX. Install it once at app startup, before rendering:
 *
 *      import { setReactivityAdapter } from 'datatable-tree';
 *      import { mobxReactivityAdapter } from 'datatable-tree/mobx';
 *
 *      setReactivityAdapter(mobxReactivityAdapter);
 *
 *  With this adapter, all list/tree/table components behave as mobx-react `observer`s:
 *  rows re-render when observable row data mutates, and props like `selection`,
 *  `expandedParents` and `columnsToSortBy` can be MobX observable collections. */
export const mobxReactivityAdapter: ReactivityAdapter = {
    observer: observer as ReactivityAdapter['observer'],
    runInAction: f => runInAction(f),
    observableSet: <K>() => observable.set<K>(),
    observableArray: <T>() => observable.array<T>(),
    computed: <T>(f: () => T) => computed(f),
};
