const { text, personFields, personFilters, rangesOverlap } = require('./helpers');

module.exports = {
    key: 'lab-tests',
    path: 'lab-tests',
    activity: 'Ens',
    title: 'Pólizas y seguros',
    schemaName: 'InsurancePolicy',
    label: { singular: 'póliza', plural: 'pólizas', gender: 'f' },

    fields: {
        ...personFields('del asegurado titular'),
        policyNum: text('Número único de póliza (txtPolicyNum).', { upper: true, maxLength: 30 }),
        company: text('Empresa aseguradora (spnCompany, tbl_empresas_aseguradoras).'),
        insuranceType: text('Tipo de seguro (spnInsuranceType, tbl_tipos_seguro).'),
        premium: { type: 'number', required: true, gt: 0, description: 'Monto de la prima (txtPremium); al menos la prima mínima del tipo de seguro.' },
        startDate: { type: 'date', required: true, description: 'Fecha de inicio (txtStartDate, YYYY-MM-DD).' },
        expirationDate: { type: 'date', required: true, description: 'Fecha de vencimiento (txtExpirationDate, YYYY-MM-DD), posterior a startDate.' }
    },

    catalog: {
        companies: {
            table: 'tbl_empresas_aseguradoras',
            description: 'Empresas aseguradoras (spnCompany).',
            data: [
                { code: 'INS', name: 'INS' },
                { code: 'ASSA', name: 'ASSA Seguros' },
                { code: 'MAPFRE', name: 'MAPFRE' },
                { code: 'PAN', name: 'Pan-American Life' },
                { code: 'QUA', name: 'Seguros Qualitas' }
            ]
        },
        insuranceTypes: {
            table: 'tbl_tipos_seguro',
            description: 'Tipos de seguro con su prima mínima (colones).',
            data: [
                { id: 'TSE-01', name: 'Salud y Vida', minPremium: 20000.00 },
                { id: 'TSE-02', name: 'Automóvil', minPremium: 30000.00 },
                { id: 'TSE-03', name: 'Hogar', minPremium: 15000.00 },
                { id: 'TSE-04', name: 'Viajero', minPremium: 10000.00 },
                { id: 'TSE-05', name: 'Riesgos del Trabajo', minPremium: 25000.00 }
            ]
        }
    },

    filters: {
        ...personFilters(),
        company: { field: 'company', op: 'eq', description: 'Aseguradora.' },
        insuranceType: { field: 'insuranceType', op: 'eq', description: 'Tipo de seguro.' },
        policyNum: { field: 'policyNum', op: 'contains', description: 'Número de póliza (contiene).' }
    },

    sort: [['expirationDate', 'asc']],

    unique: [
        { fields: ['policyNum'], code: 'POLICY_NUMBER_DUPLICATE', message: 'Ya existe una póliza con ese número.' }
    ],

    businessRules: [
        ['company debe existir en tbl_empresas_aseguradoras.', 'COMPANY_NOT_FOUND'],
        ['insuranceType debe existir en tbl_tipos_seguro.', 'INSURANCE_TYPE_NOT_FOUND'],
        ['premium debe ser al menos la prima mínima del tipo de seguro.', 'PREMIUM_BELOW_MINIMUM'],
        ['expirationDate debe ser posterior a startDate.', 'EXPIRATION_BEFORE_START'],
        ['policyNum es único.', 'POLICY_NUMBER_DUPLICATE', 409],
        ['Una persona (id) puede tener varias pólizas, pero no dos del mismo tipo de seguro con vigencias que se traslapan.', 'POLICY_ALREADY_ACTIVE', 409]
    ],

    rules(e, ctx) {
        e.company = ctx.lookup('companies', e.company, {
            by: ['name', 'code'], code: 'COMPANY_NOT_FOUND', message: `La aseguradora '${e.company}' no existe.`
        }).name;

        const type = ctx.lookup('insuranceTypes', e.insuranceType, {
            code: 'INSURANCE_TYPE_NOT_FOUND', message: `El tipo de seguro '${e.insuranceType}' no existe.`
        });
        e.insuranceType = type.name;

        if (e.premium < type.minPremium) {
            ctx.fail('PREMIUM_BELOW_MINIMUM', `La prima mínima para ${type.name} es ${type.minPremium}.`);
        }
        if (e.expirationDate <= e.startDate) {
            ctx.fail('EXPIRATION_BEFORE_START', 'La fecha de vencimiento debe ser posterior a la de inicio.');
        }

        const overlapping = ctx.others.find(other => other.id === e.id && other.insuranceType === e.insuranceType
            && rangesOverlap(e.startDate, e.expirationDate, other.startDate, other.expirationDate));
        if (overlapping) {
            ctx.fail('POLICY_ALREADY_ACTIVE', `La persona ya tiene una póliza de ${e.insuranceType} vigente en esas fechas (${overlapping.policyNum}).`, 409);
        }
    },

    example: {
        id: '505550666',
        name: 'Pedro',
        firstName: 'Sánchez',
        lastName: 'Vargas',
        phone: '83332211',
        email: 'pedro@gmail.com',
        address: 'Alajuela, Central',
        policyNum: 'POL-99283',
        company: 'INS',
        insuranceType: 'Salud y Vida',
        premium: 35000.00,
        startDate: '2025-01-01',
        expirationDate: '2026-01-01'
    }
};
