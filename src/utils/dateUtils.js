/**
 * Date helpers. All values use the server's local time zone
 * (set TZ in the environment to control it, e.g. TZ=America/Bogota).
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

module.exports = {
    today,
    now,
    isValidDate
};
