const { text, personFields, personFilters, territoryCatalogs, resolveLocation, RULE } = require('./helpers');
const { round2 } = require('../utils/numberUtils');

module.exports = {
    key: 'water-readings',
    path: 'water-readings',
    activity: 'Wat',
    title: 'Lecturas de agua',
    schemaName: 'WaterReading',
    label: { singular: 'lectura de agua', plural: 'lecturas de agua', gender: 'f' },

    fields: {
        ...personFields('del abonado', { addressLabel: 'Dirección del abonado (txtAddress).' }),
        province: text('Provincia (spnProvince, tbl_provincias).'),
        canton: text('Cantón de la provincia (spnCanton, tbl_cantones).'),
        district: text('Distrito del cantón (spnDistrict, tbl_distritos).'),
        sector: text('Sector (spnSector, tbl_sectores_medidor), de la provincia seleccionada.'),
        meterNumber: text('Número de medidor (txtMeterNumber); pertenece a una sola persona.', { upper: true, maxLength: 30 }),
        previousReading: { type: 'integer', required: true, min: 0, description: 'Lectura anterior en m³ (txtPreviousReading).' },
        currentReading: { type: 'integer', required: true, min: 0, description: 'Lectura actual en m³ (txtCurrentReading), >= previousReading.' },
        consumptionM3: { type: 'integer', computed: true, description: 'Consumo en m³ (txtConsumptionM3): currentReading - previousReading.' },
        estimatedCost: { type: 'number', computed: true, description: 'Monto estimado (txtEstimatedCost): consumptionM3 * tarifa por m³ de la provincia (tbl_tarifa_m3).' }
    },

    catalog: {
        ...territoryCatalogs,
        m3Rates: {
            table: 'tbl_tarifa_m3',
            description: 'Tarifa por metro cúbico según la provincia (colones).',
            data: [
                { province: 'San José', ratePerM3: 550.00 },
                { province: 'Alajuela', ratePerM3: 500.00 },
                { province: 'Cartago', ratePerM3: 480.00 },
                { province: 'Heredia', ratePerM3: 520.00 },
                { province: 'Guanacaste', ratePerM3: 600.00 },
                { province: 'Puntarenas', ratePerM3: 580.00 },
                { province: 'Limón', ratePerM3: 530.00 }
            ]
        }
    },

    // Reference data: validated by the API, not a Room table of the Activity (not returned by /catalog)
    reference: {
        meterSectors: {
            table: 'tbl_sectores_medidor',
            description: 'Sectores de medidores por provincia.',
            data: [
                { id: 'SEC-01', name: 'Sector Norte - Alajuela', province: 'Alajuela' },
                { id: 'SEC-02', name: 'Sector Sur - Alajuela', province: 'Alajuela' },
                { id: 'SEC-03', name: 'Sector Centro - San José', province: 'San José' },
                { id: 'SEC-04', name: 'Sector Este - San José', province: 'San José' },
                { id: 'SEC-05', name: 'Sector Centro - Heredia', province: 'Heredia' },
                { id: 'SEC-06', name: 'Sector Centro - Cartago', province: 'Cartago' },
                { id: 'SEC-07', name: 'Sector Centro - Liberia', province: 'Guanacaste' },
                { id: 'SEC-08', name: 'Sector Costero - Puntarenas', province: 'Puntarenas' },
                { id: 'SEC-09', name: 'Sector Centro - Limón', province: 'Limón' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        province: { field: 'province', op: 'eq', description: 'Provincia.' },
        canton: { field: 'canton', op: 'eq', description: 'Cantón.' },
        district: { field: 'district', op: 'eq', description: 'Distrito.' },
        sector: { field: 'sector', op: 'eq', description: 'Sector.' },
        meterNumber: { field: 'meterNumber', op: 'contains', description: 'Medidor (contiene).' }
    },

    sort: [['meterNumber', 'asc']],

    unique: [
        { fields: ['meterNumber', 'currentReading'], code: 'READING_ALREADY_REGISTERED', message: 'Esa lectura del medidor ya está registrada.' }
    ],

    businessRules: [
        RULE.province,
        RULE.canton,
        RULE.district,
        ['sector debe existir en tbl_sectores_medidor.', 'SECTOR_NOT_FOUND'],
        ['El sector debe pertenecer a la provincia seleccionada.', 'SECTOR_PROVINCE_MISMATCH'],
        ['currentReading debe ser mayor o igual a previousReading.', 'READING_LOWER_THAN_PREVIOUS'],
        ['Debe existir una tarifa para la provincia (tbl_tarifa_m3).', 'WATER_RATE_NOT_FOUND'],
        ['Un medidor (meterNumber) pertenece a una sola persona (id): puede tener varias lecturas.', 'METER_OWNER_MISMATCH', 409],
        ['La misma lectura (currentReading) de un medidor no se registra dos veces.', 'READING_ALREADY_REGISTERED', 409],
        ['consumptionM3 = currentReading - previousReading; estimatedCost = consumptionM3 * tarifa (calculados).', null]
    ],

    rules(e, ctx) {
        resolveLocation(e, ctx, { canton: true, district: true });

        const sector = ctx.lookup('meterSectors', e.sector, {
            code: 'SECTOR_NOT_FOUND', message: `El sector '${e.sector}' no existe.`
        });
        e.sector = sector.name;

        if (sector.province !== e.province) {
            ctx.fail('SECTOR_PROVINCE_MISMATCH', `El sector ${sector.name} pertenece a ${sector.province}, no a ${e.province}.`);
        }
        if (e.currentReading < e.previousReading) {
            ctx.fail('READING_LOWER_THAN_PREVIOUS', 'La lectura actual debe ser mayor o igual a la lectura anterior.');
        }
        if (!ctx.catalog.m3Rates.some(r => r.province === e.province)) {
            ctx.fail('WATER_RATE_NOT_FOUND', `No hay tarifa por m³ para ${e.province}.`);
        }

        const owner = ctx.others.find(other => other.meterNumber === e.meterNumber && other.id !== e.id);
        if (owner) {
            ctx.fail('METER_OWNER_MISMATCH', `El medidor ${e.meterNumber} está registrado a otra persona (${owner.id}).`, 409);
        }
    },

    compute(e, ctx) {
        const { ratePerM3 } = ctx.catalog.m3Rates.find(r => r.province === e.province);
        e.consumptionM3 = e.currentReading - e.previousReading;
        e.estimatedCost = round2(e.consumptionM3 * ratePerM3);
    },

    example: {
        id: '876660777',
        name: 'Alonso',
        firstName: 'Navarro',
        lastName: 'Vargas',
        phone: '81110022',
        email: 'alonso@gmail.com',
        address: 'Alajuela, San Antonio',
        province: 'Alajuela',
        canton: 'Alajuela Central',
        district: 'Alajuela',
        sector: 'Sector Norte - Alajuela',
        meterNumber: 'MED-00948',
        previousReading: 1250,
        currentReading: 1285,
        consumptionM3: 35,
        estimatedCost: 17500.00
    }
};
