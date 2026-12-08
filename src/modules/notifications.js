const { text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'notifications',
    path: 'notifications',
    activity: 'Notif',
    title: 'Notificaciones del sistema',
    schemaName: 'Notification',
    label: { singular: 'notificación', plural: 'notificaciones', gender: 'f' },

    fields: {
        ...personFields('del emisor'),
        title: text('Título (txtTitle).', { maxLength: 100 }),
        message: text('Contenido del mensaje (txtMessage), 10 a 500 caracteres.', { minLength: 10, maxLength: 500 }),
        priority: text('Prioridad (spnPriority, tbl_prioridades).'),
        read: { type: 'boolean', default: false, description: 'Leída (chkRead).' }
    },

    catalog: {
        priorities: {
            table: 'tbl_prioridades',
            description: 'Niveles de prioridad (spnPriority).',
            data: [
                { id: 1, name: 'Baja' },
                { id: 2, name: 'Media' },
                { id: 3, name: 'Alta' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        priority: { field: 'priority', op: 'eq', description: 'Prioridad.' },
        read: { field: 'read', op: 'bool', description: 'Leídas / no leídas.' },
        title: { field: 'title', op: 'contains', description: 'Título (contiene).' }
    },

    sort: [['createdAt', 'desc']],

    unique: [
        { fields: ['id', 'title'], when: n => !n.read, code: 'NOTIFICATION_ALREADY_PENDING', message: 'La persona ya tiene una notificación sin leer con ese título.' }
    ],

    businessRules: [
        ['message debe tener entre 10 y 500 caracteres.', 'VALIDATION_ERROR'],
        ['priority debe existir en tbl_prioridades.', 'PRIORITY_NOT_FOUND'],
        ['Una persona (id) puede recibir varias notificaciones, pero no dos sin leer con el mismo título.', 'NOTIFICATION_ALREADY_PENDING', 409]
    ],

    rules(e, ctx) {
        e.priority = ctx.lookup('priorities', e.priority, {
            code: 'PRIORITY_NOT_FOUND', message: `La prioridad '${e.priority}' no existe.`
        }).name;
    },

    example: {
        id: '443330222',
        name: 'Admin',
        firstName: 'Sistemas',
        lastName: 'UTN',
        phone: '24355000',
        email: 'soporte@utn.ac.cr',
        address: 'Alajuela, Villa Bonita',
        title: 'Mantenimiento Programado',
        message: 'El servidor estará fuera de línea de 2am a 4am para actualización.',
        priority: 'Alta',
        read: false
    }
};
