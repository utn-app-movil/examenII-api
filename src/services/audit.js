/**
 * Audit fields stored in every module record:
 *
 *   createdBy / createdAt   user and time of the POST
 *   updatedBy / updatedAt   user and time of the last PUT; null while never updated
 *
 * Section 1.5 of the specification: the app sends the logged-in user id
 * (user_session.userId, e.g. "USR-001") as `createdBy` in the body of every
 * POST and PUT. The server requires it and checks it against the token:
 *   - with a session it must be the token user (else 400 CREATED_BY_MISMATCH);
 *   - without authentication (AUTH_REQUIRED=false) the value sent is used.
 * On a PUT the user sent is stored in updatedBy; createdBy / createdAt never change.
 * createdAt / updatedAt / updatedBy sent by the app are ignored.
 * Seed data uses "SYSTEM". Times use YYYY-MM-DD HH:mm:ss in the server time zone.
 */
const AppError = require('../utils/AppError');
const { timestamp } = require('../utils/dateUtils');
const { sameText } = require('../utils/textUtils');

const SYSTEM_USER = 'SYSTEM';
const AUDIT_FIELDS = ['createdBy', 'createdAt', 'updatedBy', 'updatedAt'];

/** createdBy in the body of POST / PUT (validated with the module fields). */
const CREATED_BY_FIELD = {
    type: 'string',
    required: true,
    maxLength: 50,
    description: 'Id del usuario logueado (user_session.userId, p. ej. USR-001). Obligatorio en POST y PUT; con sesión debe ser el usuario del token.'
};

/** List filters available in every module. */
const AUDIT_FILTERS = {
    createdBy: { field: 'createdBy', op: 'eq', description: 'Usuario que creó el registro (p. ej. USR-001).' },
    updatedBy: { field: 'updatedBy', op: 'eq', description: 'Usuario que actualizó el registro por última vez.' }
};

/** Id of the token user (req.user.sub), or null without a session. */
function sessionUserId(user) {
    return (user && typeof user.sub === 'string' && user.sub) || null;
}

/**
 * User recorded for a POST / PUT: the createdBy sent by the app, which must be
 * the token user when there is a session.
 * @throws AppError 400 CREATED_BY_MISMATCH
 */
function requestUser(createdBy, user) {
    const sessionId = sessionUserId(user);
    if (!sessionId) return createdBy;

    if (!sameText(createdBy, sessionId)) {
        throw new AppError(
            `createdBy ('${createdBy}') no coincide con el usuario de la sesión (${sessionId}).`,
            'CREATED_BY_MISMATCH',
            400
        );
    }
    return sessionId;
}

/** Audit block of a new record. */
function createdStamp(userId, at = timestamp()) {
    return { createdBy: userId || SYSTEM_USER, createdAt: at, updatedBy: null, updatedAt: null };
}

/** Audit block after an update: keeps who / when it was created. */
function updatedStamp(previous, userId, at = timestamp()) {
    return {
        createdBy: previous.createdBy ?? null,
        createdAt: previous.createdAt ?? null,
        updatedBy: userId || SYSTEM_USER,
        updatedAt: at
    };
}

/**
 * Puts the audit fields last, in a fixed order, and fills them with null in
 * records stored before they existed.
 */
function withAudit(record) {
    const result = {};
    for (const [key, value] of Object.entries(record)) {
        if (!AUDIT_FIELDS.includes(key)) result[key] = value;
    }
    for (const key of AUDIT_FIELDS) result[key] = record[key] ?? null;
    return result;
}

/** Module filters plus the audit filters. */
function filtersOf(def) {
    return { ...(def.filters || {}), ...AUDIT_FILTERS };
}

module.exports = {
    SYSTEM_USER,
    AUDIT_FIELDS,
    AUDIT_FILTERS,
    CREATED_BY_FIELD,
    sessionUserId,
    requestUser,
    createdStamp,
    updatedStamp,
    withAudit,
    filtersOf
};
