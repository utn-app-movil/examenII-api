/**
 * Request samples per module, shared by the integration tests and by
 * scripts/generate-postman.js (so the Postman collection exercises exactly
 * what the tests check).
 *
 *   create        valid POST body (id = cédula of the person, createdBy = logged-in user)
 *   expect        values the created record must have (canonical names, calculated fields)
 *   filter        query that must return the created record
 *   update        PUT body (partial, with createdBy) and expectUpdate: values after the update
 *   invalid       [name, POST body, HTTP status, responseCode] - evaluated after the update;
 *                 they use another cédula (OTHER_ID), so the id is never the reason they fail
 *
 * Placeholders (resolved by tests/helpers/sampleVars.js and by the Postman pre-request script):
 *   {{today}} {{futureDate}} {{pastDate}} {{futureDateTime}} {{futureDateTime2}} {{pastDateTime}} {{currentYear}}
 *   {{userId}}: id of the logged-in user (createdBy); Postman takes it from the login,
 *               the tests from the token of each agent (tests/helpers/testApp.js)
 * {{currentYear}} is numeric.
 */
const OTHER_ID = '900000001';
const NOT_FOUND_ID = '999999999';

/** Person attributes of the 27 modules (id = cédula). */
const person = (id, { nameField = 'name', phoneField = 'phone' } = {}) => ({
    id,
    [nameField]: 'Postman',
    firstName: 'Prueba',
    lastName: 'Api',
    [phoneField]: '88990011',
    email: 'Postman@Example.com',
    address: 'San José, Central'
});

/** Body sent by the app: fields + createdBy (section 1.5 of the specification). */
const body = (id, fields, options) => ({ ...person(id, options), ...fields, createdBy: '{{userId}}' });
const update = fields => ({ ...fields, createdBy: '{{userId}}' });

/** Invalid variant: another person (OTHER_ID) with some values changed. */
const w = (base, patch) => ({ ...base, id: OTHER_ID, ...patch, createdBy: '{{userId}}' });

const appointment = body('101010101', { doctorName: 'Dra. Ana López', specialty: 'pediatria', appointmentDateTime: '{{futureDateTime}}' });
const bid = body('102020202', { articleCode: 'art-003', description: 'Oferta de prueba', bidAmount: 210000, bidDateTime: '{{pastDateTime}}' });
const client = body('103030303', { companyName: 'Postman Corp', corporateId: '3101999888', province: 'san jose', canton: 'escazu', district: 'san rafael', services: ['desarrollo', 'Soporte'] });
const contribution = body('104040404', { contributionsTotal: 450000, month: 3, year: '{{currentYear}}' });
const policy = body('105050505', { policyNum: 'pol-postman-1', company: 'ins', insuranceType: 'salud y vida', premium: 35000, startDate: '2025-01-01', expirationDate: '2026-01-01' });
const event = body('106060606', { institution: 'UTN', venue: 'auditorio principal', seatNum: 'a-12', eventType: 'congreso academico', dateTime: '{{futureDateTime}}' });
const exchange = body('107070707', { exchangeRate: 1, amountToExchange: 100, currencyType: 'usd', bank: 'bac credomatic', dateTime: '{{pastDateTime}}' });
const flight = body('108080808', { flightNumber: 'av-640', origin: 'SJO', destination: 'Bogotá (BOG)', airline: 'avianca', passengers: 2, dateTime: '{{futureDateTime}}' });
const entry = body('109090909', { productCode: 'prod-102', productName: 'Teclado Postman', quantity: 50, supplier: 'logitech cr', unitCost: 25000, dateTime: '{{pastDateTime}}' });
const reservation = body('110101010', { reservedBooks: ['don quijote', 'Cien Años de Soledad'], branch: 'sede central alajuela', resDate: '{{futureDateTime}}', retDate: '{{futureDateTime2}}' });
const license = body('111111111', { licenseTypes: ['a1', 'B1'], medicalCode: 'med-9928', score: 85, dateTime: '{{pastDateTime}}' });
const campaign = body('112121212', { campaignName: 'Campaña Postman', channel: 'redes sociales', budget: 2000000, actualExpense: 1450000, active: true, startDate: '2025-01-01', endDate: '2025-03-31' });
const prescription = body('113131313', { medications: ['amoxicilina 500mg', 'Ibuprofeno 400mg'], bloodPressure: '120/80', weight: 70.5, height: 1.75, oxygen: 98, dateTime: '{{pastDateTime}}' });
const notification = body('114141414', { title: 'Aviso Postman', message: 'Mensaje de prueba desde Postman.', priority: 'alta', read: false });
const payment = body('115151515', { position: 'Desarrollador Senior', grossSalary: 1200000, extraHours: 5 });
const insurance = body('116161616', { policyNumber: 'pol-postman-1', insurer: 'Instituto Nacional de Seguros', premium: 35000, coverage: 15000000 });
const sale = body('117171717', { medicationTypes: ['pastillas', 'Jarabe'], totalAmount: 15000, dateTime: '{{pastDateTime}}' });
const order = body('118181818', { orderNum: 'ord-9001', selectedProducts: ['producto a', 'C'], quantity: 20, targetCompany: 'distribuidora central', startDate: '2025-01-10 08:00', deliveryDate: '2025-01-20 17:00' });
const application = body('119191919', { position: 'analista de datos', academicDegree: 'licenciatura', expYears: 4, status: 'entrevistado' }, { nameField: 'applicantName' });
const delivery = body('120202020', { centerName: 'Centro Postman', materialType: 'plastico', weightKg: 12.5 });
const rental = body('121212121', { province: 'Heredia', canton: 'Heredia', district: 'Mercedes', propertyCode: 'cas-410', monthlyRent: 350000, deposit: 175000, startDate: '2030-01-01', endDate: '2031-01-01' }, { nameField: 'tenantName' });
const shipment = body('122222222', { containerNum: 'cont-990001', containerType: 'refrigerado 40ft', temp: 2.5, weight: 1500, product: 'mariscos frescos', dateTime: '{{pastDateTime}}' });
const sinpe = body('123232323', { recipientPhone: '87654321', recipientName: 'Destinatario Postman', amount: 15000, description: 'Pago almuerzo', dateTime: '{{pastDateTime}}' }, { phoneField: 'originPhone' });
const training = body('124242424', { courseName: 'android kotlin avanzado', instructor: 'Ing. Esteban Vega', hours: 40, grade: 85 });
const vaccination = body('125252525', { vaccineName: 'tetanica', appliedDoses: 1, nextDoseDate: '{{futureDate}}' }, { nameField: 'patientName' });
const vehicle = body('126262626', { vehicleId: 'veh-2024-a', rangeKm: 350, initialBattery: 15, finalBattery: 100, brand: 'byd', vehicleType: 'suv electrico', chargeDate: '{{pastDateTime}}' });
const reading = body('127272727', { province: 'Alajuela', canton: 'Alajuela Central', district: 'Alajuela', sector: 'sector norte - alajuela', meterNumber: 'med-99001', previousReading: 1250, currentReading: 1285 });

module.exports = {
    OTHER_ID,
    NOT_FOUND_ID,

    appointments: {
        create: appointment,
        expect: { specialty: 'Pediatría', doctorName: 'Dra. Ana López', email: 'postman@example.com' },
        filter: { specialty: 'Pediatría', name: 'postman' },
        update: update({ appointmentDateTime: '{{futureDateTime2}}', doctorName: 'Dr. Mario Jiménez' }),
        expectUpdate: { doctorName: 'Dr. Mario Jiménez' },
        invalid: [
            ['Fecha en el pasado', w(appointment, { appointmentDateTime: '{{pastDateTime}}' }), 400, 'APPOINTMENT_DATE_NOT_FUTURE'],
            ['Médico de otra especialidad', w(appointment, { doctorName: 'Dr. Luis Mora' }), 400, 'DOCTOR_SPECIALTY_MISMATCH'],
            ['Especialidad inexistente', w(appointment, { specialty: 'Neurocirugía' }), 400, 'SPECIALTY_NOT_FOUND'],
            ['Médico inexistente', w(appointment, { doctorName: 'Dr. Nadie' }), 400, 'DOCTOR_NOT_FOUND'],
            ['Fecha con formato inválido', w(appointment, { appointmentDateTime: '15/04/2027' }), 400, 'VALIDATION_ERROR'],
            ['Cédula con letras', w(appointment, { id: '1-0101-0101' }), 400, 'VALIDATION_ERROR'],
            ['Médico ocupado en ese horario', w(appointment, { appointmentDateTime: '{{futureDateTime2}}', doctorName: 'Dr. Mario Jiménez' }), 409, 'DOCTOR_NOT_AVAILABLE']
        ]
    },

    bids: {
        create: bid,
        expect: { articleCode: 'ART-003', awarded: false },
        filter: { articleCode: 'ART-003', awarded: 'false' },
        update: update({ bidAmount: 250000, awarded: true }),
        expectUpdate: { bidAmount: 250000, awarded: true },
        invalid: [
            ['Monto no supera máximo + incremento', w(bid, { bidAmount: 255000 }), 400, 'BID_AMOUNT_TOO_LOW'],
            ['Fecha futura', w(bid, { bidAmount: 1000000, bidDateTime: '{{futureDateTime}}' }), 400, 'BID_DATE_IN_FUTURE'],
            ['Artículo inexistente', w(bid, { articleCode: 'ART-999' }), 400, 'ARTICLE_NOT_FOUND'],
            ['Primera oferta bajo el precio base', w(bid, { articleCode: 'ART-004', bidAmount: 100000 }), 400, 'BID_BELOW_BASE_PRICE'],
            ['Teléfono sin 8 dígitos', w(bid, { phone: '8899' }), 400, 'VALIDATION_ERROR'],
            ['Artículo ya adjudicado', w(bid, { bidAmount: 300000, awarded: true }), 409, 'ARTICLE_ALREADY_AWARDED']
        ]
    },

    clients: {
        create: client,
        expect: { province: 'San José', canton: 'Escazú', district: 'San Rafael', services: ['Desarrollo', 'Soporte'] },
        filter: { province: 'San José', companyName: 'postman', service: 'soporte' },
        update: update({ services: ['Consultoría'], district: 'San Antonio' }),
        expectUpdate: { services: ['Consultoría'], district: 'San Antonio' },
        invalid: [
            ['Cédula jurídica sin 10 dígitos', w(client, { corporateId: '12345' }), 400, 'VALIDATION_ERROR'],
            ['Sin servicios', w(client, { corporateId: '3101999777', services: [] }), 400, 'VALIDATION_ERROR'],
            ['Correo inválido', w(client, { email: 'correo-invalido' }), 400, 'VALIDATION_ERROR'],
            ['Provincia inexistente', w(client, { province: 'Atlántida' }), 400, 'PROVINCE_NOT_FOUND'],
            ['Cantón de otra provincia', w(client, { province: 'Cartago' }), 400, 'CANTON_NOT_FOUND'],
            ['Distrito de otro cantón', w(client, { district: 'Pavas' }), 400, 'DISTRICT_NOT_FOUND'],
            ['Servicio inexistente', w(client, { services: ['Hosting'] }), 400, 'SERVICE_NOT_FOUND'],
            ['Cédula jurídica duplicada', w(client, {}), 409, 'CORPORATE_ID_DUPLICATE']
        ]
    },

    dashboard: {
        create: contribution,
        expect: { month: 3, contributionsTotal: 450000 },
        filter: { month: '3', name: 'postman' },
        update: update({ contributionsTotal: 500000 }),
        expectUpdate: { contributionsTotal: 500000 },
        invalid: [
            ['Mes fuera de rango', w(contribution, { month: 13 }), 400, 'VALIDATION_ERROR'],
            ['Año fiscal no activo', w(contribution, { year: 2000 }), 400, 'FISCAL_YEAR_NOT_ACTIVE']
        ]
    },

    'lab-tests': {
        create: policy,
        expect: { policyNum: 'POL-POSTMAN-1', company: 'INS', insuranceType: 'Salud y Vida' },
        filter: { company: 'INS', insuranceType: 'Salud y Vida' },
        update: update({ premium: 40000 }),
        expectUpdate: { premium: 40000 },
        invalid: [
            ['Aseguradora inexistente', w(policy, { company: 'Seguros Patito' }), 400, 'COMPANY_NOT_FOUND'],
            ['Tipo de seguro inexistente', w(policy, { insuranceType: 'Mascotas' }), 400, 'INSURANCE_TYPE_NOT_FOUND'],
            ['Prima bajo la mínima del tipo', w(policy, { premium: 5000 }), 400, 'PREMIUM_BELOW_MINIMUM'],
            ['Vencimiento antes del inicio', w(policy, { expirationDate: '2024-12-31' }), 400, 'EXPIRATION_BEFORE_START'],
            ['Número de póliza duplicado', w(policy, {}), 409, 'POLICY_NUMBER_DUPLICATE']
        ]
    },

    events: {
        create: event,
        expect: { venue: 'Auditorio Principal', seatNum: 'A-12', eventType: 'Congreso Académico' },
        filter: { venue: 'Auditorio Principal', eventType: 'Congreso Académico' },
        update: update({ seatNum: 'B-7' }),
        expectUpdate: { seatNum: 'B-7' },
        invalid: [
            ['Sede inexistente', w(event, { venue: 'Estadio Nacional' }), 400, 'VENUE_NOT_FOUND'],
            ['Tipo de evento inexistente', w(event, { eventType: 'Boda' }), 400, 'EVENT_TYPE_NOT_FOUND'],
            ['Fecha en el pasado', w(event, { dateTime: '{{pastDateTime}}' }), 400, 'EVENT_DATE_NOT_FUTURE'],
            ['Asiento con formato inválido', w(event, { seatNum: 'Fila 1' }), 400, 'VALIDATION_ERROR'],
            ['Asiento ocupado', w(event, { seatNum: 'b-7' }), 409, 'SEAT_ALREADY_TAKEN']
        ]
    },

    exchanges: {
        create: exchange,
        expect: { exchangeRate: 515.5, currencyType: 'USD', bank: 'BAC Credomatic', totalAmountToPay: 51550 },
        filter: { currencyType: 'USD', bank: 'BAC Credomatic' },
        update: update({ currencyType: 'EUR', amountToExchange: 50 }),
        expectUpdate: { exchangeRate: 560.25, totalAmountToPay: 28012.5 },
        invalid: [
            ['Moneda inexistente', w(exchange, { currencyType: 'JPY' }), 400, 'CURRENCY_NOT_FOUND'],
            ['Colones (moneda base)', w(exchange, { currencyType: 'CRC' }), 400, 'CURRENCY_NOT_FOUND'],
            ['Banco inexistente', w(exchange, { bank: 'Banco Patito' }), 400, 'BANK_NOT_FOUND'],
            ['Monto cero', w(exchange, { amountToExchange: 0 }), 400, 'VALIDATION_ERROR']
        ]
    },

    flights: {
        create: flight,
        expect: { flightNumber: 'AV-640', origin: 'San José (SJO)', destination: 'Bogotá (BOG)', airline: 'Avianca' },
        filter: { origin: 'San José (SJO)', airline: 'Avianca' },
        update: update({ passengers: 3, destination: 'MIA' }),
        expectUpdate: { passengers: 3, destination: 'Miami (MIA)' },
        invalid: [
            ['Origen igual al destino', w(flight, { destination: 'San José (SJO)' }), 400, 'SAME_ORIGIN_DESTINATION'],
            ['Aeropuerto inexistente', w(flight, { destination: 'XXX' }), 400, 'AIRPORT_NOT_FOUND'],
            ['Aerolínea inexistente', w(flight, { airline: 'Volaris' }), 400, 'AIRLINE_NOT_FOUND'],
            ['Vuelo en el pasado', w(flight, { dateTime: '{{pastDateTime}}' }), 400, 'FLIGHT_DATE_NOT_FUTURE'],
            ['Más de 9 pasajeros', w(flight, { passengers: 10 }), 400, 'VALIDATION_ERROR']
        ]
    },

    inventory: {
        create: entry,
        expect: { productCode: 'PROD-102', supplier: 'Logitech CR' },
        filter: { supplier: 'Logitech CR', productName: 'teclado' },
        update: update({ quantity: 60 }),
        expectUpdate: { quantity: 60 },
        invalid: [
            ['Cantidad cero', w(entry, { quantity: 0 }), 400, 'VALIDATION_ERROR'],
            ['Costo negativo', w(entry, { unitCost: -1 }), 400, 'VALIDATION_ERROR'],
            ['Proveedor inexistente', w(entry, { supplier: 'Proveedor X' }), 400, 'SUPPLIER_NOT_FOUND'],
            ['Ingreso con fecha futura', w(entry, { dateTime: '{{futureDateTime}}' }), 400, 'ENTRY_DATE_IN_FUTURE']
        ]
    },

    books: {
        create: reservation,
        expect: { reservedBooks: ['Don Quijote', 'Cien Años de Soledad'], branch: 'Sede Central Alajuela' },
        filter: { branch: 'Sede Central Alajuela', book: 'don quijote' },
        update: update({ reservedBooks: ['Mamita Yunai'] }),
        expectUpdate: { reservedBooks: ['Mamita Yunai'] },
        invalid: [
            ['Libro inexistente', w(reservation, { reservedBooks: ['Harry Potter'] }), 400, 'BOOK_NOT_FOUND'],
            ['Sin libros', w(reservation, { reservedBooks: [] }), 400, 'VALIDATION_ERROR'],
            ['Sede inexistente', w(reservation, { branch: 'Sede Marte' }), 400, 'BRANCH_NOT_FOUND'],
            ['Devolución antes de la reserva', w(reservation, { retDate: '{{pastDateTime}}' }), 400, 'RETURN_DATE_BEFORE_RESERVATION'],
            ['Plazo de préstamo excedido', w(reservation, { resDate: '{{pastDateTime}}', retDate: '{{futureDateTime}}' }), 400, 'LOAN_PERIOD_EXCEEDED']
        ]
    },

    licenses: {
        create: license,
        expect: { licenseTypes: ['A1', 'B1'], medicalCode: 'MED-9928' },
        filter: { licenseType: 'b1', minScore: '80' },
        update: update({ licenseTypes: ['A1', 'B1', 'C2'], score: 90 }),
        expectUpdate: { licenseTypes: ['A1', 'B1', 'C2'], score: 90 },
        invalid: [
            ['Tipo de licencia inexistente', w(license, { licenseTypes: ['Z9'] }), 400, 'LICENSE_TYPE_NOT_FOUND'],
            ['Sin tipos de licencia', w(license, { licenseTypes: [] }), 400, 'VALIDATION_ERROR'],
            ['Puntaje de 65', w(license, { score: 65 }), 400, 'SCORE_TOO_LOW'],
            ['Puntaje mayor a 100', w(license, { score: 101 }), 400, 'VALIDATION_ERROR'],
            ['Dictamen médico con formato inválido', w(license, { medicalCode: '9928' }), 400, 'VALIDATION_ERROR']
        ]
    },

    campaigns: {
        create: campaign,
        expect: { channel: 'Redes Sociales', active: true },
        filter: { channel: 'Redes Sociales', active: 'true' },
        update: update({ active: false, actualExpense: 2000000 }),
        expectUpdate: { active: false, actualExpense: 2000000 },
        invalid: [
            ['Canal inexistente', w(campaign, { channel: 'Cine' }), 400, 'CHANNEL_NOT_FOUND'],
            ['Presupuesto sobre el límite del canal', w(campaign, { budget: 6000000 }), 400, 'BUDGET_LIMIT_EXCEEDED'],
            ['Fin antes del inicio', w(campaign, { endDate: '2024-12-31' }), 400, 'INVALID_DATE_RANGE'],
            ['Gasto negativo', w(campaign, { actualExpense: -1 }), 400, 'VALIDATION_ERROR']
        ]
    },

    prescriptions: {
        create: prescription,
        expect: { medications: ['Amoxicilina 500mg', 'Ibuprofeno 400mg'], bloodPressure: '120/80' },
        filter: { medication: 'ibuprofeno 400mg', name: 'postman' },
        update: update({ medications: ['Omeprazol 20mg'], oxygen: 97 }),
        expectUpdate: { medications: ['Omeprazol 20mg'], oxygen: 97 },
        invalid: [
            ['Medicamento inexistente', w(prescription, { medications: ['Aspirina 100mg'] }), 400, 'DRUG_NOT_FOUND'],
            ['Sistólica menor que diastólica', w(prescription, { bloodPressure: '80/120' }), 400, 'INVALID_BLOOD_PRESSURE'],
            ['Presión con formato inválido', w(prescription, { bloodPressure: '120-80' }), 400, 'VALIDATION_ERROR'],
            ['Oxigenación mayor a 100', w(prescription, { oxygen: 101 }), 400, 'VALIDATION_ERROR']
        ]
    },

    notifications: {
        create: notification,
        expect: { priority: 'Alta', read: false },
        filter: { priority: 'Alta', read: 'false' },
        update: update({ read: true }),
        expectUpdate: { read: true },
        invalid: [
            ['Prioridad inexistente', w(notification, { priority: 'Urgente' }), 400, 'PRIORITY_NOT_FOUND'],
            ['Mensaje de menos de 10 caracteres', w(notification, { message: 'corto' }), 400, 'VALIDATION_ERROR']
        ]
    },

    payroll: {
        create: payment,
        expect: { deductions: 128040, netSalary: 1121960 },
        filter: { position: 'Desarrollador Senior', minSalary: '1000000', maxSalary: '1500000' },
        update: update({ extraHours: 0 }),
        expectUpdate: { extraHours: 0, netSalary: 1071960 },
        invalid: [
            ['Puesto inexistente', w(payment, { position: 'Astronauta' }), 400, 'POSITION_NOT_FOUND'],
            ['Horas extra negativas', w(payment, { extraHours: -1 }), 400, 'VALIDATION_ERROR']
        ]
    },

    'insurance-payments': {
        create: insurance,
        expect: { policyNumber: 'POL-POSTMAN-1', insurer: 'INS' },
        filter: { insurer: 'INS', policyNumber: 'postman' },
        update: update({ premium: 40000 }),
        expectUpdate: { premium: 40000 },
        invalid: [
            ['Aseguradora inexistente', w(insurance, { insurer: 'XYZ' }), 400, 'INSURER_NOT_FOUND'],
            ['Prima mayor o igual a la cobertura', w(insurance, { premium: 2000000, coverage: 1500000 }), 400, 'PREMIUM_NOT_LESS_THAN_COVERAGE'],
            ['Prima bajo la base', w(insurance, { premium: 5000 }), 400, 'PREMIUM_BELOW_BASE'],
            ['Cobertura bajo la base', w(insurance, { premium: 20000, coverage: 500000 }), 400, 'COVERAGE_BELOW_BASE'],
            ['Número de póliza duplicado', w(insurance, {}), 409, 'POLICY_NUMBER_DUPLICATE']
        ]
    },

    'pharmacy-stock': {
        create: sale,
        expect: { medicationTypes: ['Pastillas', 'Jarabe'] },
        filter: { medicationType: 'jarabe', minAmount: '10000' },
        update: update({ medicationTypes: ['Crema'], totalAmount: 18000 }),
        expectUpdate: { medicationTypes: ['Crema'], totalAmount: 18000 },
        invalid: [
            ['Tipo de medicamento inexistente', w(sale, { medicationTypes: ['Inyección'] }), 400, 'MEDICATION_TYPE_NOT_FOUND'],
            ['Sin tipos de medicamento', w(sale, { medicationTypes: [] }), 400, 'VALIDATION_ERROR'],
            ['Despacho con fecha futura', w(sale, { dateTime: '{{futureDateTime}}' }), 400, 'SALE_DATE_IN_FUTURE'],
            ['Monto cero', w(sale, { totalAmount: 0 }), 400, 'VALIDATION_ERROR']
        ]
    },

    products: {
        create: order,
        expect: { orderNum: 'ORD-9001', selectedProducts: ['Producto A', 'Producto C'], targetCompany: 'Distribuidora Central' },
        filter: { targetCompany: 'Distribuidora Central', product: 'producto c' },
        update: update({ quantity: 25 }),
        expectUpdate: { quantity: 25 },
        invalid: [
            ['Producto inexistente', w(order, { selectedProducts: ['Producto Z'] }), 400, 'PRODUCT_NOT_FOUND'],
            ['Empresa destino inexistente', w(order, { targetCompany: 'Empresa X' }), 400, 'TARGET_COMPANY_NOT_FOUND'],
            ['Entrega antes de la emisión', w(order, { deliveryDate: '2025-01-09 08:00' }), 400, 'DELIVERY_BEFORE_START'],
            ['Número de orden con formato inválido', w(order, { orderNum: '5011' }), 400, 'VALIDATION_ERROR'],
            ['Número de orden duplicado', w(order, {}), 409, 'ORDER_NUMBER_DUPLICATE']
        ]
    },

    recruitment: {
        create: application,
        expect: { position: 'Analista de Datos', academicDegree: 'Licenciatura', status: 'Entrevistado' },
        filter: { position: 'Analista de Datos', minExpYears: '3', applicantName: 'postman' },
        update: update({ status: 'Contratado' }),
        expectUpdate: { status: 'Contratado' },
        invalid: [
            ['Vacante inexistente', w(application, { position: 'Astronauta' }), 400, 'VACANCY_NOT_FOUND'],
            ['Grado académico inexistente', w(application, { academicDegree: 'Kínder' }), 400, 'ACADEMIC_DEGREE_NOT_FOUND'],
            ['Grado inferior al exigido', w(application, { academicDegree: 'Diplomado' }), 400, 'DEGREE_BELOW_REQUIRED'],
            ['Estado inválido', w(application, { status: 'Pendiente' }), 400, 'VALIDATION_ERROR'],
            ['Experiencia negativa', w(application, { expYears: -1 }), 400, 'VALIDATION_ERROR']
        ]
    },

    recycling: {
        create: delivery,
        expect: { materialType: 'Plástico', pointsEarned: 125 },
        filter: { materialType: 'Plástico', centerName: 'postman' },
        update: update({ materialType: 'Aluminio' }),
        expectUpdate: { materialType: 'Aluminio', pointsEarned: 250 },
        invalid: [
            ['Material inexistente', w(delivery, { materialType: 'Madera' }), 400, 'MATERIAL_NOT_FOUND'],
            ['Peso cero', w(delivery, { weightKg: 0 }), 400, 'VALIDATION_ERROR']
        ]
    },

    rentals: {
        create: rental,
        expect: { propertyCode: 'CAS-410', province: 'Heredia', district: 'Mercedes' },
        filter: { province: 'Heredia', district: 'Mercedes', minRent: '300000', maxRent: '400000' },
        update: update({ endDate: '2030-07-01' }),
        expectUpdate: { endDate: '2030-07-01' },
        invalid: [
            ['Provincia inexistente', w(rental, { province: 'Atlántida' }), 400, 'PROVINCE_NOT_FOUND'],
            ['Cantón de otra provincia', w(rental, { canton: 'Escazú' }), 400, 'CANTON_NOT_FOUND'],
            ['Distrito de otro cantón', w(rental, { district: 'Carmen' }), 400, 'DISTRICT_NOT_FOUND'],
            ['Inmueble inexistente', w(rental, { propertyCode: 'XXX-000' }), 400, 'PROPERTY_NOT_FOUND'],
            ['Inmueble en otra ubicación', w(rental, { propertyCode: 'DEP-202' }), 400, 'PROPERTY_LOCATION_MISMATCH'],
            ['Fin antes del inicio', w(rental, { endDate: '2029-12-31' }), 400, 'INVALID_DATE_RANGE'],
            ['Depósito bajo el 50%', w(rental, { deposit: 100000 }), 400, 'DEPOSIT_BELOW_MINIMUM'],
            ['Fechas traslapadas', w(rental, { startDate: '2030-03-01', endDate: '2030-12-01' }), 409, 'PROPERTY_ALREADY_RENTED']
        ]
    },

    shipments: {
        create: shipment,
        expect: { containerNum: 'CONT-990001', containerType: 'Refrigerado 40ft', product: 'Mariscos Frescos' },
        filter: { containerType: 'Refrigerado 40ft', product: 'Mariscos Frescos' },
        update: update({ temp: -18 }),
        expectUpdate: { temp: -18 },
        invalid: [
            ['Tipo de contenedor inexistente', w(shipment, { containerType: 'Tanque' }), 400, 'CONTAINER_TYPE_NOT_FOUND'],
            ['Producto inexistente', w(shipment, { product: 'Oro' }), 400, 'PRODUCT_NOT_FOUND'],
            ['Producto refrigerado en contenedor seco', w(shipment, { containerType: 'Seco 40ft' }), 400, 'REFRIGERATION_REQUIRED'],
            ['Temperatura fuera de rango', w(shipment, { temp: 40 }), 400, 'TEMPERATURE_OUT_OF_RANGE'],
            ['Peso sobre la carga máxima', w(shipment, { weight: 30000 }), 400, 'WEIGHT_LIMIT_EXCEEDED'],
            ['Número de contenedor con formato inválido', w(shipment, { containerNum: 'X1' }), 400, 'VALIDATION_ERROR'],
            ['Número de contenedor duplicado', w(shipment, {}), 409, 'CONTAINER_NUMBER_DUPLICATE']
        ]
    },

    'sinpe-transactions': {
        create: sinpe,
        expect: { originPhone: '88990011', amount: 15000 },
        filter: { originPhone: '88990011', recipientPhone: '87654321' },
        update: update({ amount: 20000 }),
        expectUpdate: { amount: 20000 },
        invalid: [
            ['Mismo teléfono de origen y destino', w(sinpe, { recipientPhone: '88990011' }), 400, 'SAME_PHONE'],
            ['Transferencia con fecha futura', w(sinpe, { dateTime: '{{futureDateTime}}' }), 400, 'TRANSFER_DATE_IN_FUTURE'],
            ['Supera el límite diario (20000 + 90000)', w(sinpe, { amount: 90000 }), 400, 'DAILY_LIMIT_EXCEEDED'],
            ['Teléfono sin 8 dígitos', w(sinpe, { recipientPhone: '123' }), 400, 'VALIDATION_ERROR']
        ]
    },

    trainings: {
        create: training,
        expect: { courseName: 'Android Kotlin Avanzado', approved: true },
        filter: { courseName: 'Android Kotlin Avanzado', approved: 'true' },
        update: update({ grade: 65 }),
        expectUpdate: { grade: 65, approved: false },
        invalid: [
            ['Curso inexistente', w(training, { courseName: 'Cocina' }), 400, 'COURSE_NOT_FOUND'],
            ['Nota mayor a 100', w(training, { grade: 101 }), 400, 'VALIDATION_ERROR']
        ]
    },

    vaccinations: {
        create: vaccination,
        expect: { vaccineName: 'Tetánica', totalDoses: 3 },
        filter: { vaccineName: 'Tetánica', complete: 'false' },
        update: update({ appliedDoses: 3 }),
        expectUpdate: { appliedDoses: 3, nextDoseDate: null },
        invalid: [
            ['Vacuna inexistente', w(vaccination, { vaccineName: 'Rabia' }), 400, 'VACCINE_NOT_FOUND'],
            ['Más dosis que el esquema', w(vaccination, { appliedDoses: 4 }), 400, 'DOSES_EXCEEDED'],
            ['Esquema incompleto sin próximo refuerzo', w(vaccination, { nextDoseDate: null }), 400, 'NEXT_DOSE_DATE_REQUIRED'],
            ['Próximo refuerzo en el pasado', w(vaccination, { nextDoseDate: '{{pastDate}}' }), 400, 'NEXT_DOSE_DATE_NOT_FUTURE'],
            ['Cero dosis aplicadas', w(vaccination, { appliedDoses: 0 }), 400, 'VALIDATION_ERROR']
        ]
    },

    vehicles: {
        create: vehicle,
        expect: { vehicleId: 'VEH-2024-A', brand: 'BYD', vehicleType: 'SUV Eléctrico' },
        filter: { brand: 'BYD', vehicleType: 'SUV Eléctrico' },
        update: update({ finalBattery: 80 }),
        expectUpdate: { finalBattery: 80 },
        invalid: [
            ['Batería final menor que la inicial', w(vehicle, { finalBattery: 10 }), 400, 'INVALID_BATTERY_LEVELS'],
            ['Marca inexistente', w(vehicle, { brand: 'Ferrari' }), 400, 'BRAND_NOT_FOUND'],
            ['Tipo de vehículo inexistente', w(vehicle, { vehicleType: 'Moto' }), 400, 'VEHICLE_TYPE_NOT_FOUND'],
            ['Carga con fecha futura', w(vehicle, { chargeDate: '{{futureDateTime}}' }), 400, 'CHARGE_DATE_IN_FUTURE'],
            ['Batería mayor a 100', w(vehicle, { finalBattery: 120 }), 400, 'VALIDATION_ERROR']
        ]
    },

    'water-readings': {
        create: reading,
        expect: { meterNumber: 'MED-99001', sector: 'Sector Norte - Alajuela', consumptionM3: 35, estimatedCost: 17500 },
        filter: { province: 'Alajuela', canton: 'Alajuela Central', sector: 'Sector Norte - Alajuela' },
        update: update({ currentReading: 1300 }),
        expectUpdate: { consumptionM3: 50, estimatedCost: 25000 },
        invalid: [
            ['Provincia inexistente', w(reading, { province: 'Atlántida', meterNumber: 'MED-1' }), 400, 'PROVINCE_NOT_FOUND'],
            ['Cantón de otra provincia', w(reading, { canton: 'Escazú', meterNumber: 'MED-1' }), 400, 'CANTON_NOT_FOUND'],
            ['Distrito de otro cantón', w(reading, { district: 'Carmen', meterNumber: 'MED-1' }), 400, 'DISTRICT_NOT_FOUND'],
            ['Sector inexistente', w(reading, { sector: 'Sector Marte', meterNumber: 'MED-1' }), 400, 'SECTOR_NOT_FOUND'],
            ['Sector de otra provincia', w(reading, { sector: 'Sector Centro - Heredia', meterNumber: 'MED-1' }), 400, 'SECTOR_PROVINCE_MISMATCH'],
            ['Lectura actual menor que la anterior', w(reading, { currentReading: 1000, meterNumber: 'MED-1' }), 400, 'READING_LOWER_THAN_PREVIOUS'],
            ['Lectura con decimales', w(reading, { currentReading: 1285.5, meterNumber: 'MED-1' }), 400, 'VALIDATION_ERROR'],
            ['Número de medidor duplicado', w(reading, {}), 409, 'METER_NUMBER_DUPLICATE']
        ]
    }
};
