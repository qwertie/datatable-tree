import { IMapSource, ISet } from './interfaces.js';

/** Shorthand for `null | undefined`, i.e. the states a value can have when it's absent. */
export type nully = null | undefined;

/** Makes the properties `K` of `T` optional, e.g. `Optionalize<Props, 'color'|'size'>`. */
export type Optionalize<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/** Creates a new object whose prototype is the given object, so that properties of the
 *  original object are visible on the new object, but new properties can be added without
 *  modifying the original. */
export function newObjectWithPrototype<T extends object>(prototype: T): T {
    return Object.create(prototype);
}

/** Converts each key-value pair of a map to an element of an output array, like Array.map. */
export function mapMap<K,V,R>(map: IMapSource<K,V>, mapper: (k: K, v: V, index: number) => R): R[] {
    let result: R[] = [];
    map.forEach(
        function(this: { result: R[], index: number }, v: V, k: K) {
            this.result.push(mapper(k, v, this.index++));
        },
        { result, index: 0 });
    return result;
}

/** Adds `key` to the set if it is absent, or removes it if it is present. */
export function toggleSetMembership<T>(set: ISet<T>, key: T) {
    if (set.has(key)) {
        set.delete(key);
    } else {
        set.add(key);
    }
}

/** True on macOS/iOS, where ⌘ plays the role that Ctrl plays elsewhere (the OS treats
 *  Ctrl+click as a right-click, so Ctrl can't be used as a mouse modifier there). */
export const isMacLike = typeof navigator !== 'undefined' && /Mac|iP(hone|ad|od)/.test(navigator.userAgent);

/** Whether the platform's multi-select mouse modifier is held: ⌘ on Mac (where Ctrl+click
 *  means right-click), Ctrl elsewhere. Use for mouse events; keyboard shortcuts should
 *  usually accept either key since the OS reserves different combos on each platform. */
export function isCtrlOrCmd(e: Readonly<{ ctrlKey?: boolean, metaKey?: boolean }>) {
    return isMacLike ? !!e.metaKey : !!e.ctrlKey;
}

/** Returns a copy of `obj` without the specified keys (replaces lodash `omit`). */
export function omit<T extends object, K extends keyof T>(obj: T, ...keys: K[]): Omit<T, K> {
    let result = { ...obj };
    for (let key of keys) {
        delete result[key];
    }
    return result;
}

/** Combines class names, ignoring null/undefined/false/'' (replaces the `classnames`
 *  package for the simple case of string arguments). */
export function cx(...classes: Array<string | false | nully>): string {
    return classes.filter(c => c).join(' ');
}
