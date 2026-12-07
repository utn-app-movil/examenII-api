/**
 * Date helpers. All values use the server's local time zone
 * (set TZ in the environment to control it, e.g. TZ=America/Costa_Rica).
 *
 * Formats used by the API:
 *  - date      YYYY-MM-DD
 *  - date-time YYYY-MM-DD HH:mm
 * Both sort correctly as plain strings, so they are compared with < / >.
 */

function pad(value) {
    return String(value).padStart(2, '0');
}

/** Current date as YYYY-MM-DD. */
function today(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Current date and time as YYYY-MM-DDTHH:mm:ss. */
function now(date = new Date()) {
    return `${today(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Current date and time as YYYY-MM-DD HH:mm (API date-time format). */
function nowDateTime(date = new Date()) {
    return `${today(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Current date and time as YYYY-MM-DD HH:mm:ss (audit fields createdAt / updatedAt). */
function timestamp(date = new Date()) {
    return `${nowDateTime(date)}:${pad(date.getSeconds())}`;
}

/** Current year as a number. */
function currentYear(date = new Date()) {
    return date.getFullYear();
}

/** True when `value` is a real calendar date in YYYY-MM-DD format. */
function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return date.getUTCFullYear() === year
        && date.getUTCMonth() === month - 1
        && date.getUTCDate() === day;
}

/** True when `value` is a real date-time in YYYY-MM-DD HH:mm format. */
function isValidDateTime(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value)) {
        return false;
    }

    const [hours, minutes] = value.slice(11).split(':').map(Number);

    return isValidDate(value.slice(0, 10)) && hours < 24 && minutes < 60;
}

/**
 * Adds calendar months to a YYYY-MM-DD date. When the day does not exist
 * in the target month it is clamped to the last day (2024-01-31 + 1 = 2024-02-29).
 */
function addMonths(value, months) {
    const [year, month, day] = value.split('-').map(Number);
    const total = year * 12 + (month - 1) + months;
    const targetYear = Math.floor(total / 12);
    const targetMonth = total - targetYear * 12;
    const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();

    return `${targetYear}-${pad(targetMonth + 1)}-${pad(Math.min(day, lastDay))}`;
}

/** Adds years to a YYYY-MM-DD date (29 Feb becomes 28 Feb on non-leap years). */
function addYears(value, years) {
    return addMonths(value, years * 12);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). Negative when `to` is earlier. */
function daysBetween(from, to) {
    const toUtc = value => {
        const [year, month, day] = value.split('-').map(Number);
        return Date.UTC(year, month - 1, day);
    };

    return Math.round((toUtc(to) - toUtc(from)) / 86400000);
}

module.exports = {
    today,
    now,
    nowDateTime,
    timestamp,
    currentYear,
    isValidDate,
    isValidDateTime,
    addMonths,
    addYears,
    daysBetween
};
