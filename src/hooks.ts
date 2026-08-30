import { createContext, useContext, useEffect, useReducer, useRef, useState } from 'react';

import { Holder } from 'holders';

import { nully } from './util.js';

export function useForceUpdate(): () => void {
    return useReducer(i => i + 1, 0)[1];
}

/** Returns an override if provided and `useState(initialState)[0]` otherwise. Typically
 *  `initialState` would be, or return, a collection type such as a Set. */
export function useStatefulObjectIfNotGivenBy<S>(override: S | nully, initialState: S | (() => S)): S;
export function useStatefulObjectIfNotGivenBy<S>(override: S | nully): S|undefined;
export function useStatefulObjectIfNotGivenBy<S>(override: S | nully, initialState?: S): S|undefined {
    // Since hooks cannot be called conditionally, we call `useState` even if there's an override
    return coalesce(override, useState(initialState)[0]);
}

/** This is the same as the `??` operator except that the second argument is evaluated
 *  unconditionally. Since hooks must be evaluated unconditionally, this makes it useful
 *  for using a hook's output as a default, e.g.
 *
 *      const value = coalesce(p.parentState, useHeldState(''));
 **/
export function coalesce<T>(override: T | nully, defaultValue: T): T {
    return override ?? defaultValue;
}

/** Wraps `useState` in a `Holder`, an object with `get` and `set` methods (see the
 *  `holders` package). */
export function useHeldState<S>(initialState: S | (() => S)): Holder<S>;
export function useHeldState<S>(): Holder<S|undefined>;
export function useHeldState<S>(initialState?: S): Holder<S> {
    let [state, setState] = useState(initialState);
    return {
        get() { return state!; },
        set(s: S) {
            setState(typeof s === 'function' ? () => s : s);
            state = s;
        }
    };
}

/** Returns `override` if provided, or a `Holder` backed by `useState` otherwise. */
export function useHeldStateIfNotGivenBy<S>(override: Holder<S> | nully, initialState: S | (() => S)): Holder<S>;
export function useHeldStateIfNotGivenBy<S>(override: Holder<S|undefined> | nully): Holder<S|undefined>;
export function useHeldStateIfNotGivenBy<S>(override: Holder<S> | nully, initialState?: S): Holder<S> {
    let [state, setState] = useState(initialState);

    if (override) {
        return override;
    } else {
        return {
            get() { return state!; },
            set(s: S) {
                setState(typeof s === 'function' ? () => s : s);
                state = s;
            }
        };
    }
}

/** When a component's `readOnly` prop is undefined, the list/table components fall back on
 *  this context, so an app can mark a whole panel read-only with a single provider. */
export const ReadOnlyContext = createContext<boolean>(false);

export function useIsReadOnlyContext(): boolean {
    return useContext(ReadOnlyContext);
}

// WORKAROUND: React 18 StrictMode causes fake cleanup events when the component
// is still visible. Specifically, `useEffect` calls your function twice, and it
// calls the cleanup function returned from your function before it calls your
// function a second time. Supposedly this is because they plan to add a feature
// someday such that components can be "hidden" without being destroyed.
// Unfortunately React won't tell us whether the component is being destroyed or
// not, so I wrote this helper function to bypass the StrictMode behavior of
// useEffect so that you can have an effect and cleanup handler that are called
// only once.
//
// Needs testing. It should support the `deps` array, but it's meant for the case
// that deps is [].
//
// It works by setting a temporary state during the first effect call and asking
// for a callback using `setTimeout()`. The temporary state will prevent the
// second `useEffect` call from doing anything except returning the destructor
// returned earlier by the effect handler, if any (and recording the fact that
// the second call happened, by clearing the temporary state). And if the second
// effect call doesn't happen, we know StrictMode is off.
//
// There's a slight difference in timing when `StrictMode` is off: the destructor
// is called in `setTimeout` rather than immediately.
export function useOneEffect(effect: () => (void | (() => void)), deps?: React.DependencyList)
{
    let state = useRef<boolean | (() => void)>(false);
    useEffect(() => {
        if (state.current === false) {
            // This is the first call to the effect, and it is unknown whether
            // there will be a second call (we don't know if StrictMode is on)
            let destructor = effect();
            if (destructor) {
                state.current = destructor;
                return () => {
                    // At this point a fake or real cleanup is happening, and we must
                    // figure out which. If it's fake, then `state.current` will be
                    // false by the time the `setTimeout` handler is called. If it's real,
                    // then `state.current` should still point to the same `destructor`.
                    setTimeout(() => {
                        let destructor = state.current;
                        if (typeof destructor === 'function') {
                            state.current = false;
                            destructor();
                        }
                    });
                };
            } else {
                // Helps detect if there is a second call to this effect handler
                state.current = true;
                setTimeout(() => {
                    state.current = false;
                });
            }
        } else {
            // This is the second call to the effect. This time we want to return
            // the destructor from the first effect call, if there was one.
            let destructor = state.current;
            state.current = false;
            if (typeof destructor === 'function') {
                return destructor;
            }
        }
    }, deps);
}

export function useUnmountHandler(destructor: () => void, deps: React.DependencyList = []) {
    return useOneEffect(() => destructor, deps);
}
