import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'jsdom',
        // Required for @testing-library/react's automatic DOM cleanup between tests
        globals: true,
    },
});
