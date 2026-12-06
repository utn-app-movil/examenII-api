/**
 * Text comparison that ignores case, accents and surrounding spaces,
 * so "pediatria", "Pediatría" and " PEDIATRÍA " are the same value.
 */
function normalize(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .trim()
        .toLowerCase();
}

function sameText(a, b) {
    return normalize(a) === normalize(b);
}

function containsText(haystack, needle) {
    return normalize(haystack).includes(normalize(needle));
}

module.exports = {
    normalize,
    sameText,
    containsText
};
