const { text, personFields, personFilters, territoryCatalogs, resolveLocation, RULE } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'clients',
    path: 'clients',
    activity: 'Cli',
    title: 'Clientes empresa',
    schemaName: 'Client',
    label: { singular: 'cliente', plural: 'clientes', gender: 'm' },

    fields: {
        ...personFields('de la persona contacto', { addressLabel: 'Dirección detallada (txtAddress).' }),
        companyName: text('Razón social (txtCompanyName).'),
        corporateId: { type: 'string', required: true, pattern: /^\d{10}$/, patternMessage: 'Debe tener 10 dígitos.', description: 'Cédula jurídica de 10 dígitos (txtCorporateId), única.' },
        province: text('Provincia (spnProvince, tbl_provincias).'),
        canton: text('Cantón de la provincia (spnCanton, tbl_cantones).'),
        district: text('Distrito del cantón (spnDistrict, tbl_distritos).'),
        services: { type: 'array', required: true, minItems: 1, description: 'Servicios contratados (chkConsulting, chkSupport, chkDev, chkMaint; tbl_servicios); al menos uno.' }
    },

    catalog: {
        ...territoryCatalogs,
        services: {
            table: 'tbl_servicios',
            description: 'Servicios que puede contratar un cliente (CheckBoxes).',
            data: [
                { id: 'SRV-01', name: 'Consultoría', checkBox: 'chkConsulting' },
                { id: 'SRV-02', name: 'Soporte', checkBox: 'chkSupport' },
                { id: 'SRV-03', name: 'Desarrollo', checkBox: 'chkDev' },
                { id: 'SRV-04', name: 'Mantenimiento', checkBox: 'chkMaint' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        companyName: { field: 'companyName', op: 'contains', description: 'Razón social (contiene).' },
        province: { field: 'province', op: 'eq', description: 'Provincia.' },
        canton: { field: 'canton', op: 'eq', description: 'Cantón.' },
        district: { field: 'district', op: 'eq', description: 'Distrito.' },
        service: { op: 'custom', type: 'string', description: 'Clientes que contrataron el servicio.', test: (e, value) => (e.services || []).some(s => sameText(s, value)) }
    },

    sort: [['companyName', 'asc']],

    unique: [
        { fields: ['corporateId'], code: 'CORPORATE_ID_DUPLICATE', message: 'Ya existe un cliente con esa cédula jurídica.' }
    ],

    businessRules: [
        RULE.province,
        RULE.canton,
        RULE.district,
        ['Debe seleccionar al menos un servicio.', 'VALIDATION_ERROR'],
        ['Cada servicio debe existir en tbl_servicios.', 'SERVICE_NOT_FOUND'],
        ['corporateId es único.', 'CORPORATE_ID_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        resolveLocation(e, ctx, { canton: true, district: true });

        e.services = e.services.map(name => ctx.lookup('services', name, {
            code: 'SERVICE_NOT_FOUND', message: `El servicio '${name}' no existe.`
        }).name);
    },

    example: {
        id: '303330444',
        name: 'Juan',
        firstName: 'Pérez',
        lastName: 'Gómez',
        phone: '22334455',
        email: 'contacto@techcr.com',
        address: 'De la iglesia 100m norte',
        companyName: 'Tech Solutions CR',
        corporateId: '3101123456',
        province: 'San José',
        canton: 'Escazú',
        district: 'San Rafael',
        services: ['Desarrollo', 'Soporte']
    }
};
