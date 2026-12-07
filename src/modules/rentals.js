const { text, personFields, personFilters, territoryCatalogs, resolveLocation, RULE } = require('./helpers');

module.exports = {
    key: 'rentals',
    path: 'rentals',
    activity: 'Rent',
    title: 'Gestión de alquileres',
    schemaName: 'Rental',
    label: { singular: 'alquiler', plural: 'alquileres', gender: 'm' },

    fields: {
        ...personFields('del inquilino', { nameField: 'tenantName' }),
        province: text('Provincia (spnProvince, tbl_provincias).'),
        canton: text('Cantón de la provincia (spnCanton, tbl_cantones).'),
        district: text('Distrito del cantón (spnDistrict, tbl_distritos).'),
        propertyCode: text('Código del inmueble (spnPropertyCode, tbl_propiedades); debe estar en el distrito seleccionado.', { upper: true }),
        monthlyRent: { type: 'number', required: true, gt: 0, description: 'Renta mensual (txtMonthlyRent).' },
        deposit: { type: 'number', required: true, min: 0, description: 'Depósito de garantía (txtDeposit); al menos el % mínimo de la renta (tbl_porcentaje_deposito).' },
        startDate: { type: 'date', required: true, description: 'Inicio del contrato (txtStartDate, YYYY-MM-DD).' },
        endDate: { type: 'date', required: true, description: 'Fin del contrato (txtEndDate, YYYY-MM-DD), posterior a startDate.' }
    },

    catalog: {
        ...territoryCatalogs,
        properties: {
            table: 'tbl_propiedades',
            description: 'Inmuebles con su ubicación (filtrarlos con los spinners en cascada).',
            data: [
                { code: 'DEP-202', name: 'Apartamento Merced 202', province: 'San José', canton: 'San José Central', district: 'Merced', type: 'Apartamento' },
                { code: 'DEP-101', name: 'Apartamento Escazú 101', province: 'San José', canton: 'Escazú', district: 'San Rafael', type: 'Apartamento' },
                { code: 'CAS-301', name: 'Casa en Santa Ana', province: 'San José', canton: 'Santa Ana', district: 'Santa Ana', type: 'Casa' },
                { code: 'LOC-120', name: 'Local comercial Alajuela centro', province: 'Alajuela', canton: 'Alajuela Central', district: 'Alajuela', type: 'Local' },
                { code: 'DEP-605', name: 'Apartamento Cartago centro', province: 'Cartago', canton: 'Cartago', district: 'Oriental', type: 'Apartamento' },
                { code: 'CAS-410', name: 'Casa en Heredia centro', province: 'Heredia', canton: 'Heredia', district: 'Mercedes', type: 'Casa' },
                { code: 'CAS-515', name: 'Casa de playa Tamarindo', province: 'Guanacaste', canton: 'Santa Cruz', district: 'Tempate', type: 'Casa' },
                { code: 'DEP-612', name: 'Apartamento Puntarenas paseo', province: 'Puntarenas', canton: 'Puntarenas', district: 'Puntarenas', type: 'Apartamento' },
                { code: 'LOC-701', name: 'Local comercial Limón centro', province: 'Limón', canton: 'Limón', district: 'Limón', type: 'Local' }
            ]
        }
    },

    // Reference data: validated by the API, not a Room table of the Activity (not returned by /catalog)
    reference: {
        depositPercentages: {
            table: 'tbl_porcentaje_deposito',
            description: 'Porcentaje mínimo de depósito sobre la renta mensual.',
            data: [
                { id: 'DEP-MIN', description: 'Depósito mínimo de garantía', minPercentage: 50 }
            ]
        }
    },

    filters: {
        ...personFilters('tenantName'),
        province: { field: 'province', op: 'eq', description: 'Provincia.' },
        canton: { field: 'canton', op: 'eq', description: 'Cantón.' },
        district: { field: 'district', op: 'eq', description: 'Distrito.' },
        propertyCode: { field: 'propertyCode', op: 'eq', description: 'Inmueble.' },
        minRent: { field: 'monthlyRent', op: 'gte', description: 'Renta mínima.' },
        maxRent: { field: 'monthlyRent', op: 'lte', description: 'Renta máxima.' }
    },

    sort: [['startDate', 'desc']],

    businessRules: [
        RULE.province,
        RULE.canton,
        RULE.district,
        ['propertyCode debe existir en tbl_propiedades.', 'PROPERTY_NOT_FOUND'],
        ['El inmueble debe estar en la provincia, cantón y distrito seleccionados.', 'PROPERTY_LOCATION_MISMATCH'],
        ['endDate debe ser posterior a startDate.', 'INVALID_DATE_RANGE'],
        ['deposit >= monthlyRent * minPercentage / 100 (tbl_porcentaje_deposito, 50%).', 'DEPOSIT_BELOW_MINIMUM'],
        ['Un inmueble no puede tener dos contratos con fechas que se traslapan.', 'PROPERTY_ALREADY_RENTED', 409]
    ],

    rules(e, ctx) {
        resolveLocation(e, ctx, { canton: true, district: true });

        const property = ctx.lookup('properties', e.propertyCode, {
            by: 'code', code: 'PROPERTY_NOT_FOUND', message: `El inmueble '${e.propertyCode}' no existe.`
        });
        e.propertyCode = property.code;

        if (property.province !== e.province || property.canton !== e.canton || property.district !== e.district) {
            ctx.fail('PROPERTY_LOCATION_MISMATCH', `El inmueble ${property.code} está en ${property.district}, ${property.canton}, ${property.province}.`);
        }
        if (e.endDate <= e.startDate) {
            ctx.fail('INVALID_DATE_RANGE', 'La fecha de fin debe ser posterior a la fecha de inicio.');
        }

        const { minPercentage } = ctx.catalog.depositPercentages[0];
        const minimum = e.monthlyRent * minPercentage / 100;
        if (e.deposit < minimum) {
            ctx.fail('DEPOSIT_BELOW_MINIMUM', `El depósito debe ser al menos el ${minPercentage}% de la renta (${minimum}).`);
        }

        const overlaps = ctx.others.some(other => other.propertyCode === e.propertyCode
            && other.startDate < e.endDate && e.startDate < other.endDate);
        if (overlaps) {
            ctx.fail('PROPERTY_ALREADY_RENTED', `El inmueble ${e.propertyCode} ya está alquilado en esas fechas.`, 409);
        }
    },

    example: {
        id: '210001999',
        tenantName: 'Sofía',
        firstName: 'Rojas',
        lastName: 'Monge',
        phone: '87779900',
        email: 'sofia@gmail.com',
        address: 'Condominio La Laja, Apto 12',
        province: 'San José',
        canton: 'San José Central',
        district: 'Merced',
        propertyCode: 'DEP-202',
        monthlyRent: 350000.00,
        deposit: 175000.00,
        startDate: '2025-02-01',
        endDate: '2026-02-01'
    }
};
