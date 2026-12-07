const { text, territoryCatalogs, resolveLocation, RULE } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'clients',
    path: 'clients',
    activity: 'Cli',
    title: 'Clientes empresa',
    schemaName: 'Client',
    idPrefix: 'CLI',
    label: { singular: 'cliente', plural: 'clientes', gender: 'm' },

    fields: {
        companyName: text('Nombre de la empresa.'),
        corporateId: { type: 'string', required: true, pattern: /^\d{10}$/, patternMessage: 'La cédula jurídica debe tener exactamente 10 dígitos.', description: 'Cédula jurídica (10 dígitos).' },
        province: text('Provincia (tbl_provincias).'),
        canton: text('Cantón de la provincia (tbl_cantones).'),
        district: text('Distrito del cantón (tbl_distritos).'),
        services: { type: 'array', required: true, minItems: 1, description: 'Servicios contratados (tbl_servicios), al menos uno.' }
    },

    catalog: {
        ...territoryCatalogs,
        services: {
            table: 'tbl_servicios',
            description: 'Servicios que se pueden contratar (CheckBoxes).',
            data: [
                { id: 'SRV-01', name: 'Consultoría' },
                { id: 'SRV-02', name: 'Soporte' },
                { id: 'SRV-03', name: 'Desarrollo' },
                { id: 'SRV-04', name: 'Mantenimiento' }
            ]
        }
    },

    filters: {
        province: { field: 'province', op: 'eq', description: 'Provincia.' },
        canton: { field: 'canton', op: 'eq', description: 'Cantón.' },
        district: { field: 'district', op: 'eq', description: 'Distrito.' },
        companyName: { field: 'companyName', op: 'contains', description: 'Nombre de la empresa (contiene).' },
        service: {
            op: 'custom', type: 'string', description: 'Clientes que contrataron este servicio.',
            test: (client, value) => client.services.some(service => sameText(service, value))
        }
    },

    sort: [['companyName', 'asc']],

    unique: [
        { fields: ['corporateId'], code: 'CORPORATE_ID_DUPLICATE', message: 'Ya existe un cliente con esa cédula jurídica.' }
    ],

    businessRules: [
        ['corporateId es requerida y debe tener exactamente 10 dígitos.', 'VALIDATION_ERROR'],
        RULE.province,
        RULE.canton,
        RULE.district,
        ['Debe seleccionar al menos un servicio, y cada servicio debe existir en tbl_servicios.', 'SERVICE_NOT_FOUND'],
        ['La cédula jurídica no se puede repetir.', 'CORPORATE_ID_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        resolveLocation(e, ctx, { canton: true, district: true });

        e.services = e.services.map(name => ctx.lookup('services', name, {
            code: 'SERVICE_NOT_FOUND', message: `El servicio '${name}' no existe.`
        }).name);
    },

    example: {
        id: 'CLI-501',
        companyName: 'Tech Solutions CR',
        corporateId: '3101123456',
        province: 'San José',
        canton: 'Escazú',
        district: 'San Rafael',
        services: ['Desarrollo', 'Soporte']
    }
};
