/**
 * Password hashing with scrypt. Stored format: scrypt$<saltHex>$<hashHex>
 */
const crypto = require('crypto');

const KEY_LENGTH = 64;

function hash(password, salt = crypto.randomBytes(16)) {
    const derived = crypto.scryptSync(String(password), salt, KEY_LENGTH);
    return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

function verify(password, stored) {
    const [scheme, saltHex, hashHex] = String(stored || '').split('$');

    if (scheme !== 'scrypt' || !saltHex || !hashHex) {
        return false;
    }

    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), expected.length);

    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

module.exports = {
    hash,
    verify
};
