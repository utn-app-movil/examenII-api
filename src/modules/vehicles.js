const { text } = require('./helpers');

module.exports = {
    key: 'vehicles',
    path: 'vehicles',
    activity: 'Veh',
    title: 'Flotilla de vehículos',
    schemaName: 'Vehicle',
    idPrefix: 'VEH',
    label: { singular: 'vehículo', plural: 'vehículos', gender: 'm' },

    fields: {
        licensePlate: {
            type: 'string', required: true, upper: true,
            pattern: /^(\d{6}|[A-Z]{2,3}-\d{3,6})$/,
            patternMessage: 'Placa inválida: 6 dígitos (123456) o 2-3 letras, guion y 3-6 dígitos (CL-154920).',
            description: 'Placa costarricense: ^\\d{6}$ o ^[A-Z]{2,3}-\\d{3,6}$. Única.'
        },
        brand: text('Marca (tbl_marcas).'),
        fuelType: text('Tipo de combustible (tbl_combustibles).'),
        passengerCapacity: { type: 'integer', required: true, gt: 0, description: 'Capacidad de pasajeros (> 0).' }
    },

    catalog: {
        brands: {
            table: 'tbl_marcas',
            description: 'Marcas de vehículos.',
            data: ['Toyota', 'Nissan', 'Hyundai', 'Kia', 'Mitsubishi', 'Suzuki', 'Honda', 'Mazda', 'Chevrolet', 'Isuzu']
                .map((name, i) => ({ id: `MRC-${String(i + 1).padStart(2, '0')}`, name }))
        },
        fuelTypes: {
            table: 'tbl_combustibles',
            description: 'Tipos de combustible.',
            data: [
                { id: 'CMB-01', name: 'Gasolina' },
                { id: 'CMB-02', name: 'Diésel' },
                { id: 'CMB-03', name: 'Eléctrico' },
                { id: 'CMB-04', name: 'Híbrido' },
                { id: 'CMB-05', name: 'Gas LP' }
            ]
        }
    },

    filters: {
        brand: { field: 'brand', op: 'eq', description: 'Marca.' },
        fuelType: { field: 'fuelType', op: 'eq', description: 'Tipo de combustible.' }
    },

    sort: [['licensePlate', 'asc']],

    unique: [
        { fields: ['licensePlate'], code: 'LICENSE_PLATE_DUPLICATE', message: 'Ya existe un vehículo con esa placa.' }
    ],

    businessRules: [
        ['licensePlate debe cumplir ^\\d{6}$ o ^[A-Z]{2,3}-\\d{3,6}$; passengerCapacity > 0.', 'VALIDATION_ERROR'],
        ['brand debe existir en tbl_marcas.', 'BRAND_NOT_FOUND'],
        ['fuelType debe existir en tbl_combustibles.', 'FUEL_TYPE_NOT_FOUND'],
        ['licensePlate es única.', 'LICENSE_PLATE_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        e.brand = ctx.lookup('brands', e.brand, {
            code: 'BRAND_NOT_FOUND', message: `La marca '${e.brand}' no existe.`
        }).name;
        e.fuelType = ctx.lookup('fuelTypes', e.fuelType, {
            code: 'FUEL_TYPE_NOT_FOUND', message: `El tipo de combustible '${e.fuelType}' no existe.`
        }).name;
    },

    example: {
        id: 'VEH-606',
        licensePlate: 'CL-154920',
        brand: 'Toyota',
        fuelType: 'Diésel',
        passengerCapacity: 5
    }
};
