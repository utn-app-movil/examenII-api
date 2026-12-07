const { text, personFields, personFilters } = require('./helpers');
const { round2 } = require('../utils/numberUtils');

module.exports = {
    key: 'recycling',
    path: 'recycling',
    activity: 'Recy',
    title: 'Centro de reciclaje',
    schemaName: 'RecyclingDelivery',
    label: { singular: 'entrega de reciclaje', plural: 'entregas de reciclaje', gender: 'f' },

    fields: {
        ...personFields('del reciclador'),
        centerName: text('Nombre del centro de acopio (txtCenterName).'),
        materialType: text('Material (spnMaterialType, tbl_materiales_reciclables).'),
        weightKg: { type: 'number', required: true, gt: 0, description: 'Peso entregado en kg (txtWeightKg), > 0.' },
        pointsEarned: { type: 'number', computed: true, description: 'Puntos otorgados (txtPointsEarned): weightKg * puntos por kg del material (tbl_puntos_kg).' }
    },

    catalog: {
        recyclableMaterials: {
            table: 'tbl_materiales_reciclables',
            description: 'Materiales reciclables (spnMaterialType).',
            data: [
                { id: 'MAT-01', name: 'Plástico' },
                { id: 'MAT-02', name: 'Vidrio' },
                { id: 'MAT-03', name: 'Cartón' },
                { id: 'MAT-04', name: 'Aluminio' },
                { id: 'MAT-05', name: 'Papel' }
            ]
        },
        pointsPerKg: {
            table: 'tbl_puntos_kg',
            description: 'Puntos otorgados por kilogramo de cada material.',
            data: [
                { material: 'Plástico', points: 10 },
                { material: 'Vidrio', points: 5 },
                { material: 'Cartón', points: 8 },
                { material: 'Aluminio', points: 20 },
                { material: 'Papel', points: 6 }
            ]
        }
    },

    filters: {
        ...personFilters(),
        materialType: { field: 'materialType', op: 'eq', description: 'Tipo de material.' },
        centerName: { field: 'centerName', op: 'contains', description: 'Centro (contiene).' }
    },

    sort: [['centerName', 'asc']],

    businessRules: [
        ['weightKg > 0.', 'VALIDATION_ERROR'],
        ['materialType debe existir en tbl_materiales_reciclables.', 'MATERIAL_NOT_FOUND'],
        ['pointsEarned = weightKg * puntos por kg (calculado).', null]
    ],

    rules(e, ctx) {
        e.materialType = ctx.lookup('recyclableMaterials', e.materialType, {
            code: 'MATERIAL_NOT_FOUND', message: `El material '${e.materialType}' no existe.`
        }).name;
    },

    compute(e, ctx) {
        const { points } = ctx.catalog.pointsPerKg.find(p => p.material === e.materialType);
        e.pointsEarned = round2(e.weightKg * points);
    },

    example: {
        id: '109990888',
        name: 'Elena',
        firstName: 'Gómez',
        lastName: 'Salas',
        phone: '83335577',
        email: 'elena@gmail.com',
        address: 'Cartago, Centro',
        centerName: 'Centro Verde Cartago',
        materialType: 'Plástico',
        weightKg: 12.5,
        pointsEarned: 125.0
    }
};
