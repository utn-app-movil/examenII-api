const { text, personFields, personFilters, exchangeRatesCatalog } = require('./helpers');
const { currencies, banks } = require('../data/shared');
const { round2 } = require('../utils/numberUtils');

/** Maximum amount a person can exchange per day, per currency (in that currency). */
const DAILY_LIMITS = { USD: 2000, EUR: 2000 };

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
            description: 'Monedas (spnCurrencyType) con el monto máximo que una persona puede cambiar por día (dailyLimit, en esa moneda; CRC = 0).',
            data: currencies.map(c => ({ ...c, dailyLimit: DAILY_LIMITS[c.code] ?? 0 }))  // CRC: 0 (base currency, cannot be exchanged)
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

    unique: [
        { fields: ['id', 'dateTime'], code: 'EXCHANGE_ALREADY_REGISTERED', message: 'La persona ya registró un cambio de divisas en esa misma fecha y hora.' }
    ],

    businessRules: [
        ['currencyType debe existir en tbl_monedas y no puede ser CRC (moneda base).', 'CURRENCY_NOT_FOUND'],
        ['bank debe existir en tbl_bancos.', 'BANK_NOT_FOUND'],
        ['exchangeRate = tasa oficial de currencyType en tbl_tasas_cambio (calculado).', null],
        ['totalAmountToPay = amountToExchange * exchangeRate (calculado).', null],
        ['Una persona (id) puede hacer varios cambios de divisas, pero la suma del día por moneda no puede superar dailyLimit de tbl_monedas (USD 2000, EUR 2000).', 'DAILY_EXCHANGE_LIMIT_EXCEEDED'],
        ['No se puede registrar dos veces el mismo cambio (misma persona, fecha y hora).', 'EXCHANGE_ALREADY_REGISTERED', 409]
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

        // Daily limit per person and currency (sum of the same day, this operation included)
        const day = e.dateTime.slice(0, 10);
        const exchanged = ctx.others
            .filter(other => other.id === e.id && other.currencyType === currency.code && other.dateTime.slice(0, 10) === day)
            .reduce((sum, other) => sum + other.amountToExchange, 0);
        if (exchanged + e.amountToExchange > currency.dailyLimit) {
            ctx.fail('DAILY_EXCHANGE_LIMIT_EXCEEDED',
                `Supera el límite diario de ${currency.dailyLimit} ${currency.code} por persona (cambiado ese día: ${round2(exchanged)}).`);
        }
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
