const { currencies, exchangeRates } = require('../data/shared');
const { round, round2 } = require('../utils/numberUtils');

module.exports = {
    key: 'exchanges',
    path: 'exchanges',
    activity: 'Exch',
    title: 'Cambio de divisas',
    schemaName: 'Exchange',
    idPrefix: 'EXC',
    label: { singular: 'transacción de cambio', plural: 'transacciones de cambio', gender: 'f' },

    fields: {
        originCurrency: { type: 'string', required: true, upper: true, description: 'Moneda origen (tbl_monedas).' },
        targetCurrency: { type: 'string', required: true, upper: true, description: 'Moneda destino (tbl_monedas).' },
        amountOriginal: { type: 'number', required: true, gt: 0, description: 'Monto en la moneda origen.' },
        exchangeRate: { type: 'number', computed: true, description: 'Tasa aplicada (colones por unidad de la moneda extranjera).' },
        amountConverted: { type: 'number', computed: true, description: 'Monto convertido, redondeado a 2 decimales.' }
    },

    catalog: {
        currencies: {
            table: 'tbl_monedas',
            description: 'Monedas disponibles.',
            data: currencies
        },
        exchangeRates: {
            table: 'tbl_tasas_cambio',
            description: 'Tasa oficial: colones (CRC) por unidad de cada moneda.',
            data: exchangeRates
        }
    },

    filters: {
        originCurrency: { field: 'originCurrency', op: 'eq', description: 'Moneda origen.' },
        targetCurrency: { field: 'targetCurrency', op: 'eq', description: 'Moneda destino.' }
    },

    businessRules: [
        ['originCurrency y targetCurrency deben existir en tbl_monedas.', 'CURRENCY_NOT_FOUND'],
        ['La moneda origen y destino deben ser distintas.', 'SAME_CURRENCY'],
        ['CRC -> USD: amountOriginal / tasa. USD -> CRC: amountOriginal * tasa. En general: amountOriginal * tasa(origen) / tasa(destino). Resultado a 2 decimales.', null]
    ],

    rules(e, ctx) {
        for (const field of ['originCurrency', 'targetCurrency']) {
            e[field] = ctx.lookup('currencies', e[field], {
                by: 'code', code: 'CURRENCY_NOT_FOUND', message: `La moneda '${e[field]}' no existe.`
            }).code;
        }
        if (e.originCurrency === e.targetCurrency) {
            ctx.fail('SAME_CURRENCY', 'La moneda origen y la moneda destino deben ser distintas.');
        }
    },

    compute(e, ctx) {
        const rate = code => ctx.catalog.exchangeRates.find(r => r.code === code).rate;
        const origin = rate(e.originCurrency);
        const target = rate(e.targetCurrency);

        if (e.originCurrency === 'CRC') e.exchangeRate = target;
        else if (e.targetCurrency === 'CRC') e.exchangeRate = origin;
        else e.exchangeRate = round(origin / target, 6);

        e.amountConverted = round2(e.amountOriginal * origin / target);
    },

    example: {
        id: 'EXC-302',
        originCurrency: 'CRC',
        targetCurrency: 'USD',
        amountOriginal: 51550.00,
        exchangeRate: 515.50,
        amountConverted: 100.00
    }
};
