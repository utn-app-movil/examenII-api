const {
    today, now, nowDateTime, currentYear, isValidDate, isValidDateTime, addMonths, addYears, daysBetween
} = require('../../../src/utils/dateUtils');

describe('today / now / nowDateTime / currentYear', () => {

    const date = new Date(2026, 0, 5, 7, 8, 9); // local time

    test('today() formats YYYY-MM-DD with zero padding', () => {
        expect(today(date)).toBe('2026-01-05');
    });

    test('now() formats YYYY-MM-DDTHH:mm:ss with zero padding', () => {
        expect(now(date)).toBe('2026-01-05T07:08:09');
    });

    test('nowDateTime() formats YYYY-MM-DD HH:mm', () => {
        expect(nowDateTime(date)).toBe('2026-01-05 07:08');
    });

    test('currentYear()', () => {
        expect(currentYear(date)).toBe(2026);
    });

    test('default to the current moment', () => {
        expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(now()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
        expect(nowDateTime()).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
        expect(nowDateTime().startsWith(today())).toBe(true);
        expect(currentYear()).toBe(new Date().getFullYear());
    });
});

describe('isValidDate', () => {

    test.each(['2026-01-01', '2024-02-29', '2026-12-31'])('%s is valid', value => {
        expect(isValidDate(value)).toBe(true);
    });

    test.each([
        '2025-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-1',
        '01/01/2026', '2026-01-01T00:00:00', '', null, undefined, 20260101
    ])('%p is invalid', value => {
        expect(isValidDate(value)).toBe(false);
    });
});

describe('isValidDateTime', () => {

    test.each(['2025-04-15 10:30', '2024-02-29 00:00', '2026-12-31 23:59'])('%s is valid', value => {
        expect(isValidDateTime(value)).toBe(true);
    });

    test.each([
        '2025-04-15', '2025-04-15T10:30', '2025-04-15 24:00', '2025-04-15 10:60',
        '2025-02-29 10:00', '2025-04-15 10:30:00', '15/04/2025 10:30', null, 1
    ])('%p is invalid', value => {
        expect(isValidDateTime(value)).toBe(false);
    });
});

describe('addMonths / addYears / daysBetween', () => {

    test.each([
        ['2025-03-29', 6, '2025-09-29'],
        ['2025-11-15', 3, '2026-02-15'],
        ['2024-01-31', 1, '2024-02-29'],
        ['2025-01-31', 1, '2025-02-28'],
        ['2025-03-31', -1, '2025-02-28'],
        ['2025-01-10', 0, '2025-01-10']
    ])('addMonths(%s, %i) = %s', (date, months, expected) => {
        expect(addMonths(date, months)).toBe(expected);
    });

    test.each([
        ['2025-01-10', 3, '2028-01-10'],
        ['2024-02-29', 1, '2025-02-28'],
        ['2024-02-29', 4, '2028-02-29']
    ])('addYears(%s, %i) = %s', (date, years, expected) => {
        expect(addYears(date, years)).toBe(expected);
    });

    test.each([
        ['2025-02-01', '2026-02-01', 365],
        ['2024-02-01', '2025-02-01', 366],
        ['2030-01-01', '2030-07-01', 181],
        ['2025-01-02', '2025-01-01', -1]
    ])('daysBetween(%s, %s) = %i', (from, to, expected) => {
        expect(daysBetween(from, to)).toBe(expected);
    });
});
