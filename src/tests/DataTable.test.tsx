import '@testing-library/jest-dom/vitest';

import { describe, expect, test } from 'vitest';

import { combineComparers, compareByLocale, heterogeneousCompare } from '../DataTable.js';

/** Makes a comparator that compares by the given field selector(s). */
function getFieldComparison<T>(selector: (t: T) => any) {
    return (a: T, b: T) => {
        let x = selector(a), y = selector(b);
        return x < y ? -1 : x > y ? 1 : 0;
    };
}

describe('DataTable helper/utility functions', () => {
    test('heterogeneousCompare', () => {
        expect(heterogeneousCompare(1, 2)).toBeLessThan(0);
        expect(heterogeneousCompare(2, 1)).toBeGreaterThan(0);
        expect(heterogeneousCompare(1, 1)).toBe(0);
        expect(heterogeneousCompare('a', 'b')).toBeLessThan(0);
        expect(heterogeneousCompare('b', 'a')).toBeGreaterThan(0);
        expect(heterogeneousCompare('a', 'a')).toBe(0);
        expect(heterogeneousCompare(false, true)).toBeLessThan(0);
        expect(heterogeneousCompare(true, false)).toBeGreaterThan(0);
        expect(heterogeneousCompare(true, true)).toBe(0);
        const date1 = new Date(2023, 0, 1);
        const date2 = new Date(2023, 0, 2);
        expect(heterogeneousCompare(date1, date2)).toBeLessThan(0);
        expect(heterogeneousCompare(date2, date1)).toBeGreaterThan(0);
        expect(heterogeneousCompare(date1, date1)).toBe(0);

        expect(heterogeneousCompare(null, undefined)).toBe(0);
        expect(heterogeneousCompare(null, 1)).toBeLessThan(0);
        expect(heterogeneousCompare(undefined, 'a')).toBeLessThan(0);
        expect(heterogeneousCompare('a', null)).toBeGreaterThan(0);

        expect(heterogeneousCompare(1, 'a')).toBeLessThan(0);
        expect(heterogeneousCompare('a', 1)).toBeGreaterThan(0);
        expect(heterogeneousCompare('a', true)).toBeLessThan(0);
        expect(heterogeneousCompare(true, 'a')).toBeGreaterThan(0);
        expect(heterogeneousCompare(true, new Date())).toBeLessThan(0);
        expect(heterogeneousCompare(new Date(), true)).toBeGreaterThan(0);
    });

    test('compareByLocale', () => {
        expect(compareByLocale('apple', 'banana')).toBeLessThan(0);
        expect(compareByLocale('banana', 'apple')).toBeGreaterThan(0);
        expect(compareByLocale('apple', 'apple')).toBe(0);

        expect(compareByLocale(null, 'apple')).toBeLessThan(0);
        expect(compareByLocale('apple', null)).toBeGreaterThan(0);
        expect(compareByLocale(null, null)).toBe(0);
        expect(compareByLocale(undefined, 'apple')).toBeLessThan(0);
        expect(compareByLocale('apple', undefined)).toBeGreaterThan(0);
        expect(compareByLocale(undefined, undefined)).toBe(0);

        expect(compareByLocale('A', 'b')).toBe(-1);
        expect(compareByLocale('a', 'b')).toBe(-1);
        expect(compareByLocale('a', 'B')).toBe(-1);

        expect(compareByLocale('apple', 'Apple')).toBe(-1);
        expect(compareByLocale('Apple', 'apple')).toBe(1);
        expect(compareByLocale('Apple', 'Apple')).toBe(0);
    });

    describe('combineComparers', () => {
        type T = { num: number; str: string };
        const compareNums = getFieldComparison<T>(x => x.num);
        const compareStrs = getFieldComparison<T>(x => x.str);

        test('with two comparers', () => {
            // Combine two comparers
            const combinedComparer = combineComparers(compareNums, compareStrs);

            const items = [
                { num: 2, str: 'b' },
                { num: 1, str: 'c' },
                { num: 1, str: 'a' },
                { num: 1, str: 'b' },
                { num: 2, str: 'a' },
                { num: 2, str: 'c' },
            ];

            items.sort(combinedComparer);

            expect(items).toEqual([
                { num: 1, str: 'a' },
                { num: 1, str: 'b' },
                { num: 1, str: 'c' },
                { num: 2, str: 'a' },
                { num: 2, str: 'b' },
                { num: 2, str: 'c' },
            ]);
        });

        test('with one comparer', () => {
            const singleComparer = combineComparers(compareNums);

            expect(singleComparer).toBe(compareNums);
        });
    });
});