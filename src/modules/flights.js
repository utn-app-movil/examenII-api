const { text, optionalText } = require('./helpers');

module.exports = {
    key: 'flights',
    path: 'flights',
    activity: 'Fli',
    title: 'Gestión de vuelos',
    schemaName: 'Flight',
    idPrefix: 'FLI',
    label: { singular: 'vuelo', plural: 'vuelos', gender: 'm' },

    fields: {
        flightNumber: text('Número de vuelo, por ejemplo AV-640.', { upper: true, pattern: /^[A-Z0-9]{2,3}-?\d{1,4}$/, patternMessage: 'Formato de número de vuelo inválido (ej. AV-640).' }),
        origin: text('Aeropuerto de origen (tbl_aeropuertos, nombre o código IATA).'),
        destination: text('Aeropuerto de destino (tbl_aeropuertos), distinto del origen.'),
        aircraftModel: optionalText('Modelo de avión (tbl_modelos_avion, nombre o código).'),
        totalPassengers: { type: 'integer', required: true, min: 0, description: 'Pasajeros; no puede superar la capacidad del modelo.' },
        seatsAvailable: { type: 'integer', required: false, min: 0, description: 'Asientos libres. Si se indica aircraftModel lo calcula el servidor: capacidad - totalPassengers.' }
    },

    catalog: {
        airports: {
            table: 'tbl_aeropuertos',
            description: 'Aeropuertos (origen / destino).',
            data: [
                { code: 'SJO', name: 'San José (SJO)', city: 'San José', country: 'Costa Rica' },
                { code: 'LIR', name: 'Liberia (LIR)', city: 'Liberia', country: 'Costa Rica' },
                { code: 'BOG', name: 'Bogotá (BOG)', city: 'Bogotá', country: 'Colombia' },
                { code: 'PTY', name: 'Ciudad de Panamá (PTY)', city: 'Ciudad de Panamá', country: 'Panamá' },
                { code: 'MIA', name: 'Miami (MIA)', city: 'Miami', country: 'Estados Unidos' },
                { code: 'MEX', name: 'Ciudad de México (MEX)', city: 'Ciudad de México', country: 'México' },
                { code: 'LIM', name: 'Lima (LIM)', city: 'Lima', country: 'Perú' },
                { code: 'MAD', name: 'Madrid (MAD)', city: 'Madrid', country: 'España' }
            ]
        },
        aircraftModels: {
            table: 'tbl_modelos_avion',
            description: 'Modelos de avión con su capacidad de pasajeros.',
            data: [
                { code: 'A319', name: 'Airbus A319', capacity: 144 },
                { code: 'A320', name: 'Airbus A320', capacity: 180 },
                { code: 'B738', name: 'Boeing 737-800', capacity: 189 },
                { code: 'B788', name: 'Boeing 787-8', capacity: 248 },
                { code: 'E190', name: 'Embraer E190', capacity: 100 },
                { code: 'AT76', name: 'ATR 72-600', capacity: 70 }
            ]
        }
    },

    filters: {
        origin: { field: 'origin', op: 'contains', description: 'Origen (nombre o código, contiene).' },
        destination: { field: 'destination', op: 'contains', description: 'Destino (nombre o código, contiene).' }
    },

    sort: [['flightNumber', 'asc']],

    businessRules: [
        ['origin y destination deben existir en tbl_aeropuertos.', 'AIRPORT_NOT_FOUND'],
        ['origin y destination deben ser distintos.', 'SAME_ORIGIN_DESTINATION'],
        ['aircraftModel, si se envía, debe existir en tbl_modelos_avion.', 'AIRCRAFT_MODEL_NOT_FOUND'],
        ['totalPassengers no puede superar la capacidad del modelo de avión.', 'CAPACITY_EXCEEDED'],
        ['Con aircraftModel, seatsAvailable = capacidad - totalPassengers (calculado).', null]
    ],

    rules(e, ctx) {
        for (const field of ['origin', 'destination']) {
            e[field] = ctx.lookup('airports', e[field], {
                by: ['name', 'code'], code: 'AIRPORT_NOT_FOUND', message: `El aeropuerto '${e[field]}' no existe.`
            }).name;
        }
        if (e.origin === e.destination) {
            ctx.fail('SAME_ORIGIN_DESTINATION', 'El origen y el destino deben ser distintos.');
        }

        if (e.aircraftModel !== null) {
            const model = ctx.lookup('aircraftModels', e.aircraftModel, {
                by: ['name', 'code'], code: 'AIRCRAFT_MODEL_NOT_FOUND', message: `El modelo de avión '${e.aircraftModel}' no existe.`
            });
            e.aircraftModel = model.name;
            if (e.totalPassengers > model.capacity) {
                ctx.fail('CAPACITY_EXCEEDED', `Los pasajeros (${e.totalPassengers}) superan la capacidad del ${model.name} (${model.capacity}).`);
            }
        }
    },

    compute(e, ctx) {
        if (e.aircraftModel !== null) {
            const model = ctx.catalog.aircraftModels.find(m => m.name === e.aircraftModel);
            e.seatsAvailable = model.capacity - e.totalPassengers;
        }
    },

    example: {
        id: 'FLI-707',
        flightNumber: 'AV-640',
        origin: 'San José (SJO)',
        destination: 'Bogotá (BOG)',
        aircraftModel: 'Airbus A320',
        totalPassengers: 160,
        seatsAvailable: 20
    }
};
