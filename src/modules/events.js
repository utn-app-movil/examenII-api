const { text, optionalText, provincesCatalog, resolveLocation, RULE } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'events',
    path: 'events',
    activity: 'Eve',
    title: 'Gestión de eventos',
    schemaName: 'Event',
    idPrefix: 'EVE',
    label: { singular: 'evento', plural: 'eventos', gender: 'm' },

    fields: {
        eventName: text('Nombre del evento.'),
        location: text('Sede (tbl_sedes_eventos).'),
        province: text('Provincia (tbl_provincias); debe coincidir con la de la sede.'),
        capacity: { type: 'integer', required: true, min: 1, description: 'Aforo; no puede superar la capacidad máxima de la sede.' },
        eventDate: { type: 'datetime', required: true, description: 'Fecha y hora del evento (YYYY-MM-DD HH:mm), posterior a la actual.' },
        category: optionalText('Categoría (tbl_categorias_evento).')
    },

    catalog: {
        provinces: provincesCatalog,
        venues: {
            table: 'tbl_sedes_eventos',
            description: 'Sedes con su provincia y capacidad máxima.',
            data: [
                { id: 'SED-01', name: 'Auditorio Principal', province: 'San José', maxCapacity: 300 },
                { id: 'SED-02', name: 'Teatro Nacional', province: 'San José', maxCapacity: 1100 },
                { id: 'SED-03', name: 'Centro de Convenciones de Costa Rica', province: 'Heredia', maxCapacity: 5000 },
                { id: 'SED-04', name: 'Auditorio UTN Alajuela', province: 'Alajuela', maxCapacity: 400 },
                { id: 'SED-05', name: 'Gimnasio Municipal de Cartago', province: 'Cartago', maxCapacity: 1500 },
                { id: 'SED-06', name: 'Centro Cultural Liberia', province: 'Guanacaste', maxCapacity: 350 },
                { id: 'SED-07', name: 'Salón Marina Puntarenas', province: 'Puntarenas', maxCapacity: 200 },
                { id: 'SED-08', name: 'Casa de la Cultura de Limón', province: 'Limón', maxCapacity: 250 }
            ]
        },
        eventCategories: {
            table: 'tbl_categorias_evento',
            description: 'Categorías de evento.',
            data: [
                { id: 'CEV-01', name: 'Congreso' },
                { id: 'CEV-02', name: 'Conferencia' },
                { id: 'CEV-03', name: 'Concierto' },
                { id: 'CEV-04', name: 'Feria' },
                { id: 'CEV-05', name: 'Taller' },
                { id: 'CEV-06', name: 'Deportivo' }
            ]
        }
    },

    filters: {
        eventDate: { field: 'eventDate', op: 'date', description: 'Día del evento (YYYY-MM-DD).' },
        location: { field: 'location', op: 'eq', description: 'Sede.' },
        province: { field: 'province', op: 'eq', description: 'Provincia.' }
    },

    sort: [['eventDate', 'asc']],

    businessRules: [
        RULE.province,
        ['location debe existir en tbl_sedes_eventos.', 'VENUE_NOT_FOUND'],
        ['La sede debe estar en la provincia seleccionada.', 'VENUE_PROVINCE_MISMATCH'],
        ['capacity no puede superar la capacidad máxima de la sede.', 'CAPACITY_EXCEEDED'],
        ['eventDate debe ser posterior a la actual (se valida al crear o al cambiarla).', 'EVENT_DATE_NOT_FUTURE'],
        ['category, si se envía, debe existir en tbl_categorias_evento.', 'EVENT_CATEGORY_NOT_FOUND']
    ],

    rules(e, ctx) {
        resolveLocation(e, ctx);

        const venue = ctx.lookup('venues', e.location, {
            code: 'VENUE_NOT_FOUND', message: `La sede '${e.location}' no existe.`
        });
        e.location = venue.name;

        if (!sameText(venue.province, e.province)) {
            ctx.fail('VENUE_PROVINCE_MISMATCH', `La sede ${venue.name} está en ${venue.province}, no en ${e.province}.`);
        }
        if (e.capacity > venue.maxCapacity) {
            ctx.fail('CAPACITY_EXCEEDED', `El aforo (${e.capacity}) supera la capacidad máxima de la sede (${venue.maxCapacity}).`);
        }
        if (ctx.changed('eventDate') && e.eventDate <= ctx.now) {
            ctx.fail('EVENT_DATE_NOT_FUTURE', 'La fecha del evento debe ser posterior a la actual.');
        }
        if (e.category !== null) {
            e.category = ctx.lookup('eventCategories', e.category, {
                code: 'EVENT_CATEGORY_NOT_FOUND', message: `La categoría '${e.category}' no existe.`
            }).name;
        }
    },

    example: {
        id: 'EVE-10',
        eventName: 'Congreso de IA',
        location: 'Auditorio Principal',
        province: 'San José',
        capacity: 250,
        eventDate: '2025-06-20 09:00',
        category: 'Congreso'
    }
};
