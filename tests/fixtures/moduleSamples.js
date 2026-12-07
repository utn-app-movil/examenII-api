/**
 * Request samples per module, shared by the integration tests and by
 * scripts/generate-postman.js (so the Postman collection exercises exactly
 * what the tests check).
 *
 *   create        valid POST body
 *   expect        values the created record must have (canonical names, calculated fields)
 *   filter        query that must return the created record
 *   update        PUT body (partial) and expectUpdate: values after the update
 *   invalid       [name, POST body, HTTP status, responseCode] - evaluated after the update
 *
 * Placeholders (resolved by tests/helpers/sampleVars.js and by the Postman pre-request script):
 *   {{today}} {{futureDate}} {{pastDate}} {{futureDateTime}} {{futureDateTime2}} {{pastDateTime}} {{currentYear}}
 * {{currentYear}} is numeric.
 */
const w = (base, patch) => ({ ...base, ...patch });

const appointment = { name: 'Paciente Postman', doctorName: 'Dra. Ana López', specialty: 'Pediatría', appointmentDateTime: '{{futureDateTime}}' };
const bid = { name: 'Oferente Postman', articleCode: 'ART-003', description: 'Oferta de prueba', bidAmount: 210, bidDateTime: '{{pastDateTime}}' };
const client = { companyName: 'Postman Corp', corporateId: '3101999888', province: 'san jose', canton: 'escazu', district: 'san rafael', services: ['desarrollo', 'Soporte'] };
const contribution = { name: 'Persona Postman', contributionsTotal: 450, month: 3, year: '{{currentYear}}', contributionType: 'Ordinario' };
const labTest = { testName: 'prueba de ph', sampleCode: 'SMP-POSTMAN-1', resultValue: 7.35 };
const event = { eventName: 'Evento Postman', location: 'Auditorio Principal', province: 'San José', canton: 'san jose central', district: 'carmen', capacity: 250, eventDate: '{{futureDateTime}}' };
const heredia = { province: 'Heredia', canton: 'Heredia', district: 'Mercedes' };
const exchange = { originCurrency: 'CRC', targetCurrency: 'USD', amountOriginal: 51550 };
const flight = { flightNumber: 'AV-640', origin: 'SJO', destination: 'Bogotá (BOG)', aircraftModel: 'A320', totalPassengers: 160 };
const inventoryItem = { barcode: '7441009999001', productName: 'Teclado Postman', category: 'electronica', currentStock: 5, minStock: 10, warehouse: 'Bodega Alajuela' };
const book = { title: 'Libro Postman', author: 'Autor de Prueba', genre: 'novela', isbn: '978-0307474728', pages: 417, publishYear: 1967 };
const license = { idCard: '109990888', licenseType: 'b1', issueDate: '2025-01-10' };
const campaign = { campaignName: 'Campaña Postman', channel: 'Redes Sociales', budget: 2000, actualExpense: 1450, active: true, startDate: '2025-01-15', endDate: '2025-03-31' };
const prescription = { patientName: 'Paciente Postman', medication: 'Amoxicilina 500mg', intervalHours: 8 };
const notification = { title: 'Aviso Postman', message: 'Mensaje de prueba desde Postman.', priority: 'alta', channel: 'Push' };
const payment = { employeeName: 'Empleado Postman', position: 'Desarrollador Senior', grossSalary: 1200000, extraHours: 5 };
const policy = { policyNumber: 'POL-POSTMAN-1', insuredName: 'Asegurado Postman', insurer: 'INS', premium: 35000, coverage: 15000000 };
const stock = { drugName: 'Insulina NPH', batchNumber: 'LOTE-POSTMAN-1', laboratory: 'Novo Nordisk', storageCondition: 'Refrigerado', storageTemp: 4.5, expirationDate: '{{futureDate}}' };
const product = { productCode: '7441000999', name: 'Café Postman 500g', category: 'Abarrotes', price: 3000, taxRate: 13 };
const applicant = { applicantName: 'Postulante Postman', email: 'postman@example.com', position: 'Analista de Datos', expYears: 4, status: 'entrevistado', academicDegree: 'Licenciatura' };
const delivery = { centerName: 'Centro Postman', materialType: 'plastico', weightKg: 12.5 };
const rental = { tenantName: 'Inquilino Postman', ...heredia, propertyCode: 'CAS-410', monthlyRent: 350000, deposit: 175000, startDate: '2030-01-01', endDate: '2031-01-01' };
const shipment = { trackingNumber: 'CR-POSTMAN1', recipient: 'Destinatario Postman', province: 'Puntarenas', canton: 'Puntarenas', district: 'Chacarita', weightKg: 3.2 };
const sinpe = { originPhone: '88990011', recipientPhone: '87654321', recipientName: 'Destinatario Postman', bankName: 'bac credomatic', amount: 15000 };
const training = { courseName: 'Android Kotlin Avanzado', instructor: 'Ing. Ricardo Calvo', hours: 40, grade: 85 };
const vaccination = { patientName: 'Paciente Postman', vaccineName: 'tetanica', appliedDoses: 1 };
const vehicle = { licensePlate: 'pmn-123456', brand: 'toyota', fuelType: 'diesel', passengerCapacity: 5 };
const reading = { meterNumber: 'MED-POSTMAN', province: 'Alajuela', canton: 'Alajuela Central', district: 'Alajuela', sector: 'Sector Norte - Alajuela', previousReading: 1250, currentReading: 1285 };

module.exports = {
    appointments: {
        create: appointment,
        expect: { specialty: 'Pediatría', doctorName: 'Dra. Ana López' },
        filter: { specialty: 'Pediatría', name: 'postman' },
        update: { appointmentDateTime: '{{futureDateTime2}}', doctorName: 'Dr. Mario Jiménez' },
        expectUpdate: { doctorName: 'Dr. Mario Jiménez' },
        invalid: [
            ['Fecha en el pasado', w(appointment, { appointmentDateTime: '{{pastDateTime}}' }), 400, 'APPOINTMENT_DATE_NOT_FUTURE'],
            ['Médico de otra especialidad', w(appointment, { doctorName: 'Dr. Luis Mora' }), 400, 'DOCTOR_SPECIALTY_MISMATCH'],
            ['Especialidad inexistente', w(appointment, { specialty: 'Neurocirugía' }), 400, 'SPECIALTY_NOT_FOUND'],
            ['Médico inexistente', w(appointment, { doctorName: 'Dr. Nadie' }), 400, 'DOCTOR_NOT_FOUND'],
            ['Fecha con formato inválido', w(appointment, { appointmentDateTime: '15/04/2027' }), 400, 'VALIDATION_ERROR'],
            ['Cita duplicada (mismo paciente y horario)', w(appointment, { appointmentDateTime: '{{futureDateTime2}}', doctorName: 'Dr. Mario Jiménez' }), 409, 'APPOINTMENT_DUPLICATE']
        ]
    },

    bids: {
        create: bid,
        expect: { articleCode: 'ART-003', awarded: false },
        filter: { articleCode: 'ART-003', awarded: 'false' },
        update: { bidAmount: 250, awarded: true },
        expectUpdate: { bidAmount: 250, awarded: true },
        invalid: [
            ['Monto no supera máximo + incremento', w(bid, { bidAmount: 255 }), 400, 'BID_AMOUNT_TOO_LOW'],
            ['Fecha futura', w(bid, { bidAmount: 1000, bidDateTime: '{{futureDateTime}}' }), 400, 'BID_DATE_IN_FUTURE'],
            ['Artículo inexistente', w(bid, { articleCode: 'ART-999' }), 400, 'ARTICLE_NOT_FOUND'],
            ['Primera oferta bajo el precio base', w(bid, { articleCode: 'ART-004', bidAmount: 100 }), 400, 'BID_BELOW_BASE_PRICE'],
            ['Artículo ya adjudicado', w(bid, { bidAmount: 300, awarded: true }), 409, 'ARTICLE_ALREADY_AWARDED']
        ]
    },

    clients: {
        create: client,
        expect: { province: 'San José', canton: 'Escazú', district: 'San Rafael', services: ['Desarrollo', 'Soporte'] },
        filter: { province: 'San José', companyName: 'postman' },
        update: { services: ['Consultoría'], district: 'San Antonio' },
        expectUpdate: { services: ['Consultoría'], district: 'San Antonio' },
        invalid: [
            ['Cédula jurídica sin 10 dígitos', w(client, { corporateId: '12345' }), 400, 'VALIDATION_ERROR'],
            ['Sin servicios', w(client, { corporateId: '3101999777', services: [] }), 400, 'VALIDATION_ERROR'],
            ['Provincia inexistente', w(client, { province: 'Atlántida' }), 400, 'PROVINCE_NOT_FOUND'],
            ['Cantón de otra provincia', w(client, { province: 'Cartago' }), 400, 'CANTON_NOT_FOUND'],
            ['Distrito de otro cantón', w(client, { district: 'Pavas' }), 400, 'DISTRICT_NOT_FOUND'],
            ['Servicio inexistente', w(client, { services: ['Hosting'] }), 400, 'SERVICE_NOT_FOUND'],
            ['Cédula jurídica duplicada', client, 409, 'CORPORATE_ID_DUPLICATE']
        ]
    },

    dashboard: {
        create: contribution,
        expect: { month: 3, contributionType: 'Ordinario' },
        filter: { month: '3', name: 'postman' },
        update: { contributionsTotal: 500 },
        expectUpdate: { contributionsTotal: 500 },
        invalid: [
            ['Mes fuera de rango', w(contribution, { month: 13 }), 400, 'VALIDATION_ERROR'],
            ['Año fiscal no activo', w(contribution, { year: 2000 }), 400, 'FISCAL_YEAR_NOT_ACTIVE'],
            ['Tipo de aporte inexistente', w(contribution, { contributionType: 'Donación' }), 400, 'CONTRIBUTION_TYPE_NOT_FOUND'],
            ['Persona + mes + año duplicado', w(contribution, { name: 'persona postman' }), 409, 'CONTRIBUTION_DUPLICATE']
        ]
    },

    'lab-tests': {
        create: labTest,
        expect: { testName: 'Prueba de PH', approved: true },
        filter: { approved: 'true', testName: 'Prueba de PH' },
        update: { resultValue: 9.1 },
        expectUpdate: { approved: false },
        invalid: [
            ['Tipo de ensayo inexistente', w(labTest, { testName: 'Prueba de ADN' }), 400, 'TEST_TYPE_NOT_FOUND'],
            ['Resultado no numérico', w(labTest, { resultValue: 'siete' }), 400, 'VALIDATION_ERROR']
        ]
    },

    events: {
        create: event,
        expect: { location: 'Auditorio Principal', province: 'San José', canton: 'San José Central', district: 'Carmen' },
        filter: { location: 'Auditorio Principal', province: 'San José', district: 'Carmen' },
        update: { capacity: 300 },
        expectUpdate: { capacity: 300 },
        invalid: [
            ['Aforo mayor a la capacidad de la sede', w(event, { capacity: 301 }), 400, 'CAPACITY_EXCEEDED'],
            ['Fecha en el pasado', w(event, { eventDate: '{{pastDateTime}}' }), 400, 'EVENT_DATE_NOT_FUTURE'],
            ['Sede de otra provincia', w(event, heredia), 400, 'VENUE_PROVINCE_MISMATCH'],
            ['Sede inexistente', w(event, { location: 'Estadio Imaginario' }), 400, 'VENUE_NOT_FOUND'],
            ['Provincia inexistente', w(event, { province: 'Atlántida' }), 400, 'PROVINCE_NOT_FOUND'],
            ['Cantón de otra provincia', w(event, { canton: 'Heredia' }), 400, 'CANTON_NOT_FOUND'],
            ['Distrito de otro cantón', w(event, { district: 'San Rafael' }), 400, 'DISTRICT_NOT_FOUND']
        ]
    },

    exchanges: {
        create: exchange,
        expect: { exchangeRate: 515.5, amountConverted: 100 },
        filter: { originCurrency: 'CRC', targetCurrency: 'USD' },
        update: { originCurrency: 'USD', targetCurrency: 'CRC', amountOriginal: 100 },
        expectUpdate: { exchangeRate: 515.5, amountConverted: 51550 },
        invalid: [
            ['Misma moneda', w(exchange, { targetCurrency: 'CRC' }), 400, 'SAME_CURRENCY'],
            ['Moneda inexistente', w(exchange, { targetCurrency: 'JPY' }), 400, 'CURRENCY_NOT_FOUND'],
            ['Monto cero', w(exchange, { amountOriginal: 0 }), 400, 'VALIDATION_ERROR']
        ]
    },

    flights: {
        create: flight,
        expect: { origin: 'San José (SJO)', aircraftModel: 'Airbus A320', seatsAvailable: 20 },
        filter: { origin: 'SJO', destination: 'BOG' },
        update: { totalPassengers: 180 },
        expectUpdate: { seatsAvailable: 0 },
        invalid: [
            ['Origen igual al destino', w(flight, { destination: 'SJO' }), 400, 'SAME_ORIGIN_DESTINATION'],
            ['Pasajeros sobre la capacidad', w(flight, { totalPassengers: 181 }), 400, 'CAPACITY_EXCEEDED'],
            ['Aeropuerto inexistente', w(flight, { destination: 'XXX' }), 400, 'AIRPORT_NOT_FOUND'],
            ['Modelo inexistente', w(flight, { aircraftModel: 'Concorde' }), 400, 'AIRCRAFT_MODEL_NOT_FOUND']
        ]
    },

    inventory: {
        create: inventoryItem,
        expect: { lowStockAlert: true, category: 'Electrónica' },
        filter: { category: 'Electrónica', lowStock: 'true' },
        update: { currentStock: 50 },
        expectUpdate: { lowStockAlert: false },
        invalid: [
            ['Código de barras duplicado', inventoryItem, 409, 'BARCODE_DUPLICATE'],
            ['Código de barras inválido', w(inventoryItem, { barcode: 'abc' }), 400, 'VALIDATION_ERROR'],
            ['Categoría inexistente', w(inventoryItem, { barcode: '7441009999002', category: 'Juguetes' }), 400, 'CATEGORY_NOT_FOUND'],
            ['Sin categoría', w(inventoryItem, { barcode: '7441009999002', category: undefined }), 400, 'VALIDATION_ERROR'],
            ['Bodega inexistente', w(inventoryItem, { barcode: '7441009999002', warehouse: 'Bodega Marte' }), 400, 'WAREHOUSE_NOT_FOUND']
        ]
    },

    books: {
        create: book,
        expect: { genre: 'Novela', loanDays: 15 },
        filter: { genre: 'Novela', author: 'prueba' },
        update: { genre: 'Técnico' },
        expectUpdate: { loanDays: 30 },
        invalid: [
            ['Año antes de 1500', w(book, { publishYear: 1499 }), 400, 'VALIDATION_ERROR'],
            ['Año futuro', w(book, { publishYear: 3000 }), 400, 'VALIDATION_ERROR'],
            ['Páginas en cero', w(book, { pages: 0 }), 400, 'VALIDATION_ERROR'],
            ['Género inexistente', w(book, { genre: 'Terror cósmico' }), 400, 'GENRE_NOT_FOUND'],
            ['Sin género', w(book, { genre: undefined }), 400, 'VALIDATION_ERROR']
        ]
    },

    licenses: {
        create: license,
        expect: { licenseType: 'B1', expirationDate: '2028-01-10' },
        filter: { licenseType: 'B1', idCard: '109990888' },
        update: { licenseType: 'C1' },
        expectUpdate: { licenseType: 'C1', expirationDate: '2027-01-10' },
        invalid: [
            ['Cédula sin 9 dígitos', w(license, { idCard: '12345' }), 400, 'VALIDATION_ERROR'],
            ['Tipo inexistente', w(license, { licenseType: 'Z9' }), 400, 'LICENSE_TYPE_NOT_FOUND'],
            ['Emisión futura', w(license, { issueDate: '{{futureDate}}' }), 400, 'ISSUE_DATE_IN_FUTURE'],
            ['Misma persona y tipo', w(license, { licenseType: 'C1' }), 409, 'LICENSE_DUPLICATE']
        ]
    },

    campaigns: {
        create: campaign,
        expect: { channel: 'Redes Sociales', active: true },
        filter: { channel: 'Redes Sociales', active: 'true' },
        update: { active: false, actualExpense: 2000 },
        expectUpdate: { active: false, actualExpense: 2000 },
        invalid: [
            ['Gasto mayor al presupuesto', w(campaign, { actualExpense: 2500 }), 400, 'EXPENSE_EXCEEDS_BUDGET'],
            ['Presupuesto sobre el límite del canal', w(campaign, { budget: 6000 }), 400, 'BUDGET_EXCEEDS_CHANNEL_LIMIT'],
            ['Fin antes del inicio', w(campaign, { startDate: '2025-03-31', endDate: '2025-01-15' }), 400, 'INVALID_DATE_RANGE'],
            ['Canal inexistente', w(campaign, { channel: 'Telegrama' }), 400, 'CHANNEL_NOT_FOUND']
        ]
    },

    prescriptions: {
        create: prescription,
        expect: { requiresPrescription: true, administrationRoute: 'Oral', dosesPerDay: 3 },
        filter: { patientName: 'postman', requiresPrescription: 'true' },
        update: { intervalHours: 6 },
        expectUpdate: { dosesPerDay: 4 },
        invalid: [
            ['Intervalo en cero', w(prescription, { intervalHours: 0 }), 400, 'VALIDATION_ERROR'],
            ['Fármaco inexistente', w(prescription, { medication: 'Panacea 1g' }), 400, 'DRUG_NOT_FOUND'],
            ['Vía inexistente', w(prescription, { administrationRoute: 'Nasal profunda' }), 400, 'ROUTE_NOT_FOUND']
        ]
    },

    notifications: {
        create: notification,
        expect: { priority: 'Alta', read: false },
        filter: { priority: 'Alta', read: 'false' },
        update: { read: true },
        expectUpdate: { read: true },
        invalid: [
            ['Descripción de menos de 10 caracteres', w(notification, { message: 'Corto' }), 400, 'VALIDATION_ERROR'],
            ['Prioridad inexistente', w(notification, { priority: 'Urgente' }), 400, 'PRIORITY_NOT_FOUND'],
            ['Canal inexistente', w(notification, { channel: 'Fax' }), 400, 'SEND_CHANNEL_NOT_FOUND']
        ]
    },

    payroll: {
        create: payment,
        expect: { deductions: 128040, netSalary: 1121960 },
        filter: { position: 'Desarrollador Senior', minSalary: '1000000', maxSalary: '1500000' },
        update: { extraHours: 0 },
        expectUpdate: { netSalary: 1071960 },
        invalid: [
            ['Horas extra negativas', w(payment, { extraHours: -1 }), 400, 'VALIDATION_ERROR'],
            ['Puesto inexistente', w(payment, { position: 'Astronauta' }), 400, 'POSITION_NOT_FOUND']
        ]
    },

    'insurance-payments': {
        create: policy,
        expect: { insurer: 'INS' },
        filter: { insurer: 'INS', insuredName: 'postman' },
        update: { premium: 40000 },
        expectUpdate: { premium: 40000 },
        invalid: [
            ['Prima no menor que la cobertura', w(policy, { policyNumber: 'POL-POSTMAN-2', premium: 2000000, coverage: 1500000 }), 400, 'PREMIUM_NOT_LESS_THAN_COVERAGE'],
            ['Prima bajo la base', w(policy, { policyNumber: 'POL-POSTMAN-2', premium: 5000 }), 400, 'PREMIUM_BELOW_BASE'],
            ['Cobertura bajo la base', w(policy, { policyNumber: 'POL-POSTMAN-2', premium: 20000, coverage: 500000 }), 400, 'COVERAGE_BELOW_BASE'],
            ['Aseguradora inexistente', w(policy, { insurer: 'ACME' }), 400, 'INSURER_NOT_FOUND'],
            ['Número de póliza duplicado', policy, 409, 'POLICY_NUMBER_DUPLICATE']
        ]
    },

    'pharmacy-stock': {
        create: stock,
        expect: { expired: false, storageCondition: 'Refrigerado' },
        filter: { drugName: 'insulina', expired: 'false' },
        update: { storageTemp: 7 },
        expectUpdate: { storageTemp: 7 },
        invalid: [
            ['Refrigerado fuera de 2-8 °C', w(stock, { storageTemp: 10 }), 400, 'TEMPERATURE_OUT_OF_RANGE'],
            ['Vencimiento no futuro', w(stock, { expirationDate: '{{pastDate}}' }), 400, 'EXPIRATION_DATE_NOT_FUTURE'],
            ['Condición inexistente', w(stock, { storageCondition: 'Al sol' }), 400, 'STORAGE_CONDITION_NOT_FOUND'],
            ['Laboratorio inexistente', w(stock, { laboratory: 'Lab Fantasma' }), 400, 'LABORATORY_NOT_FOUND'],
            ['Lote duplicado', stock, 409, 'BATCH_DUPLICATE']
        ]
    },

    products: {
        create: product,
        expect: { finalPrice: 3390 },
        filter: { category: 'Abarrotes', minPrice: '1000', maxPrice: '5000' },
        update: { taxRate: 4 },
        expectUpdate: { finalPrice: 3120 },
        invalid: [
            ['Tarifa de IVA inexistente', w(product, { productCode: '7441000998', taxRate: 15 }), 400, 'TAX_RATE_NOT_FOUND'],
            ['Sin código de barras', w(product, { productCode: '' }), 400, 'VALIDATION_ERROR'],
            ['Categoría inexistente', w(product, { productCode: '7441000998', category: 'Juguetes' }), 400, 'CATEGORY_NOT_FOUND'],
            ['Código duplicado', product, 409, 'PRODUCT_CODE_DUPLICATE']
        ]
    },

    recruitment: {
        create: applicant,
        expect: { status: 'Entrevistado', academicDegree: 'Licenciatura' },
        filter: { position: 'Analista de Datos', minExpYears: '3' },
        update: { status: 'Contratado' },
        expectUpdate: { status: 'Contratado' },
        invalid: [
            ['Correo sin @ ni punto', w(applicant, { email: 'correo-invalido' }), 400, 'VALIDATION_ERROR'],
            ['Experiencia negativa', w(applicant, { expYears: -1 }), 400, 'VALIDATION_ERROR'],
            ['Vacante inexistente', w(applicant, { position: 'Astronauta' }), 400, 'VACANCY_NOT_FOUND'],
            ['Grado inexistente', w(applicant, { academicDegree: 'Posdoctorado galáctico' }), 400, 'ACADEMIC_DEGREE_NOT_FOUND'],
            ['Grado menor al exigido', w(applicant, { academicDegree: 'Técnico medio' }), 400, 'DEGREE_BELOW_REQUIRED'],
            ['Postulación duplicada', applicant, 409, 'APPLICATION_DUPLICATE']
        ]
    },

    recycling: {
        create: delivery,
        expect: { materialType: 'Plástico', pointsEarned: 125 },
        filter: { materialType: 'Plástico', centerName: 'postman' },
        update: { materialType: 'Aluminio' },
        expectUpdate: { pointsEarned: 250 },
        invalid: [
            ['Material inexistente', w(delivery, { materialType: 'Uranio' }), 400, 'MATERIAL_NOT_FOUND'],
            ['Peso en cero', w(delivery, { weightKg: 0 }), 400, 'VALIDATION_ERROR']
        ]
    },

    rentals: {
        create: rental,
        expect: { totalDays: 365, canton: 'Heredia', district: 'Mercedes' },
        filter: { province: 'Heredia', district: 'Mercedes', minRent: '300000', maxRent: '400000' },
        update: { endDate: '2030-07-01' },
        expectUpdate: { totalDays: 181 },
        invalid: [
            ['Depósito bajo el 50%', w(rental, { deposit: 100000 }), 400, 'DEPOSIT_BELOW_MINIMUM'],
            ['Fin antes del inicio', w(rental, { endDate: '2029-01-01' }), 400, 'INVALID_DATE_RANGE'],
            ['Propiedad de otra provincia', w(rental, { province: 'San José', canton: 'San José Central', district: 'Merced' }), 400, 'PROPERTY_PROVINCE_MISMATCH'],
            ['Distrito de otro cantón', w(rental, { district: 'Carmen' }), 400, 'DISTRICT_NOT_FOUND'],
            ['Sin cantón', w(rental, { canton: undefined }), 400, 'VALIDATION_ERROR'],
            ['Propiedad inexistente', w(rental, { propertyCode: 'CAS-999' }), 400, 'PROPERTY_NOT_FOUND'],
            ['Fechas traslapadas', w(rental, { startDate: '2030-03-01', endDate: '2030-12-01' }), 409, 'PROPERTY_ALREADY_RENTED']
        ]
    },

    shipments: {
        create: shipment,
        expect: { shippingCost: 4500, status: 'Pendiente' },
        filter: { province: 'Puntarenas', status: 'Pendiente' },
        update: { status: 'en transito', weightKg: 5 },
        expectUpdate: { shippingCost: 5400, status: 'En tránsito' },
        invalid: [
            ['Distrito de otro cantón', w(shipment, { district: 'Jacó' }), 400, 'DISTRICT_NOT_FOUND'],
            ['Cantón de otra provincia', w(shipment, { canton: 'Liberia' }), 400, 'CANTON_NOT_FOUND'],
            ['Estado inválido', w(shipment, { status: 'Perdido' }), 400, 'VALIDATION_ERROR'],
            ['Guía duplicada', shipment, 409, 'TRACKING_NUMBER_DUPLICATE']
        ]
    },

    'sinpe-transactions': {
        create: sinpe,
        expect: { bankName: 'BAC Credomatic' },
        filter: { phone: '88990011', bankName: 'BAC Credomatic' },
        update: { amount: 20000 },
        expectUpdate: { amount: 20000 },
        invalid: [
            ['Teléfonos iguales', w(sinpe, { recipientPhone: '88990011' }), 400, 'SAME_PHONE_NUMBER'],
            ['Teléfono sin 8 dígitos', w(sinpe, { originPhone: '1234' }), 400, 'VALIDATION_ERROR'],
            ['Supera el límite diario acumulado', w(sinpe, { amount: 90000 }), 400, 'DAILY_LIMIT_EXCEEDED'],
            ['Monto en cero', w(sinpe, { amount: 0 }), 400, 'VALIDATION_ERROR'],
            ['Banco inexistente', w(sinpe, { bankName: 'Banco Ficticio' }), 400, 'BANK_NOT_FOUND'],
            ['Sin banco', w(sinpe, { bankName: undefined }), 400, 'VALIDATION_ERROR']
        ]
    },

    trainings: {
        create: training,
        expect: { approved: true },
        filter: { courseName: 'Android Kotlin Avanzado', instructor: 'calvo' },
        update: { grade: 65 },
        expectUpdate: { approved: false },
        invalid: [
            ['Horas no enteras', w(training, { hours: 10.5 }), 400, 'VALIDATION_ERROR'],
            ['Horas como texto', w(training, { hours: 'cuarenta' }), 400, 'VALIDATION_ERROR'],
            ['Nota mayor a 100', w(training, { grade: 101 }), 400, 'VALIDATION_ERROR'],
            ['Curso inexistente', w(training, { courseName: 'Magia Negra' }), 400, 'COURSE_NOT_FOUND']
        ]
    },

    vaccinations: {
        create: vaccination,
        expect: { vaccineName: 'Tetánica', totalDoses: 3 },
        filter: { vaccineName: 'Tetánica', patientName: 'postman' },
        update: { appliedDoses: 2 },
        expectUpdate: { appliedDoses: 2 },
        invalid: [
            ['Más dosis que el total', w(vaccination, { patientName: 'Otro Paciente', appliedDoses: 4 }), 400, 'DOSES_EXCEED_TOTAL'],
            ['Vacuna inexistente', w(vaccination, { vaccineName: 'Antizombi' }), 400, 'VACCINE_NOT_FOUND'],
            ['Paciente + vacuna duplicado', vaccination, 409, 'VACCINATION_DUPLICATE']
        ]
    },

    vehicles: {
        create: vehicle,
        expect: { licensePlate: 'PMN-123456', brand: 'Toyota', fuelType: 'Diésel' },
        filter: { brand: 'Toyota', fuelType: 'Diésel' },
        update: { fuelType: 'Híbrido' },
        expectUpdate: { fuelType: 'Híbrido' },
        invalid: [
            ['Placa con formato inválido', w(vehicle, { licensePlate: 'ABCD-12' }), 400, 'VALIDATION_ERROR'],
            ['Capacidad en cero', w(vehicle, { licensePlate: '999999', passengerCapacity: 0 }), 400, 'VALIDATION_ERROR'],
            ['Marca inexistente', w(vehicle, { licensePlate: '999999', brand: 'Batimóvil' }), 400, 'BRAND_NOT_FOUND'],
            ['Combustible inexistente', w(vehicle, { licensePlate: '999999', fuelType: 'Carbón' }), 400, 'FUEL_TYPE_NOT_FOUND'],
            ['Placa duplicada', vehicle, 409, 'LICENSE_PLATE_DUPLICATE']
        ]
    },

    'water-readings': {
        create: reading,
        expect: { canton: 'Alajuela Central', district: 'Alajuela', consumptionM3: 35, estimatedCost: 17500 },
        filter: { province: 'Alajuela', canton: 'Alajuela Central', sector: 'Sector Norte - Alajuela' },
        update: { currentReading: 1300 },
        expectUpdate: { consumptionM3: 50, estimatedCost: 25000 },
        invalid: [
            ['Lectura actual menor a la anterior', w(reading, { currentReading: 1000 }), 400, 'READING_LOWER_THAN_PREVIOUS'],
            ['Sector de otra provincia', w(reading, heredia), 400, 'SECTOR_PROVINCE_MISMATCH'],
            ['Cantón de otra provincia', w(reading, { canton: 'San José Central' }), 400, 'CANTON_NOT_FOUND'],
            ['Sector inexistente', w(reading, { sector: 'Sector Luna' }), 400, 'SECTOR_NOT_FOUND']
        ]
    }
};
