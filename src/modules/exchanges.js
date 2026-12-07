const { text, personFields, personFilters, exchangeRatesCatalog } = require('./helpers');
const { currencies, banks } = require('../data/shared');
const { round2 } = require('../utils/numberUtils');

module.exports = {
    key: 'exchanges',
    path: 'exchanges',
    activity: 'Exch',
    title: 'Cambio de divisas',
    schemaName: 'CurrencyExchange',
    label: { singular: 'transacción de divisas', plural: 'transacciones de divisas', gender: 'f' },

    fields: {
        ...personFields('del cliente'),
        exchangeRate: { type: 'number', computed: true, description: 'Tasa oficial de la moneda (txtExchangeRate, tbl_tasas_cambio).' },
        amountToExchange: { type: 'number', required: true, gt: 0, description: 'Monto a cambiar en la moneda seleccionada (txtAmountToExchange).' },
        currencyType: text('Moneda (spnCurrencyType, tbl_monedas); distinta de CRC.', { upper: true }),
        bank: text('Banco (spnBank, tbl_bancos).'),
        totalAmountToPay: { type: 'number', computed: true, description: 'amountToExchange * exchangeRate, en colones (txtTotalAmountToPay).' },
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora de la operación (txtDateTime, YYYY-MM-DD HH:mm).' }
    },

    catalog: {
        exchangeRates: exchangeRatesCatalog,
        currencies: {
            table: 'tbl_monedas',
            description: 'Monedas (spnCurrencyType).',
            data: currencies
        },
        banks: {
            table: 'tbl_bancos',
            description: 'Bancos (spnBank).',
            data: banks
        }
    },

    filters: {
        ...personFilters(),
        currencyType: { field: 'currencyType', op: 'eq', description: 'Moneda.' },
        bank: { field: 'bank', op: 'eq', description: 'Banco.' },
        date: { field: 'dateTime', op: 'date', description: 'Día de la operación (YYYY-MM-DD).' }
    },

    sort: [['dateTime', 'desc']],

    businessRules: [
        ['currencyType debe existir en tbl_monedas y no puede ser CRC (moneda base).', 'CURRENCY_NOT_FOUND'],
        ['bank debe existir en tbl_bancos.', 'BANK_NOT_FOUND'],
        ['exchangeRate = tasa oficial de currencyType en tbl_tasas_cambio (calculado).', null],
        ['totalAmountToPay = amountToExchange * exchangeRate (calculado).', null]
    ],

    rules(e, ctx) {
        const currency = ctx.lookup('currencies', e.currencyType, {
            by: ['code', 'name'], code: 'CURRENCY_NOT_FOUND', message: `La moneda '${e.currencyType}' no existe.`
        });
        if (currency.code === 'CRC') {
            ctx.fail('CURRENCY_NOT_FOUND', 'Seleccione una moneda extranjera (CRC es la moneda base).');
        }
        e.currencyType = currency.code;

        e.bank = ctx.lookup('banks', e.bank, {
            by: ['name', 'code'], code: 'BANK_NOT_FOUND', message: `El banco '${e.bank}' no existe.`
        }).name;
    },

    compute(e, ctx) {
        e.exchangeRate = ctx.catalog.exchangeRates.find(r => r.code === e.currencyType).rate;
        e.totalAmountToPay = round2(e.amountToExchange * e.exchangeRate);
    },

    example: {
        id: '707770888',
        name: 'Mario',
        firstName: 'Jiménez',
        lastName: 'Rojas',
        phone: '89998877',
        email: 'mario@gmail.com',
        address: 'San José, Moravia',
        exchangeRate: 515.50,
        amountToExchange: 100.00,
        currencyType: 'USD',
        bank: 'BAC Credomatic',
        totalAmountToPay: 51550.00,
        dateTime: '2025-03-15 10:00'
    }
};
