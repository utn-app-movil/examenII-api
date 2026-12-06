const { text, optionalText } = require('./helpers');

module.exports = {
    key: 'bids',
    path: 'bids',
    activity: 'Bid',
    title: 'Subastas / Ofertas',
    schemaName: 'Bid',
    idPrefix: 'BID',
    label: { singular: 'oferta', plural: 'ofertas', gender: 'f' },

    fields: {
        name: text('Nombre del oferente.'),
        articleCode: text('Código del artículo (tbl_articulos).', { upper: true }),
        description: optionalText('Descripción de la oferta.', { maxLength: 255 }),
        bidAmount: { type: 'number', required: true, gt: 0, description: 'Monto ofertado.' },
        awarded: { type: 'boolean', default: false, description: 'Oferta adjudicada.' },
        bidDateTime: { type: 'datetime', required: true, description: 'Fecha y hora de la oferta (YYYY-MM-DD HH:mm), menor o igual a la actual.' }
    },

    catalog: {
        articles: {
            table: 'tbl_articulos',
            description: 'Artículos en subasta con su precio base.',
            data: [
                { code: 'ART-001', name: 'Reloj antiguo de bolsillo', basePrice: 50.00 },
                { code: 'ART-002', name: 'Consola retro de videojuegos', basePrice: 100.00 },
                { code: 'ART-003', name: 'Guitarra acústica firmada', basePrice: 200.00 },
                { code: 'ART-004', name: 'Pintura al óleo original', basePrice: 500.00 },
                { code: 'ART-005', name: 'Colección de monedas', basePrice: 80.00 }
            ]
        },
        minimumIncrements: {
            table: 'tbl_incremento_minimo',
            description: 'Incremento mínimo sobre la oferta máxima previa, por artículo.',
            data: [
                { articleCode: 'ART-001', minIncrement: 5.00 },
                { articleCode: 'ART-002', minIncrement: 10.00 },
                { articleCode: 'ART-003', minIncrement: 10.00 },
                { articleCode: 'ART-004', minIncrement: 25.00 },
                { articleCode: 'ART-005', minIncrement: 5.00 }
            ]
        }
    },

    filters: {
        articleCode: { field: 'articleCode', op: 'eq', description: 'Código de artículo.' },
        awarded: { field: 'awarded', op: 'bool', description: 'Estado adjudicado.' },
        name: { field: 'name', op: 'contains', description: 'Nombre del oferente (contiene).' }
    },

    sort: [['bidDateTime', 'desc']],

    businessRules: [
        ['articleCode debe existir en tbl_articulos.', 'ARTICLE_NOT_FOUND'],
        ['bidDateTime debe ser menor o igual a la fecha y hora actual.', 'BID_DATE_IN_FUTURE'],
        ['Si ya hay ofertas para el artículo, bidAmount debe ser estrictamente mayor que la oferta máxima previa y superarla al menos en el incremento mínimo (tbl_incremento_minimo).', 'BID_AMOUNT_TOO_LOW'],
        ['La primera oferta de un artículo debe ser al menos su precio base.', 'BID_BELOW_BASE_PRICE'],
        ['Solo una oferta por artículo puede estar adjudicada.', 'ARTICLE_ALREADY_AWARDED', 409]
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
                const increment = ctx.catalog.minimumIncrements.find(i => i.articleCode === article.code)?.minIncrement ?? 0;
                if (e.bidAmount <= max || e.bidAmount < max + increment) {
                    ctx.fail('BID_AMOUNT_TOO_LOW',
                        `La oferta debe ser mayor que la oferta máxima actual (${max}) en al menos ${increment}.`);
                }
            } else if (e.bidAmount < article.basePrice) {
                ctx.fail('BID_BELOW_BASE_PRICE', `La oferta debe ser al menos el precio base del artículo (${article.basePrice}).`);
            }
        }

        if (e.awarded && ctx.others.some(bid => bid.articleCode === article.code && bid.awarded)) {
            ctx.fail('ARTICLE_ALREADY_AWARDED', 'El artículo ya tiene una oferta adjudicada.', 409);
        }
    },

    example: {
        id: 'BID-101',
        name: 'María Fernández',
        articleCode: 'ART-002',
        description: 'Oferta por consola retro',
        bidAmount: 150.00,
        awarded: false,
        bidDateTime: '2025-03-20 14:00'
    }
};
