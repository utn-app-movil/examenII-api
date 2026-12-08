/**
 * Values for the {{placeholders}} used in tests/fixtures/moduleSamples.js.
 * The Postman collection computes the same values in its pre-request script
 * (PRE_REQUEST below is that script, also used by scripts/generate-postman.js).
 */
const PRE_REQUEST = [
    "const pad = n => String(n).padStart(2, '0');",
    "const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());",
    'const shift = days => { const d = new Date(); d.setDate(d.getDate() + days); return fmt(d); };',
    "pm.collectionVariables.set('today', shift(0));",
    "pm.collectionVariables.set('futureDate', shift(30));",
    "pm.collectionVariables.set('pastDate', shift(-5));",
    "pm.collectionVariables.set('futureDateTime', shift(30) + ' 10:30');",
    "pm.collectionVariables.set('futureDateTime2', shift(31) + ' 15:00');",
    "pm.collectionVariables.set('futureDateTime3', shift(31) + ' 08:00');",
    "pm.collectionVariables.set('pastDateTime', shift(-5) + ' 09:00');",
    "pm.collectionVariables.set('pastDateTime2', shift(-5) + ' 14:00');",
    "pm.collectionVariables.set('pastDateTime3', shift(-6) + ' 09:00');",
    "pm.collectionVariables.set('currentYear', new Date().getFullYear());"
];

/** Placeholders whose value is a number (unquoted in JSON bodies). */
const NUMERIC = ['currentYear'];

function sampleVars() {
    const vars = {};
    const pm = { collectionVariables: { set: (key, value) => { vars[key] = value; } } };
    new Function('pm', PRE_REQUEST.join('\n'))(pm);
    return vars;
}

/** Replaces placeholders in any value (deep). A string that is only a numeric placeholder becomes a number. */
function resolve(value, vars = sampleVars()) {
    if (typeof value === 'string') {
        const whole = /^\{\{(\w+)\}\}$/.exec(value);
        if (whole && NUMERIC.includes(whole[1])) return vars[whole[1]];
        return value.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
    }
    if (Array.isArray(value)) return value.map(item => resolve(item, vars));
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v, vars)]));
    }
    return value;
}

/** JSON body text for Postman: numeric placeholders are left unquoted. */
function toRawBody(body) {
    let raw = JSON.stringify(body, null, 2);
    for (const key of NUMERIC) {
        raw = raw.split(`"{{${key}}}"`).join(`{{${key}}}`);
    }
    return raw;
}

module.exports = {
    PRE_REQUEST,
    NUMERIC,
    sampleVars,
    resolve,
    toRawBody
};
