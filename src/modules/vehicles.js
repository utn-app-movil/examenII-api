const { text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'vehicles',
    path: 'vehicles',
    activity: 'Veh',
    title: 'Flotilla de vehículos eléctricos',
    schemaName: 'VehicleCharge',
    label: { singular: 'registro de carga', plural: 'registros de carga', gender: 'm' },

    fields: {
        ...personFields('del conductor'),
        vehicleId: text('Id del vehículo (txtVehicleId), p. ej. VEH-2024-A.', { upper: true, maxLength: 30 }),
        rangeKm: { type: 'number', required: true, gt: 0, description: 'Autonomía estimada en km (txtRangeKm).' },
        initialBattery: { type: 'number', required: true, min: 0, max: 100, description: 'Batería inicial % (txtInitialBattery).' },
        finalBattery: { type: 'number', required: true, min: 0, max: 100, description: 'Batería final % (txtFinalBattery), mayor que la inicial.' },
        brand: text('Marca (spnBrand, tbl_marcas).'),
        vehicleType: text('Tipo de vehículo (spnVehicleType, tbl_tipos_vehiculo).'),
        chargeDate: { type: 'datetime', required: true, description: 'Fecha y hora de la carga (txtChargeDate, YYYY-MM-DD HH:mm), menor o igual a la actual.' }
    },

    catalog: {
        brands: {
            table: 'tbl_marcas',
            description: 'Marcas de vehículos eléctricos (spnBrand).',
            data: [
                { id: 'MAR-01', name: 'BYD' },
                { id: 'MAR-02', name: 'Tesla' },
                { id: 'MAR-03', name: 'Nissan' },
                { id: 'MAR-04', name: 'Hyundai' },
                { id: 'MAR-05', name: 'Kia' },
                { id: 'MAR-06', name: 'JAC' }
            ]
        },
        vehicleTypes: {
            table: 'tbl_tipos_vehiculo',
            description: 'Tipos de vehículo eléctrico (spnVehicleType).',
            data: [
                { id: 'TVE-01', name: 'SUV Eléctrico' },
                { id: 'TVE-02', name: 'Sedán Eléctrico' },
                { id: 'TVE-03', name: 'Hatchback Eléctrico' },
                { id: 'TVE-04', name: 'Pickup Eléctrico' },
                { id: 'TVE-05', name: 'Van Eléctrica' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        vehicleId: { field: 'vehicleId', op: 'eq', description: 'Vehículo.' },
        brand: { field: 'brand', op: 'eq', description: 'Marca.' },
        vehicleType: { field: 'vehicleType', op: 'eq', description: 'Tipo de vehículo.' },
        date: { field: 'chargeDate', op: 'date', description: 'Día de la carga (YYYY-MM-DD).' }
    },

    sort: [['chargeDate', 'desc']],

    unique: [
        { fields: ['vehicleId', 'chargeDate'], code: 'CHARGE_ALREADY_REGISTERED', message: 'El vehículo ya tiene una carga registrada en esa fecha y hora.' }
    ],

    businessRules: [
        ['initialBattery y finalBattery entre 0 y 100.', 'VALIDATION_ERROR'],
        ['finalBattery debe ser mayor que initialBattery.', 'INVALID_BATTERY_LEVELS'],
        ['brand debe existir en tbl_marcas.', 'BRAND_NOT_FOUND'],
        ['vehicleType debe existir en tbl_tipos_vehiculo.', 'VEHICLE_TYPE_NOT_FOUND'],
        ['chargeDate no puede ser posterior a la actual (se valida al crear o al cambiarla).', 'CHARGE_DATE_IN_FUTURE'],
        ['Un vehículo (vehicleId) pertenece a una sola persona (id).', 'VEHICLE_OWNER_MISMATCH', 409],
        ['Un vehículo puede tener varias cargas, pero no dos en la misma fecha y hora.', 'CHARGE_ALREADY_REGISTERED', 409]
    ],

    rules(e, ctx) {
        if (e.finalBattery <= e.initialBattery) {
            ctx.fail('INVALID_BATTERY_LEVELS', 'La batería final debe ser mayor que la inicial.');
        }
        e.brand = ctx.lookup('brands', e.brand, {
            code: 'BRAND_NOT_FOUND', message: `La marca '${e.brand}' no existe.`
        }).name;
        e.vehicleType = ctx.lookup('vehicleTypes', e.vehicleType, {
            code: 'VEHICLE_TYPE_NOT_FOUND', message: `El tipo de vehículo '${e.vehicleType}' no existe.`
        }).name;

        if (ctx.changed('chargeDate') && e.chargeDate > ctx.now) {
            ctx.fail('CHARGE_DATE_IN_FUTURE', 'La fecha de carga no puede ser posterior a la actual.');
        }

        const owner = ctx.others.find(other => other.vehicleId === e.vehicleId && other.id !== e.id);
        if (owner) {
            ctx.fail('VEHICLE_OWNER_MISMATCH', `El vehículo ${e.vehicleId} está registrado a otra persona (${owner.id}).`, 409);
        }
    },

    example: {
        id: '765550666',
        name: 'Carlos',
        firstName: 'Jiménez',
        lastName: 'Pérez',
        phone: '83332200',
        email: 'carlos.j@gmail.com',
        address: 'Heredia, Barva',
        vehicleId: 'VEH-2024-A',
        rangeKm: 350.0,
        initialBattery: 15.0,
        finalBattery: 100.0,
        brand: 'BYD',
        vehicleType: 'SUV Eléctrico',
        chargeDate: '2025-01-10 10:00'
    }
};
