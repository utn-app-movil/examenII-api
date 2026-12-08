const { text, personFields, personFilters } = require('./helpers');
const { round2 } = require('../utils/numberUtils');

module.exports = {
    key: 'payroll',
    path: 'payroll',
    activity: 'Pay',
    title: 'Planilla y salarios',
    schemaName: 'PayrollPayment',
    label: { singular: 'pago de salario', plural: 'pagos de salario', gender: 'm' },

    fields: {
        ...personFields('del empleado'),
        position: text('Puesto de trabajo (spnPosition / txtPosition, tbl_puestos).'),
        grossSalary: { type: 'number', required: true, gt: 0, description: 'Salario bruto (txtGrossSalary).' },
        extraHours: { type: 'number', required: false, default: 0, min: 0, description: 'Horas extra (txtExtraHours), >= 0.' },
        deductions: { type: 'number', computed: true, description: 'Deducciones de ley (txtDeductions): grossSalary * suma de los % activos de tbl_porcentajes_ley.' },
        netSalary: { type: 'number', computed: true, description: 'Salario neto (txtNetSalary): grossSalary + extraHours * tarifa por hora extra del puesto - deductions.' }
    },

    catalog: {
        positions: {
            table: 'tbl_puestos',
            description: 'Puestos con su tarifa por hora extra (colones).',
            data: [
                { id: 'PUE-01', name: 'Desarrollador Junior', overtimeRate: 5000.00 },
                { id: 'PUE-02', name: 'Desarrollador Senior', overtimeRate: 10000.00 },
                { id: 'PUE-03', name: 'Analista de Datos', overtimeRate: 8000.00 },
                { id: 'PUE-04', name: 'Contador', overtimeRate: 7000.00 },
                { id: 'PUE-05', name: 'Asistente Administrativo', overtimeRate: 4000.00 },
                { id: 'PUE-06', name: 'Gerente de Proyectos', overtimeRate: 12000.00 }
            ]
        },
        legalDeductions: {
            table: 'tbl_porcentajes_ley',
            description: 'Deducciones de ley; solo se aplican las que tienen active = true.',
            data: [
                { code: 'CCSS', name: 'CCSS (SEM 5.50% + IVM 4.17% + LPT 1.00%)', percentage: 10.67, active: true },
                { code: 'RENTA', name: 'Impuesto sobre la renta', percentage: 10.00, active: false }
            ]
        }
    },

    filters: {
        ...personFilters(),
        position: { field: 'position', op: 'eq', description: 'Puesto.' },
        minSalary: { field: 'grossSalary', op: 'gte', description: 'Salario bruto mínimo.' },
        maxSalary: { field: 'grossSalary', op: 'lte', description: 'Salario bruto máximo.' }
    },

    sort: [['name', 'asc']],

    unique: [
        { fields: ['id'], code: 'EMPLOYEE_ALREADY_IN_PAYROLL', message: 'El empleado ya está en la planilla; actualice su registro.' }
    ],

    businessRules: [
        ['extraHours debe ser mayor o igual a 0.', 'VALIDATION_ERROR'],
        ['position debe existir en tbl_puestos.', 'POSITION_NOT_FOUND'],
        ['deductions = grossSalary * suma(% activos de tbl_porcentajes_ley) / 100 (calculado).', null],
        ['netSalary = grossSalary + extraHours * overtimeRate del puesto - deductions (calculado).', null],
        ['Un empleado (id) aparece una sola vez en la planilla (no hay periodo: se actualiza su registro).', 'EMPLOYEE_ALREADY_IN_PAYROLL', 409]
    ],

    rules(e, ctx) {
        e.position = ctx.lookup('positions', e.position, {
            code: 'POSITION_NOT_FOUND', message: `El puesto '${e.position}' no existe.`
        }).name;
    },

    compute(e, ctx) {
        const { overtimeRate } = ctx.catalog.positions.find(p => p.name === e.position);
        const percentage = ctx.catalog.legalDeductions
            .filter(d => d.active)
            .reduce((sum, d) => sum + d.percentage, 0);

        e.deductions = round2(e.grossSalary * percentage / 100);
        e.netSalary = round2(e.grossSalary + e.extraHours * overtimeRate - e.deductions);
    },

    example: {
        id: '554440333',
        name: 'Esteban',
        firstName: 'Vargas',
        lastName: 'Solano',
        phone: '88889900',
        email: 'esteban.vargas@empresa.com',
        address: 'Cartago, Tres Ríos',
        position: 'Desarrollador Senior',
        grossSalary: 1200000.00,
        extraHours: 5.0,
        deductions: 128040.00,
        netSalary: 1121960.00
    }
};
