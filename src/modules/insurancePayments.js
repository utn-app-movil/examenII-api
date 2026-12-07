const { text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'insurance-payments',
    path: 'insurance-payments',
    activity: 'Payen',
    title: 'Pagos de pólizas de seguro',
    schemaName: 'InsurancePayment',
    label: { singular: 'póliza de seguro', plural: 'pólizas de seguro', gender: 'f' },

    fields: {
        ...personFields('del asegurado'),
        policyNumber: text('Número de póliza (txtPolicyNum), único.', { upper: true, maxLength: 30 }),
        insurer: text('Aseguradora (spnInsurer, tbl_aseguradoras); se acepta el código o el nombre y se guarda el código.'),
        premium: { type: 'number', required: true, gt: 0, description: 'Prima (txtPremium).' },
        coverage: { type: 'number', required: true, gt: 0, description: 'Cobertura (txtCoverage).' }
    },

    catalog: {
        insurers: {
            table: 'tbl_aseguradoras',
            description: 'Aseguradoras (spnInsurer).',
            data: [
                { code: 'INS', name: 'Instituto Nacional de Seguros' },
                { code: 'ASSA', name: 'ASSA Compañía de Seguros' },
                { code: 'MAPFRE', name: 'MAPFRE Seguros Costa Rica' },
                { code: 'PALIG', name: 'Pan-American Life Insurance' },
                { code: 'SAGICOR', name: 'Sagicor Costa Rica' }
            ]
        },
        baseCoverages: {
            table: 'tbl_coberturas_base',
            description: 'Cobertura mínima y prima mínima por aseguradora.',
            data: [
                { insurer: 'INS', minCoverage: 1000000.00, minPremium: 10000.00 },
                { insurer: 'ASSA', minCoverage: 2000000.00, minPremium: 15000.00 },
                { insurer: 'MAPFRE', minCoverage: 1500000.00, minPremium: 12000.00 },
                { insurer: 'PALIG', minCoverage: 5000000.00, minPremium: 25000.00 },
                { insurer: 'SAGICOR', minCoverage: 1000000.00, minPremium: 10000.00 }
            ]
        }
    },

    filters: {
        ...personFilters(),
        insurer: { field: 'insurer', op: 'eq', description: 'Código de aseguradora.' },
        policyNumber: { field: 'policyNumber', op: 'contains', description: 'Número de póliza (contiene).' }
    },

    sort: [['policyNumber', 'asc']],

    unique: [
        { fields: ['policyNumber'], code: 'POLICY_NUMBER_DUPLICATE', message: 'Ya existe una póliza con ese número.' }
    ],

    businessRules: [
        ['insurer debe existir en tbl_aseguradoras.', 'INSURER_NOT_FOUND'],
        ['premium debe ser estrictamente menor que coverage.', 'PREMIUM_NOT_LESS_THAN_COVERAGE'],
        ['premium debe cubrir la prima base de la aseguradora (tbl_coberturas_base).', 'PREMIUM_BELOW_BASE'],
        ['coverage debe ser al menos la cobertura base de la aseguradora.', 'COVERAGE_BELOW_BASE'],
        ['policyNumber es único.', 'POLICY_NUMBER_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        e.insurer = ctx.lookup('insurers', e.insurer, {
            by: ['code', 'name'], code: 'INSURER_NOT_FOUND', message: `La aseguradora '${e.insurer}' no existe.`
        }).code;

        if (e.premium >= e.coverage) {
            ctx.fail('PREMIUM_NOT_LESS_THAN_COVERAGE', 'La prima debe ser menor que el monto de cobertura.');
        }

        const base = ctx.catalog.baseCoverages.find(b => b.insurer === e.insurer);
        if (e.premium < base.minPremium) {
            ctx.fail('PREMIUM_BELOW_BASE', `La prima debe ser al menos ${base.minPremium} para ${e.insurer}.`);
        }
        if (e.coverage < base.minCoverage) {
            ctx.fail('COVERAGE_BELOW_BASE', `La cobertura debe ser al menos ${base.minCoverage} para ${e.insurer}.`);
        }
    },

    example: {
        id: '665550444',
        name: 'Beatriz',
        firstName: 'Castro',
        lastName: 'Campos',
        phone: '87771122',
        email: 'beatriz@gmail.com',
        address: 'San José, Desamparados',
        policyNumber: 'POL-99283',
        insurer: 'INS',
        premium: 35000.00,
        coverage: 15000000.00
    }
};
