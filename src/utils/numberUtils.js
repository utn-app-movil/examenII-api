/** Rounds to `decimals` places, avoiding binary artifacts such as 1.005 -> 1.00. */
function round(value, decimals = 2) {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
}

const round2 = value => round(value, 2);

module.exports = {
    round,
    round2
};
