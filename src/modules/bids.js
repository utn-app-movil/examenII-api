const { optionalText, text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'bids',
    path: 'bids',
    activity: 'Bid',
    title: 'Subastas y ofertas',
    schemaName: 'Bid',
    label: { singular: 'oferta', plural: 'ofertas', gender: 'f' },

    fields: {
        ...personFields('del oferente'),
        articleCode: text('Código del artículo (spnArticleCode, tbl_articulos).', { upper: true }),
        description: optionalText('Descripción u observaciones (txtDescription).', { maxLength: 255 }),
        bidAmount: { type: 'number', required: true, gt: 0, description: 'Monto ofertado (txtBidAmount).' },
        awarded: { type: 'boolean', default: false, description: 'Estado de adjudicación (chkAwarded).' },
        bidDateTime: { type: 'datetime', required: true, description: 'Fecha y hora de la oferta (txtDateTime, YYYY-MM-DD HH:mm), menor o igual a la actual.' }
    },

    catalog: {
        articles: {
            table: 'tbl_articulos',
            description: 'Artículos en subasta con su precio base (colones).',
            data: [
                { code: 'ART-001', name: 'Reloj antiguo de bolsillo', basePrice: 50000.00 },
                { code: 'ART-002', name: 'Consola retro de videojuegos', basePrice: 100000.00 },
                { code: 'ART-003', name: 'Guitarra acústica firmada', basePrice: 200000.00 },
                { code: 'ART-004', name: 'Pintura al óleo original', basePrice: 500000.00 },
                { code: 'ART-005', name: 'Colección de monedas', basePrice: 80000.00 }
            ]
        },
        minimumIncrements: {
            table: 'tbl_incremento_minimo',
            description: 'Incremento mínimo sobre la oferta máxima previa, por artículo.',
            data: [
                { articleCode: 'ART-001', minIncrement: 5000.00 },
                { articleCode: 'ART-002', minIncrement: 10000.00 },
                { articleCode: 'ART-003', minIncrement: 10000.00 },
                { articleCode: 'ART-004', minIncrement: 25000.00 },
                { articleCode: 'ART-005', minIncrement: 5000.00 }
            ]
        }
    },

    filters: {
        ...personFilters(),
        articleCode: { field: 'articleCode', op: 'eq', description: 'Código de artículo.' },
        awarded: { field: 'awarded', op: 'bool', description: 'Estado adjudicado.' }
    },

    sort: [['bidDateTime', 'desc']],

    businessRules: [
        ['articleCode debe existir en tbl_articulos.', 'ARTICLE_NOT_FOUND'],
        ['bidDateTime debe ser menor o igual a la fecha y hora actual.', 'BID_DATE_IN_FUTURE'],
        ['bidAmount debe ser mayor que la oferta máxima previa del artículo, al menos por el incremento mínimo (tbl_incremento_minimo).', 'BID_AMOUNT_TOO_LOW'],
        ['La primera oferta de un artículo debe ser al menos su precio base.', 'BID_BELOW_BASE_PRICE'],
        ['Solo una oferta por artículo puede estar adjudicada.', 'ARTICLE_ALREADY_AWARDED', 409],
        ['Una persona puede ofertar varias veces por un artículo, pero no puede superar su propia oferta cuando ya es la más alta.', 'BIDDER_ALREADY_WINNING', 409]
    ],

    rules(e, ctx) {
        const article = ctx.lookup('articles', e.articleCode, {
            by: 'code', code: 'ARTICLE_NOT_FOUND', message: `El artículo '${e.articleCode}' no existe.`
        });
        e.articleCode = article.code;

        if (ctx.changed('bidDateTime') && e.bidDateTime > ctx.now) {
            ctx.fail('BID_DATE_IN_FUTURE', 'La fecha de la oferta no puede ser posterior a la actual.');
        }

        if (ctx.changed('bidAmount') || ctx.changed('articleCode')) {
            const previousBids = ctx.others.filter(bid => bid.articleCode === article.code);

            if (previousBids.length) {
                const max = Math.max(...previousBids.map(bid => bid.bidAmount));
                const { minIncrement } = ctx.catalog.minimumIncrements.find(i => i.articleCode === article.code);
                if (e.bidAmount < max + minIncrement) {
                    ctx.fail('BID_AMOUNT_TOO_LOW', `La oferta debe ser al menos ${max + minIncrement} (máxima ${max} + incremento ${minIncrement}).`);
                }
            } else if (e.bidAmount < article.basePrice) {
                ctx.fail('BID_BELOW_BASE_PRICE', `La primera oferta debe ser al menos el precio base (${article.basePrice}).`);
            }
        }

        if (e.awarded && ctx.others.some(bid => bid.articleCode === article.code && bid.awarded)) {
            ctx.fail('ARTICLE_ALREADY_AWARDED', `El artículo ${article.code} ya tiene una oferta adjudicada.`, 409);
        }

        // A person may bid again for the same article, but not over his/her own winning bid
        if (ctx.changed('bidAmount') || ctx.changed('articleCode')) {
            const highest = ctx.others
                .filter(bid => bid.articleCode === article.code)
                .sort((a, b) => b.bidAmount - a.bidAmount)[0];
            if (highest && highest.id === e.id) {
                ctx.fail('BIDDER_ALREADY_WINNING', `Ya tiene la oferta más alta del artículo ${article.code} (${highest.bidAmount}).`, 409);
            }
        }
    },

    example: {
        id: '202220333',
        name: 'María',
        firstName: 'Fernández',
        lastName: 'Soto',
        phone: '87654321',
        email: 'maria@gmail.com',
        address: 'Cartago, Paraíso',
        articleCode: 'ART-002',
        description: 'Oferta por consola retro',
        bidAmount: 150000.00,
        awarded: false,
        bidDateTime: '2025-03-20 14:00'
    }
};
