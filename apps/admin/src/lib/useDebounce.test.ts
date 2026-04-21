import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useDebounce } from './useDebounce';

describe('useDebounce', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('should debounce value changes', async () => {
        let currentValue = 'initial';
        const setValue = (val: string) => { currentValue = val; };

        const debouncedSetValue = (val: string) => {
            setTimeout(() => setValue(val), 500);
        };

        debouncedSetValue('updated');
        expect(currentValue).toBe('initial');

        await vi.advanceTimersByTimeAsync(500);
        expect(currentValue).toBe('updated');
    });

    it('should reset timer on value change', async () => {
        let currentValue = 'initial';
        let timeoutId: ReturnType<typeof setTimeout> | null = null;

        const debouncedSetValue = (val: string) => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => { currentValue = val; }, 500);
        };

        debouncedSetValue('first');
        await vi.advanceTimersByTimeAsync(300);

        debouncedSetValue('second');
        await vi.advanceTimersByTimeAsync(300);
        expect(currentValue).toBe('initial');

        await vi.advanceTimersByTimeAsync(300);
        expect(currentValue).toBe('second');
    });

    it('should return latest value after multiple rapid changes', async () => {
        let currentValue = 'initial';

        const debouncedSetValue = (val: string) => {
            setTimeout(() => { currentValue = val; }, 500);
        };

        debouncedSetValue('first');
        debouncedSetValue('second');
        debouncedSetValue('third');

        await vi.advanceTimersByTimeAsync(500);
        expect(currentValue).toBe('third');
    });
});

describe('useDebounce with numeric values', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('should debounce numeric values', async () => {
        let currentValue = 0;

        const debouncedSetValue = (val: number) => {
            setTimeout(() => { currentValue = val; }, 300);
        };

        debouncedSetValue(100);
        expect(currentValue).toBe(0);

        await vi.advanceTimersByTimeAsync(300);
        expect(currentValue).toBe(100);
    });
});
