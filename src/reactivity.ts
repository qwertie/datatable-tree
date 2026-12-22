import React, { useEffect, useMemo } from 'react';

import { useForceUpdate } from './hooks.js';
import { ISet } from './interfaces.js';
import { nully } from './util.js';

/**
 *  Reactivity adapter
 *  ------------------
 *
 *  The list/tree/table components in this package re-render in response to state changes:
 *  changes to the selection, to the set of expanded parents, to the sort order, and (in apps
 *  built on an observability library) changes to the row data itself. Rather than depend on a
 *  particular state-management library, the components route all such behavior through a
 *  `ReactivityAdapter`.
 *
 *  The default adapter (`plainReactivityAdapter`) has no dependencies: components re-render
 *  via ordinary React state updates, and collections created by `observableSet`/
 *  `observableArray` are `WatchableSet`/`WatchableArray` instances that notify the components
 *  using them. What the default adapter cannot do is detect mutations of *plain* Sets/arrays
 *  you pass as props, or mutations of row data; pass new object/collection instances (or
 *  `WatchableSet`/`WatchableArray`) when changing them from outside, as is normal in React.
 *
 *  If your app uses MobX, call `setReactivityAdapter(mobxReactivityAdapter)` (see the
 *  `datatable-tree/mobx` entry point) once at startup, before rendering. Then all components
 *  behave as `observer`s: rows re-render when observable row data mutates, and you can pass
 *  `observable.set`/`observable.array` for selection/expansion/sort state.
 *
 *  Each adapter member is named after the MobX API it abstracts.
 */
export interface ReactivityAdapter {
    /** Wraps a component so that it re-renders when observable values read during its last
     *  render change (mobx-react `observer`). Default: returns the component unchanged. */
    observer<C extends React.ComponentType<any>>(component: C): C;
    /** Runs a group of state mutations as a single atomic action, so observers see one
     *  change notification rather than several (mobx `runInAction`). Default: `f()`. */
    runInAction(f: () => void): void;
    /** Creates the Set used for default selection/expandedParents state when the caller
     *  doesn't provide one (mobx `observable.set`). Default: a `WatchableSet`. */
    observableSet<K>(): ISet<K>;
    /** Creates the array used for default `columnsToSortBy` state when the caller doesn't
     *  provide one (mobx `observable.array`). Default: a `WatchableArray`. */
    observableArray<T>(): WatchableArrayLike<T>;
    /** Creates a lazily-(re)computed derived value (mobx `computed`). The default adapter
     *  does not cache: `get()` simply calls `f()`, which is correct but repeats the
     *  computation once per render. */
    computed<T>(f: () => T): { get(): T };
}

/** The array type accepted for `columnsToSortBy`: a mutable array with a `clear()` method.
 *  Satisfied by MobX's `IObservableArray` and by this package's `WatchableArray`. */
export type WatchableArrayLike<T> = Array<T> & { clear(): void };

/** Interface implemented by collections that can notify components of their mutations.
 *  The list components subscribe (via `useWatched`) to any prop collection that has a
 *  `subscribe` method, so they re-render when it changes. */
export interface Watchable {
    /** Registers a mutation listener and returns a function that unregisters it. */
    subscribe(onChange: () => void): () => void;
}

/** A `Set` that implements `Watchable`, notifying subscribers after add/delete/clear. */
export class WatchableSet<K> extends Set<K> implements Watchable {
    // Not initialized inline because if the superclass Set constructor is called with an
    // array, it calls `add` which calls `notify` before this derived-class field is initted.
    private listeners?: Set<() => void>;

    subscribe(onChange: () => void): () => void {
        (this.listeners ??= new Set()).add(onChange);
        return () => this.listeners!.delete(onChange);
    }
    protected notify() {
        this.listeners?.forEach(f => f());
    }
    override add(key: K) {
        if (!super.has(key)) {
            super.add(key);
            this.notify();
        }
        return this;
    }
    override delete(key: K) {
        const deleted = super.delete(key);
        if (deleted) {
            this.notify();
        }
        return deleted;
    }
    override clear() {
        if (super.size > 0) {
            super.clear();
            this.notify();
        }
    }
}

/** An `Array` that implements `Watchable`, notifying subscribers after mutations made
 *  through the standard mutator methods (push/pop/shift/unshift/splice/sort/reverse) or
 *  `clear`. Note: direct writes like `a[0] = x` or `a.length = 0` do NOT notify. */
export class WatchableArray<T> extends Array<T> implements Watchable {
    // Not initialized inline because Array methods (e.g. splice) construct new instances
    // via this.constructor without running field initializers in some transpile targets.
    private listeners?: Set<() => void>;

    subscribe(onChange: () => void): () => void {
        (this.listeners ??= new Set()).add(onChange);
        return () => this.listeners!.delete(onChange);
    }
    protected notify() {
        this.listeners?.forEach(f => f());
    }
    clear() {
        this.length = 0;
        this.notify();
    }
    override push(...items: T[]) {
        const result = super.push(...items);
        this.notify();
        return result;
    }
    override pop() {
        const result = super.pop();
        this.notify();
        return result;
    }
    override shift() {
        const result = super.shift();
        this.notify();
        return result;
    }
    override unshift(...items: T[]) {
        const result = super.unshift(...items);
        this.notify();
        return result;
    }
    override splice(start: number, deleteCount?: number, ...items: T[]) {
        const result = deleteCount === undefined && items.length === 0
            ? super.splice(start)
            : super.splice(start, deleteCount!, ...items);
        this.notify();
        return result;
    }
    override sort(compareFn?: (a: T, b: T) => number) {
        super.sort(compareFn);
        this.notify();
        return this;
    }
    override reverse() {
        super.reverse();
        this.notify();
        return this;
    }
}

/** The default adapter: plain React, no external dependencies. */
export const plainReactivityAdapter: ReactivityAdapter = {
    observer: component => component,
    runInAction: f => f(),
    observableSet: () => new WatchableSet(),
    observableArray: () => new WatchableArray(),
    computed: f => ({ get: f }),
};

let adapter: ReactivityAdapter = plainReactivityAdapter;

/** Installs a `ReactivityAdapter`. Call once at app startup, before rendering any of this
 *  package's components (components adopt the adapter on their next render, but state
 *  created with a previous adapter is not converted). */
export function setReactivityAdapter(newAdapter: ReactivityAdapter) {
    adapter = newAdapter;
}

export function getReactivityAdapter(): ReactivityAdapter {
    return adapter;
}

/** Wraps a component with `adapter.observer` lazily, at first render rather than at module
 *  load time, so that `setReactivityAdapter` works no matter when the app calls it during
 *  startup. (A module-scope `observer(...)` call would capture the default adapter, because
 *  imported modules run before the importing module's own code.) */
export function reactive<C extends React.ComponentType<any>>(component: C): C {
    let wrapped: React.ComponentType<any> | undefined;
    let wrappedWith: ReactivityAdapter | undefined;
    const Reactive = (props: any) => {
        if (wrappedWith !== adapter) {
            wrapped = adapter.observer(component);
            wrappedWith = adapter;
        }
        return React.createElement(wrapped!, props);
    };
    Reactive.displayName = component.displayName ?? component.name;
    return Reactive as unknown as C;
}

/** Wraps a function so that its body runs inside `adapter.runInAction`, preserving `this`
 *  and arguments (replaces mobx `action(fn)` for event handlers). */
export function asAction<F extends (...args: any[]) => void>(fn: F): F {
    return function(this: unknown, ...args: unknown[]) {
        adapter.runInAction(() => fn.apply(this, args));
    } as F;
}

/** Re-renders the calling component when `collection` reports a mutation. Works with any
 *  prop value: subscribes only if the object implements `Watchable` (e.g. `WatchableSet`,
 *  `WatchableArray`); plain Sets/arrays and MobX collections are left to their own devices
 *  (MobX collections notify through `observer` instead). */
export function useWatched<T>(collection: T): T {
    const forceUpdate = useForceUpdate();
    const watchable = (collection as Partial<Watchable> | nully)?.subscribe
        ? collection as unknown as Watchable : undefined;
    useEffect(() => watchable?.subscribe(forceUpdate), [watchable, forceUpdate]);
    return collection;
}

/** Combines useMemo() with the adapter's computed() so that a computation is not repeated
 *  every render. Keep in mind that local variables captured in the `computation` lambda will
 *  often be outdated since the same lambda is re-used across multiple renders.
 *
 *  NOTE: with the MobX adapter, `computed()` can only cache inside an `observer()` component;
 *  with the default adapter it recomputes on every `get()`. */
export function useComputed<T>(computation: () => T, deps: ReadonlyArray<any> = []): { get(): T } {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return useMemo(() => adapter.computed(computation), deps);
}
