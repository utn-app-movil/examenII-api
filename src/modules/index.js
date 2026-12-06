/**
 * The 27 modules of the exam, in the order of the specification.
 * Each one is mounted at /api/{path} with: GET /catalog, GET /, GET /{id}, POST /, PUT /{id}, DELETE /{id}.
 */
module.exports = [
    require('./appointments'),
    require('./bids'),
    require('./clients'),
    require('./dashboard'),
    require('./labTests'),
    require('./events'),
    require('./exchanges'),
    require('./flights'),
    require('./inventory'),
    require('./books'),
    require('./licenses'),
    require('./campaigns'),
    require('./prescriptions'),
    require('./notifications'),
    require('./payroll'),
    require('./insurancePayments'),
    require('./pharmacyStock'),
    require('./products'),
    require('./recruitment'),
    require('./recycling'),
    require('./rentals'),
    require('./shipments'),
    require('./sinpeTransactions'),
    require('./trainings'),
    require('./vaccinations'),
    require('./vehicles'),
    require('./waterReadings')
];
