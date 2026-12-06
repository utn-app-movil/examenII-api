const { text, optionalText } = require('./helpers');

module.exports = {
    key: 'notifications',
    path: 'notifications',
    activity: 'Notif',
    title: 'Notificaciones del sistema',
    schemaName: 'Notification',
    idPrefix: 'NTF',
    label: { singular: 'notificación', plural: 'notificaciones', gender: 'f' },

    fields: {
        title: text('Título.'),
        message: text('Descripción (mínimo 10 caracteres).', { minLength: 10, maxLength: 1000 }),
        priority: text('Prioridad (tbl_prioridades): Baja, Media, Alta o Crítica.'),
        read: { type: 'boolean', default: false, description: 'Leída.' },
        channel: optionalText('Canal de envío (tbl_canales_envio).'),
        createdAt: { type: 'datetime', computed: true, description: 'Fecha y hora de creación (YYYY-MM-DD HH:mm), asignada por el servidor.' }
    },

    catalog: {
        priorities: {
            table: 'tbl_prioridades',
            description: 'Prioridades; level indica la posición en el Spinner (1 = Baja).',
            data: [
                { id: 1, name: 'Baja', level: 1 },
                { id: 2, name: 'Media', level: 2 },
                { id: 3, name: 'Alta', level: 3 },
                { id: 4, name: 'Crítica', level: 4 }
            ]
        },
        sendChannels: {
            table: 'tbl_canales_envio',
            description: 'Canales de envío.',
            data: [
                { id: 'CNL-01', name: 'Push' },
                { id: 'CNL-02', name: 'Correo electrónico' },
                { id: 'CNL-03', name: 'SMS' },
                { id: 'CNL-04', name: 'In-App' }
            ]
        }
    },

    filters: {
        priority: { field: 'priority', op: 'eq', description: 'Prioridad (Baja, Media, Alta, Crítica).' },
        read: { field: 'read', op: 'bool', description: 'Leída.' }
    },

    sort: [['createdAt', 'desc']],

    businessRules: [
        ['message (descripción) debe tener al menos 10 caracteres.', 'VALIDATION_ERROR'],
        ['priority debe existir en tbl_prioridades.', 'PRIORITY_NOT_FOUND'],
        ['channel, si se envía, debe existir en tbl_canales_envio.', 'SEND_CHANNEL_NOT_FOUND'],
        ['createdAt lo asigna el servidor al crear y no cambia.', null]
    ],

    rules(e, ctx) {
        e.priority = ctx.lookup('priorities', e.priority, {
            code: 'PRIORITY_NOT_FOUND', message: `La prioridad '${e.priority}' no existe.`
        }).name;

        if (e.channel !== null) {
            e.channel = ctx.lookup('sendChannels', e.channel, {
                code: 'SEND_CHANNEL_NOT_FOUND', message: `El canal de envío '${e.channel}' no existe.`
            }).name;
        }
    },

    compute(e, ctx) {
        e.createdAt = ctx.previous?.createdAt ?? ctx.now;
    },

    example: {
        id: 'NTF-012',
        title: 'Mantenimiento Programado',
        message: 'El servidor estará fuera de línea de 2am a 4am.',
        priority: 'Alta',
        read: false,
        channel: 'Push',
        createdAt: '2025-03-28 16:45'
    }
};
