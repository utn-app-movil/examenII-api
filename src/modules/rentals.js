const { text, territoryCatalogs, resolveLocation, RULE } = require('./helpers');
const { daysBetween } = require('../utils/dateUtils');

module.exports = {
    key: 'rentals',
    path: 'rentals',
    activity: 'Rent',
    title: 'Gestión de alquileres',
    schemaName: 'Rental',
    idPrefix: 'RNT',
    label: { singular: 'contrato de alquiler', plural: 'contratos de alquiler', gender: 'm' },

    fields: {
        tenantName: text('Nombre del inquilino.'),
        province: text('Provincia (spnProvince, tbl_provincias); debe coincidir con la de la propiedad.'),
        canton: text('Cantón de la provincia (spnCanton, tbl_cantones).'),
        district: text('Distrito del cantón (spnDistrict, tbl_distritos).'),
        propertyCode: text('Código de propiedad (spnProperty, tbl_propiedades).', { upper: true }),
        monthlyRent: { type: 'number', required: true, gt: 0, description: 'Renta mensual.' },
        deposit: { type: 'number', required: true, min: 0, description: 'Depósito de garantía; al menos el % mínimo de la renta (tbl_porcentaje_deposito).' },
        startDate: { type: 'date', required: true, description: 'Inicio del contrato (YYYY-MM-DD).' },
        endDate: { type: 'date', required: true, description: 'Fin del contrato (YYYY-MM-DD), posterior a startDate.' },
        totalDays: { type: 'integer', computed: true, description: 'Días de alquiler = endDate - startDate.' }
    },

    catalog: {
        ...territoryCatalogs,
        properties: {
            table: 'tbl_propiedades',
            description: 'Inmuebles disponibles con su provincia.',
            data: [
                { code: 'DEP-202', name: 'Apartamento Sabana Norte 202', province: 'San José', type: 'Apartamento' },
                { code: 'DEP-101', name: 'Apartamento Escazú 101', province: 'San José', type: 'Apartamento' },
                { code: 'CAS-301', name: 'Casa en Santa Ana', province: 'San José', type: 'Casa' },
                { code: 'LOC-120', name: 'Local comercial Alajuela centro', province: 'Alajuela', type: 'Local' },
                { code: 'DEP-605', name: 'Apartamento Cartago centro', province: 'Cartago', type: 'Apartamento' },
                { code: 'CAS-410', name: 'Casa en Heredia centro', province: 'Heredia', type: 'Casa' },
                { code: 'CAS-515', name: 'Casa de playa Tamarindo', province: 'Guanacaste', type: 'Casa' },
                { code: 'DEP-612', name: 'Apartamento Puntarenas paseo', province: 'Puntarenas', type: 'Apartamento' },
                { code: 'LOC-701', name: 'Local comercial Limón centro', province: 'Limón', type: 'Local' }
            ]
        },
        depositPercentages: {
            table: 'tbl_porcentaje_deposito',
            description: 'Porcentaje mínimo de depósito sobre la renta mensual.',
            data: [
                { id: 'DEP-MIN', description: 'Depósito mínimo de garantía', minPercentage: 50 }
            ]
        }
    },

    filters: {
        province: { field: 'province', op: 'eq', description: 'Provincia.' },
        canton: { field: 'canton', op: 'eq', description: 'Cantón.' },
        district: { field: 'district', op: 'eq', description: 'Distrito.' },
        propertyCode: { field: 'propertyCode', op: 'eq', description: 'Propiedad.' },
        minRent: { field: 'monthlyRent', op: 'gte', description: 'Renta mínima.' },
        maxRent: { field: 'monthlyRent', op: 'lte', description: 'Renta máxima.' },
        tenantName: { field: 'tenantName', op: 'contains', description: 'Inquilino (contiene).' }
    },

    sort: [['startDate', 'desc']],

    businessRules: [
        RULE.province,
        RULE.canton,
        RULE.district,
        ['propertyCode debe existir en tbl_propiedades.', 'PROPERTY_NOT_FOUND'],
        ['La propiedad debe estar en la provincia seleccionada.', 'PROPERTY_PROVINCE_MISMATCH'],
        ['endDate debe ser posterior a startDate.', 'INVALID_DATE_RANGE'],
        ['deposit >= monthlyRent * minPercentage / 100 (tbl_porcentaje_deposito, 50%).', 'DEPOSIT_BELOW_MINIMUM'],
        ['Una propiedad no puede tener dos contratos con fechas que se traslapan.', 'PROPERTY_ALREADY_RENTED', 409],
        ['totalDays = endDate - startDate (calculado).', null]
    ],

    rules(e, ctx) {
        resolveLocation(e, ctx, { canton: true, district: true });

        const property = ctx.lookup('properties', e.propertyCode, {
            by: 'code', code: 'PROPERTY_NOT_FOUND', message: `La propiedad '${e.propertyCode}' no existe.`
        });
        e.propertyCode = property.code;

        if (property.province !== e.province) {
            ctx.fail('PROPERTY_PROVINCE_MISMATCH', `La propiedad ${property.code} está en ${property.province}, no en ${e.province}.`);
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
            ctx.fail('PROPERTY_ALREADY_RENTED', 'La propiedad ya tiene un contrato en esas fechas.', 409);
        }
    },

    compute(e) {
        e.totalDays = daysBetween(e.startDate, e.endDate);
    },

    example: {
        id: 'RNT-109',
        tenantName: 'Sofía Rojas',
        province: 'San José',
        canton: 'San José Central',
        district: 'Merced',
        propertyCode: 'DEP-202',
        monthlyRent: 350000.00,
        deposit: 175000.00,
        startDate: '2025-02-01',
        endDate: '2026-02-01',
        totalDays: 365
    }
};
