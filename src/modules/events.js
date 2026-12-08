const { text, personFields, personFilters, territoryCatalogs } = require('./helpers');

module.exports = {
    key: 'events',
    path: 'events',
    activity: 'Eve',
    title: 'Gestión de eventos',
    schemaName: 'EventRegistration',
    label: { singular: 'inscripción', plural: 'inscripciones', gender: 'f' },

    fields: {
        ...personFields('del asistente'),
        institution: text('Institución (txtInstitution).'),
        venue: text('Sede o lugar (txtVenue, tbl_sedes_eventos).'),
        seatNum: { type: 'string', required: true, upper: true, pattern: /^[A-Z]{1,2}-\d{1,3}$/, patternMessage: 'Formato FILA-NÚMERO, p. ej. A-12.', description: 'Asiento asignado (txtSeatNum), p. ej. A-12.' },
        eventType: text('Tipo de evento (spnEventType, tbl_tipos_evento).'),
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora del evento (txtDateTime, YYYY-MM-DD HH:mm), posterior a la actual.' }
    },

    catalog: {
        ...territoryCatalogs,
        venues: {
            table: 'tbl_sedes_eventos',
            description: 'Sedes con su ubicación (para filtrarlas con los spinners en cascada) y capacidad.',
            data: [
                { id: 'SED-01', name: 'Auditorio Principal', province: 'San José', canton: 'San José Central', district: 'Carmen', capacity: 300 },
                { id: 'SED-02', name: 'Teatro Nacional', province: 'San José', canton: 'San José Central', district: 'Catedral', capacity: 1100 },
                { id: 'SED-03', name: 'Centro de Convenciones de Costa Rica', province: 'Heredia', canton: 'Belén', district: 'La Ribera', capacity: 5000 },
                { id: 'SED-04', name: 'Auditorio UTN Alajuela', province: 'Alajuela', canton: 'Alajuela Central', district: 'Alajuela', capacity: 400 },
                { id: 'SED-05', name: 'Gimnasio Municipal de Cartago', province: 'Cartago', canton: 'Cartago', district: 'Oriental', capacity: 1500 },
                { id: 'SED-06', name: 'Centro Cultural Liberia', province: 'Guanacaste', canton: 'Liberia', district: 'Liberia', capacity: 350 },
                { id: 'SED-07', name: 'Salón Marina Puntarenas', province: 'Puntarenas', canton: 'Puntarenas', district: 'Puntarenas', capacity: 200 },
                { id: 'SED-08', name: 'Casa de la Cultura de Limón', province: 'Limón', canton: 'Limón', district: 'Limón', capacity: 250 }
            ]
        }
    },

    // Reference data: validated by the API, not a Room table of the Activity (not returned by /catalog)
    reference: {
        eventTypes: {
            table: 'tbl_tipos_evento',
            description: 'Tipos de evento (spnEventType).',
            data: [
                { id: 'TEV-01', name: 'Congreso Académico' },
                { id: 'TEV-02', name: 'Concierto' },
                { id: 'TEV-03', name: 'Conferencia' },
                { id: 'TEV-04', name: 'Taller' },
                { id: 'TEV-05', name: 'Feria' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        venue: { field: 'venue', op: 'eq', description: 'Sede.' },
        eventType: { field: 'eventType', op: 'eq', description: 'Tipo de evento.' },
        institution: { field: 'institution', op: 'contains', description: 'Institución (contiene).' },
        date: { field: 'dateTime', op: 'date', description: 'Día del evento (YYYY-MM-DD).' }
    },

    sort: [['dateTime', 'asc']],

    unique: [
        { fields: ['venue', 'dateTime', 'seatNum'], code: 'SEAT_ALREADY_TAKEN', message: 'El asiento ya está asignado en esa sede y fecha.' },
        { fields: ['id', 'venue', 'dateTime'], code: 'ALREADY_REGISTERED_FOR_EVENT', message: 'La persona ya está inscrita en ese evento (misma sede y fecha).' }
    ],

    businessRules: [
        ['venue debe existir en tbl_sedes_eventos.', 'VENUE_NOT_FOUND'],
        ['eventType debe existir en tbl_tipos_evento.', 'EVENT_TYPE_NOT_FOUND'],
        ['dateTime debe ser posterior a la actual (se valida al crear o al cambiarla).', 'EVENT_DATE_NOT_FUTURE'],
        ['Un asiento no se puede asignar dos veces en la misma sede y fecha.', 'SEAT_ALREADY_TAKEN', 409],
        ['Una persona (id) puede inscribirse en varios eventos, pero una sola vez en el mismo evento (sede y fecha).', 'ALREADY_REGISTERED_FOR_EVENT', 409]
    ],

    rules(e, ctx) {
        e.venue = ctx.lookup('venues', e.venue, {
            code: 'VENUE_NOT_FOUND', message: `La sede '${e.venue}' no existe.`
        }).name;
        e.eventType = ctx.lookup('eventTypes', e.eventType, {
            code: 'EVENT_TYPE_NOT_FOUND', message: `El tipo de evento '${e.eventType}' no existe.`
        }).name;

        if (ctx.changed('dateTime') && e.dateTime <= ctx.now) {
            ctx.fail('EVENT_DATE_NOT_FUTURE', 'La fecha del evento debe ser posterior a la actual.');
        }
    },

    example: {
        id: '606660777',
        name: 'Andrea',
        firstName: 'Castro',
        lastName: 'Solís',
        phone: '81112233',
        email: 'andrea@gmail.com',
        address: 'San José, Montes de Oca',
        institution: 'UTN',
        venue: 'Auditorio Principal',
        seatNum: 'A-12',
        eventType: 'Congreso Académico',
        dateTime: '2025-06-20 20:00'
    }
};
