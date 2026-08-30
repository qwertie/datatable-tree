import { describe, expect, test } from 'vitest';

import { applyTheme, autoTheme, compactMetrics, darkColors, darkTheme, themeToCssVars } from '../theme.js';

describe('applyTheme', () => {
    test('sets the --dtbl-* custom properties, which Object.assign cannot', () => {
        const element = document.createElement('div');

        // The bug this guards against: CSSStyleDeclaration has IDL attributes only for known
        // CSS properties, so assigning a custom property creates a JS expando and is lost.
        Object.assign(element.style, themeToCssVars(darkTheme));
        expect(element.style.getPropertyValue('--dtbl-row-bg')).toBe('');

        applyTheme(darkTheme, element);
        expect(element.style.getPropertyValue('--dtbl-row-bg')).toBe(darkTheme.rowBackground);
        expect(element.style.getPropertyValue('--dtbl-selected-bg')).toBe(darkTheme.selectedBackground);
    });

    test('defaults to <html> and ignores a stylesheet-based (string) theme', () => {
        applyTheme(darkTheme);
        expect(document.documentElement.style.getPropertyValue('--dtbl-row-bg')).toBe(darkTheme.rowBackground);

        const element = document.createElement('div');
        applyTheme('compact-blue', element);
        expect(element.getAttribute('style')).toBe(null);
    });

    test('colorScheme becomes the color-scheme property, and is removed on switch', () => {
        const element = document.createElement('div');
        applyTheme(autoTheme, element);
        expect(element.style.getPropertyValue('color-scheme')).toBe('light dark');
        expect(element.style.getPropertyValue('--dtbl-row-bg')).toContain('light-dark');

        applyTheme({ rowBackground: '#123456' }, element);
        expect(element.style.getPropertyValue('color-scheme')).toBe('');
    });

    test('replaces the previous theme: unspecified variables are removed', () => {
        const element = document.createElement('div');
        applyTheme(darkTheme, element);
        expect(element.style.getPropertyValue('--dtbl-text')).toBe(darkTheme.textColor);

        applyTheme({ rowBackground: '#123456' }, element);
        expect(element.style.getPropertyValue('--dtbl-row-bg')).toBe('#123456');
        expect(element.style.getPropertyValue('--dtbl-text')).toBe('');
    });
});

describe('themeToCssVars', () => {
    test('colors and metrics combine with an object spread', () => {
        const vars = themeToCssVars({ ...darkColors, ...compactMetrics }) as Record<string, string>;
        expect(vars['--dtbl-row-bg']).toBe(darkColors.rowBackground);
        expect(vars['--dtbl-cell-padding']).toBe(compactMetrics.cellPadding);
    });

    test('stripeBackground maps to --dtbl-stripe-bg', () => {
        const vars = themeToCssVars({ stripeBackground: 'rgba(1, 2, 3, 0.1)' }) as Record<string, string>;
        expect(vars['--dtbl-stripe-bg']).toBe('rgba(1, 2, 3, 0.1)');
    });

    test('numeric treeIndent becomes pixels', () => {
        const vars = themeToCssVars({ treeIndent: 14 }) as Record<string, string>;
        expect(vars['--dtbl-indent']).toBe('14px');

        const vars2 = themeToCssVars({ treeIndent: '1.5em' }) as Record<string, string>;
        expect(vars2['--dtbl-indent']).toBe('1.5em');
    });
});
