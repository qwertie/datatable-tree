import { describe, expect, test } from 'vitest';

import { applyTheme, darkTheme, themeToCssVars } from '../theme';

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
});
