const { text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'flights',
    path: 'flights',
    activity: 'Fli',
    title: 'Gestión de vuelos',
    schemaName: 'FlightBooking',
    label: { singular: 'reserva de vuelo', plural: 'reservas de vuelo', gender: 'f' },

    fields: {
        ...personFields('del pasajero'),
        flightNumber: { type: 'string', required: true, upper: true, pattern: /^[A-Z0-9]{2}-?\d{1,4}$/, patternMessage: 'Código de aerolínea y número, p. ej. AV-640.', description: 'Código de vuelo (txtFlightNum), p. ej. AV-640.' },
        origin: text('Aeropuerto de origen (spnOrigin, tbl_aeropuertos); se acepta el nombre o el código IATA.'),
        destination: text('Aeropuerto de destino (spnDestination, tbl_aeropuertos); distinto del origen.'),
        airline: text('Aerolínea (spnAirline, tbl_aerolineas).'),
        passengers: { type: 'integer', required: true, min: 1, max: 9, description: 'Tiquetes reservados, 1-9 (txtPassengers).' },
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora del vuelo (txtDateTime, YYYY-MM-DD HH:mm), posterior a la actual.' }
    },

    catalog: {
        airports: {
            table: 'tbl_aeropuertos',
            description: 'Aeropuertos (spnOrigin / spnDestination).',
            data: [
                { code: 'SJO', name: 'San José (SJO)', city: 'San José', country: 'Costa Rica' },
                { code: 'LIR', name: 'Liberia (LIR)', city: 'Liberia', country: 'Costa Rica' },
                { code: 'BOG', name: 'Bogotá (BOG)', city: 'Bogotá', country: 'Colombia' },
                { code: 'PTY', name: 'Ciudad de Panamá (PTY)', city: 'Ciudad de Panamá', country: 'Panamá' },
                { code: 'MIA', name: 'Miami (MIA)', city: 'Miami', country: 'Estados Unidos' },
                { code: 'MEX', name: 'Ciudad de México (MEX)', city: 'Ciudad de México', country: 'México' },
                { code: 'MAD', name: 'Madrid (MAD)', city: 'Madrid', country: 'España' }
            ]
        },
        airlines: {
            table: 'tbl_aerolineas',
            description: 'Aerolíneas (spnAirline).',
            data: [
                { code: 'AV', name: 'Avianca' },
                { code: 'CM', name: 'Copa Airlines' },
                { code: 'AA', name: 'American Airlines' },
                { code: 'AM', name: 'Aeroméxico' },
                { code: 'IB', name: 'Iberia' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        origin: { field: 'origin', op: 'eq', description: 'Aeropuerto de origen.' },
        destination: { field: 'destination', op: 'eq', description: 'Aeropuerto de destino.' },
        airline: { field: 'airline', op: 'eq', description: 'Aerolínea.' },
        date: { field: 'dateTime', op: 'date', description: 'Día del vuelo (YYYY-MM-DD).' }
    },

    sort: [['dateTime', 'asc']],

    unique: [
        { fields: ['id', 'flightNumber', 'dateTime:day'], code: 'PASSENGER_ALREADY_BOOKED', message: 'La persona ya tiene una reserva en ese vuelo.' }
    ],

    businessRules: [
        ['origin y destination deben existir en tbl_aeropuertos.', 'AIRPORT_NOT_FOUND'],
        ['origin != destination.', 'SAME_ORIGIN_DESTINATION'],
        ['airline debe existir en tbl_aerolineas.', 'AIRLINE_NOT_FOUND'],
        ['dateTime debe ser posterior a la actual (se valida al crear o al cambiarla).', 'FLIGHT_DATE_NOT_FUTURE'],
        ['Un mismo número de vuelo en el mismo día debe tener el mismo origen, destino y aerolínea.', 'FLIGHT_NUMBER_CONFLICT', 409],
        ['Una persona (id) puede reservar varios vuelos, pero no dos veces el mismo vuelo (número y día).', 'PASSENGER_ALREADY_BOOKED', 409]
    ],

    rules(e, ctx) {
        const airport = value => ctx.lookup('airports', value, {
            by: ['name', 'code'], code: 'AIRPORT_NOT_FOUND', message: `El aeropuerto '${value}' no existe.`
        });
        const origin = airport(e.origin);
        const destination = airport(e.destination);
        if (origin.code === destination.code) {
            ctx.fail('SAME_ORIGIN_DESTINATION', 'El origen y el destino deben ser diferentes.');
        }
        e.origin = origin.name;
        e.destination = destination.name;

        e.airline = ctx.lookup('airlines', e.airline, {
            by: ['name', 'code'], code: 'AIRLINE_NOT_FOUND', message: `La aerolínea '${e.airline}' no existe.`
        }).name;

        if (ctx.changed('dateTime') && e.dateTime <= ctx.now) {
            ctx.fail('FLIGHT_DATE_NOT_FUTURE', 'La fecha del vuelo debe ser posterior a la actual.');
        }

        const sameFlight = ctx.others.find(other => other.flightNumber === e.flightNumber
            && other.dateTime.slice(0, 10) === e.dateTime.slice(0, 10));
        if (sameFlight && (sameFlight.origin !== e.origin || sameFlight.destination !== e.destination || sameFlight.airline !== e.airline)) {
            ctx.fail('FLIGHT_NUMBER_CONFLICT',
                `El vuelo ${e.flightNumber} de ese día es ${sameFlight.origin} - ${sameFlight.destination} (${sameFlight.airline}).`, 409);
        }
    },

    example: {
        id: '808880999',
        name: 'Esteban',
        firstName: 'Quesada',
        lastName: 'Calvo',
        phone: '82223344',
        email: 'esteban@gmail.com',
        address: 'Alajuela, San Rafael',
        flightNumber: 'AV-640',
        origin: 'San José (SJO)',
        destination: 'Bogotá (BOG)',
        airline: 'Avianca',
        passengers: 2,
        dateTime: '2025-05-10 06:00'
    }
};
