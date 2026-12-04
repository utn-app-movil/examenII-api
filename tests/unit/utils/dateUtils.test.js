const { today, now, isValidDate } = require('../../../src/utils/dateUtils');

describe('today / now', () => {

    const date = new Date(2026, 0, 5, 7, 8, 9); // local time

    test('today() formats YYYY-MM-DD with zero padding', () => {
        expect(today(date)).toBe('2026-01-05');
    });

    test('now() formats YYYY-MM-DDTHH:mm:ss with zero padding', () => {
        expect(now(date)).toBe('2026-01-05T07:08:09');
    });

    test('default to the current moment', () => {
        expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(now()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
        expect(now().startsWith(today())).toBe(true);
    });
});

describe('isValidDate', () => {

    test.each(['2026-01-01', '2024-02-29', '2026-12-31'])('%s is valid', value => {
        expect(isValidDate(value)).toBe(true);
    });

    test.each([
        '2025-02-29',
        '2026-13-01',
        '2026-00-10',
        '2026-04-31',
        '2026-1-1',
        '01/01/2026',
        '2026-01-01T00:00:00',
        '',
        null,
        undefined,
        20260101
    ])('%p is invalid', value => {
        expect(isValidDate(value)).toBe(false);
    });
});
