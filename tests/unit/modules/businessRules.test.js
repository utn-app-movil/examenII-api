/**
 * Business rules and calculations of each module, tested directly on
 * CrudService.build (no HTTP, no files). Every body carries the person
 * attributes of the specification (id = cédula, name, firstName, ...).
 */
const modules = require('../../../src/modules');
const CrudService = require('../../../src/services/crudService');
const { today, nowDateTime, currentYear } = require('../../../src/utils/dateUtils');

const service = key => new CrudService(modules.find(m => m.key === key));
const build = (key, body, { previous = null, records = [] } = {}) => service(key).build(body, previous, records);
const fails = (key, body, code, status = 400, opts) =>
    expect(() => build(key, body, opts)).toThrow(expect.objectContaining({ responseCode: code, statusCode: status }));

const shift = days => { const d = new Date(); d.setDate(d.getDate() + days); return d; };
const future = nowDateTime(shift(10));
const past = nowDateTime(shift(-10));
const futureDay = today(shift(10));

/** Person attributes (section 4 of the specification). */
const person = (id = '100000001', { nameField = 'name', phoneField = 'phone' } = {}) => ({
    id, [nameField]: 'Ana', firstName: 'Mora', lastName: 'Soto', [phoneField]: '88887777', email: 'Ana@Correo.com', address: 'San José'
});
/** An existing record of another person. */
const other = (body, patch = {}) => ({ ...body, id: '100000999', ...patch });

describe('person attributes (every module)', () => {
    const body = { ...person(), centerName: 'C', materialType: 'Vidrio', weightKg: 1 };

    test('id is the cédula: 9 to 12 digits, without dashes', () => {
        expect(build('recycling', { ...body, id: '123456789' }).id).toBe('123456789');
        expect(build('recycling', { ...body, id: '155812345678' }).id).toBe('155812345678');
        for (const id of ['12345678', '1234567890123', '1-2345-6789', 'ABC123456']) {
            fails('recycling', { ...body, id }, 'VALIDATION_ERROR');
        }
    });

    test('email lowercase and validated; phone of 8 digits', () => {
        expect(build('recycling', body).email).toBe('ana@correo.com');
        fails('recycling', { ...body, email: 'ana@correo' }, 'VALIDATION_ERROR');
        fails('recycling', { ...body, phone: '8888-7777' }, 'VALIDATION_ERROR');
    });

    test('the cédula is not a key: the same person can have many records', () => {
        const existing = [{ recordId: 'RECY-0001', ...body }, { recordId: 'RECY-0002', ...body, weightKg: 2 }];
        expect(build('recycling', body, { records: existing }).id).toBe('100000001');
    });

    test('modules with another name / phone field', () => {
        expect(build('recruitment', { ...person('100000001', { nameField: 'applicantName' }), position: 'Soporte Técnico', academicDegree: 'Diplomado', expYears: 0 }).applicantName).toBe('Ana');
        fails('sinpe-transactions', { ...person('100000001', { phoneField: 'originPhone' }), recipientPhone: '87654321', recipientName: 'R', amount: 1, dateTime: past, phone: undefined, originPhone: '123' }, 'VALIDATION_ERROR');
    });
});

describe('1. appointments', () => {
    const body = { ...person(), doctorName: 'dra. ana lopez', specialty: 'PEDIATRIA', appointmentDateTime: future };

    test('stores catalog names with their official spelling', () => {
        expect(build('appointments', body)).toMatchObject({ doctorName: 'Dra. Ana López', specialty: 'Pediatría' });
    });

    test('date must be after now on create, but an unchanged past date can be edited', () => {
        fails('appointments', { ...body, appointmentDateTime: nowDateTime() }, 'APPOINTMENT_DATE_NOT_FUTURE');
        const previous = { ...body, appointmentDateTime: past };
        expect(build('appointments', { ...previous, name: 'Ana B' }, { previous, records: [previous] }).name).toBe('Ana B');
    });

    test('the doctor cannot have two appointments at the same time -> 409', () => {
        fails('appointments', body, 'DOCTOR_NOT_AVAILABLE', 409, { records: [other(body, { doctorName: 'Dra. Ana López' })] });
        expect(build('appointments', { ...body, doctorName: 'Dr. Mario Jiménez' }, { records: [other(body, { doctorName: 'Dra. Ana López' })] }).doctorName).toBe('Dr. Mario Jiménez');
    });
});

describe('2. bids', () => {
    const body = { ...person(), articleCode: 'art-001', bidAmount: 50000, bidDateTime: past };
    const existing = amount => other(body, { articleCode: 'ART-001', bidAmount: amount, awarded: false });

    test('first bid must reach the base price', () => {
        expect(build('bids', body).articleCode).toBe('ART-001');
        fails('bids', { ...body, bidAmount: 49999.99 }, 'BID_BELOW_BASE_PRICE');
    });

    test('later bids must exceed the max by the minimum increment (5000)', () => {
        const records = [existing(100000), { ...existing(80000), id: '100000998' }];
        fails('bids', { ...body, bidAmount: 100000 }, 'BID_AMOUNT_TOO_LOW', 400, { records });
        fails('bids', { ...body, bidAmount: 104999.99 }, 'BID_AMOUNT_TOO_LOW', 400, { records });
        expect(build('bids', { ...body, bidAmount: 105000 }, { records }).bidAmount).toBe(105000);
    });

    test('bids on other articles do not count', () => {
        expect(build('bids', body, { records: [{ ...existing(999999), articleCode: 'ART-002' }] }).bidAmount).toBe(50000);
    });

    test('date can be now but not in the future', () => {
        expect(build('bids', { ...body, bidDateTime: nowDateTime() }).bidDateTime).toBe(nowDateTime());
        fails('bids', { ...body, bidDateTime: future }, 'BID_DATE_IN_FUTURE');
    });

    test('editing a bid without changing the amount skips the amount rule', () => {
        const previous = { ...body, articleCode: 'ART-001', bidAmount: 60000, awarded: false };
        const records = [previous, existing(90000)];
        expect(build('bids', { ...previous, description: 'nota' }, { previous, records }).description).toBe('nota');
    });

    test('only one awarded bid per article', () => {
        fails('bids', { ...body, bidAmount: 200000, awarded: true }, 'ARTICLE_ALREADY_AWARDED', 409, { records: [{ ...existing(100000), awarded: true }] });
    });
});

describe('3. clients', () => {
    const body = { ...person(), companyName: 'X', corporateId: '3101000001', province: 'SAN JOSE', canton: 'escazu', district: 'san rafael', services: ['soporte', 'Soporte', 'desarrollo'] };

    test('canonical territory names and de-duplicated services', () => {
        expect(build('clients', body)).toMatchObject({ province: 'San José', canton: 'Escazú', district: 'San Rafael', services: ['Soporte', 'Desarrollo'] });
    });

    test('same district name in another canton is rejected', () => {
        fails('clients', { ...body, canton: 'San José Central' }, 'DISTRICT_NOT_FOUND');
    });

    test('corporateId: 10 digits and unique', () => {
        fails('clients', { ...body, corporateId: '310100000' }, 'VALIDATION_ERROR');
        fails('clients', body, 'CORPORATE_ID_DUPLICATE', 409, { records: [other(body)] });
    });
});

describe('4. dashboard', () => {
    const body = { ...person(), contributionsTotal: 100, month: 1, year: currentYear() };

    test('active fiscal year is the current year', () => {
        expect(build('dashboard', body).year).toBe(currentYear());
        fails('dashboard', { ...body, year: currentYear() - 1 }, 'FISCAL_YEAR_NOT_ACTIVE');
    });

    test('a record of a past fiscal year can be edited without changing the year', () => {
        const previous = { ...body, year: 2025 };
        expect(build('dashboard', { ...previous, month: 12 }, { previous, records: [previous] }).month).toBe(12);
    });

    test('month 1..12', () => {
        fails('dashboard', { ...body, month: 0 }, 'VALIDATION_ERROR');
        expect(build('dashboard', { ...body, month: 12 }).month).toBe(12);
    });
});

describe('5. lab-tests (pólizas)', () => {
    const body = { ...person(), policyNum: 'pol-1', company: 'mapfre', insuranceType: 'hogar', premium: 15000, startDate: '2025-01-01', expirationDate: '2025-01-02' };

    test('canonical names, policyNum uppercase; premium equal to the minimum is allowed', () => {
        expect(build('lab-tests', body)).toMatchObject({ policyNum: 'POL-1', company: 'MAPFRE', insuranceType: 'Hogar', premium: 15000 });
        fails('lab-tests', { ...body, premium: 14999 }, 'PREMIUM_BELOW_MINIMUM');
    });

    test('company accepted by code; same start and expiration is rejected', () => {
        expect(build('lab-tests', { ...body, company: 'ASSA' }).company).toBe('ASSA Seguros');
        fails('lab-tests', { ...body, expirationDate: '2025-01-01' }, 'EXPIRATION_BEFORE_START');
    });

    test('policyNum is unique ignoring case', () => {
        fails('lab-tests', body, 'POLICY_NUMBER_DUPLICATE', 409, { records: [other(body, { policyNum: 'POL-1' })] });
    });
});

describe('6. events', () => {
    const body = { ...person(), institution: 'UTN', venue: 'teatro nacional', seatNum: 'b-3', eventType: 'concierto', dateTime: future };

    test('canonical venue / type and uppercase seat', () => {
        expect(build('events', body)).toMatchObject({ venue: 'Teatro Nacional', eventType: 'Concierto', seatNum: 'B-3' });
    });

    test('the same seat in another venue or date is free', () => {
        const taken = other(body, { venue: 'Teatro Nacional', seatNum: 'B-3' });
        fails('events', body, 'SEAT_ALREADY_TAKEN', 409, { records: [taken] });
        expect(build('events', { ...body, venue: 'Auditorio Principal' }, { records: [taken] }).venue).toBe('Auditorio Principal');
        expect(build('events', { ...body, dateTime: nowDateTime(shift(11)) }, { records: [taken] }).seatNum).toBe('B-3');
    });

    test('date must be in the future', () => {
        fails('events', { ...body, dateTime: past }, 'EVENT_DATE_NOT_FUTURE');
    });
});

describe('7. exchanges', () => {
    const body = { ...person(), amountToExchange: 100, currencyType: 'usd', bank: 'BCR', dateTime: past };

    test('exchangeRate comes from tbl_tasas_cambio and the total is calculated (client values ignored)', () => {
        expect(build('exchanges', { ...body, exchangeRate: 1, totalAmountToPay: 1 })).toMatchObject({
            exchangeRate: 515.5, currencyType: 'USD', bank: 'Banco de Costa Rica', totalAmountToPay: 51550
        });
        expect(build('exchanges', { ...body, currencyType: 'Euro', amountToExchange: 33.33 })).toMatchObject({ currencyType: 'EUR', totalAmountToPay: 18673.13 });
    });

    test('CRC is the base currency, not exchangeable', () => {
        fails('exchanges', { ...body, currencyType: 'CRC' }, 'CURRENCY_NOT_FOUND');
    });
});

describe('8. flights', () => {
    const body = { ...person(), flightNumber: 'cm-123', origin: 'lir', destination: 'Panamá', airline: 'CM', passengers: 1, dateTime: future };

    test('airports accepted by code; airline by code; stored with official names', () => {
        fails('flights', body, 'AIRPORT_NOT_FOUND');
        expect(build('flights', { ...body, destination: 'PTY' })).toMatchObject({
            flightNumber: 'CM-123', origin: 'Liberia (LIR)', destination: 'Ciudad de Panamá (PTY)', airline: 'Copa Airlines'
        });
    });

    test('origin and destination compared by airport (code or name)', () => {
        fails('flights', { ...body, destination: 'Liberia (LIR)' }, 'SAME_ORIGIN_DESTINATION');
    });
});

describe('9. inventory', () => {
    const body = { ...person(), productCode: 'p-1', productName: 'X', quantity: 1, supplier: 'grupo cosmos', unitCost: 0.01, dateTime: nowDateTime() };

    test('minimal quantity and cost; ingress can be now', () => {
        expect(build('inventory', body)).toMatchObject({ productCode: 'P-1', supplier: 'Grupo Cosmos', quantity: 1 });
        fails('inventory', { ...body, quantity: 1.5 }, 'VALIDATION_ERROR');
        fails('inventory', { ...body, dateTime: future }, 'ENTRY_DATE_IN_FUTURE');
    });
});

describe('10. books', () => {
    const body = { ...person(), reservedBooks: ['MAMITA YUNAI'], branch: 'sede atenas', resDate: '2025-01-10 10:00', retDate: '2025-01-17 10:00' };

    test('loan period of the branch (Atenas: 7 days) is inclusive', () => {
        expect(build('books', body)).toMatchObject({ reservedBooks: ['Mamita Yunai'], branch: 'Sede Atenas' });
        fails('books', { ...body, retDate: '2025-01-17 10:01' }, 'LOAN_PERIOD_EXCEEDED');
    });

    test('return must be after the reservation', () => {
        fails('books', { ...body, retDate: '2025-01-10 10:00' }, 'RETURN_DATE_BEFORE_RESERVATION');
    });
});

describe('11. licenses', () => {
    const body = { ...person(), licenseTypes: ['b1', 'B1', 'c2'], medicalCode: 'med-123', score: 66, dateTime: past };

    test('several license types, de-duplicated and canonical; 66 is the minimum score', () => {
        expect(build('licenses', body)).toMatchObject({ licenseTypes: ['B1', 'C2'], medicalCode: 'MED-123', score: 66 });
        fails('licenses', { ...body, score: 65 }, 'SCORE_TOO_LOW');
    });
});

describe('12. campaigns', () => {
    const body = { ...person(), campaignName: 'C', channel: 'radio', budget: 8000000, startDate: '2025-01-01', endDate: '2025-01-02' };

    test('budget equal to the channel limit is allowed; actualExpense defaults to 0 and active to true', () => {
        expect(build('campaigns', body)).toMatchObject({ channel: 'Radio', budget: 8000000, actualExpense: 0, active: true });
        fails('campaigns', { ...body, budget: 8000000.01 }, 'BUDGET_LIMIT_EXCEEDED');
    });

    test('same start and end date is not a valid range', () => {
        fails('campaigns', { ...body, endDate: '2025-01-01' }, 'INVALID_DATE_RANGE');
    });
});

describe('13. prescriptions', () => {
    const body = { ...person(), medications: ['losartan 50mg', 'Metformina 850mg'], bloodPressure: '130/85', weight: 80, height: 1.7, oxygen: 95, dateTime: past };

    test('several medications with their official names', () => {
        expect(build('prescriptions', body).medications).toEqual(['Losartán 50mg', 'Metformina 850mg']);
    });

    test('blood pressure: format and systolic > diastolic', () => {
        fails('prescriptions', { ...body, bloodPressure: '80/80' }, 'INVALID_BLOOD_PRESSURE');
        fails('prescriptions', { ...body, bloodPressure: '1300/85' }, 'VALIDATION_ERROR');
    });
});

describe('14. notifications', () => {
    test('message of exactly 10 characters is allowed; read defaults to false', () => {
        const body = { ...person(), title: 'T', message: '1234567890', priority: 'media' };
        expect(build('notifications', body)).toMatchObject({ priority: 'Media', read: false });
        fails('notifications', { ...body, message: '123456789' }, 'VALIDATION_ERROR');
    });
});

describe('15. payroll', () => {
    test('only active legal deductions (CCSS 10.67%) and overtime rate of the position (spec example)', () => {
        const body = { ...person(), position: 'desarrollador senior', grossSalary: 1200000, extraHours: 5 };
        expect(build('payroll', body)).toMatchObject({ position: 'Desarrollador Senior', deductions: 128040, netSalary: 1121960 });
    });

    test('extraHours defaults to 0', () => {
        expect(build('payroll', { ...person(), position: 'Contador', grossSalary: 1000 })).toMatchObject({ extraHours: 0, deductions: 106.7, netSalary: 893.3 });
    });
});

describe('16. insurance-payments', () => {
    const body = { ...person(), policyNumber: 'p-1', insurer: 'instituto nacional de seguros', premium: 10000, coverage: 1000000 };

    test('insurer accepted by name, stored as code; minimum premium and coverage are inclusive', () => {
        expect(build('insurance-payments', body)).toMatchObject({ insurer: 'INS', policyNumber: 'P-1' });
    });

    test('premium equal to coverage is rejected', () => {
        fails('insurance-payments', { ...body, premium: 1000000 }, 'PREMIUM_NOT_LESS_THAN_COVERAGE');
    });
});

describe('17. pharmacy-stock', () => {
    const body = { ...person(), medicationTypes: ['CREMA', 'jarabe'], totalAmount: 1, dateTime: nowDateTime() };

    test('medication types canonical; sale can be now but not in the future', () => {
        expect(build('pharmacy-stock', body).medicationTypes).toEqual(['Crema', 'Jarabe']);
        fails('pharmacy-stock', { ...body, dateTime: future }, 'SALE_DATE_IN_FUTURE');
    });
});

describe('18. products', () => {
    const body = { ...person(), orderNum: 'ord-1', selectedProducts: ['A', 'producto b'], quantity: 1, targetCompany: 'almacenes del caribe', startDate: '2025-01-10 08:00', deliveryDate: '2025-01-10 08:01' };

    test('products accepted by code or name; delivery one minute later is valid', () => {
        expect(build('products', body)).toMatchObject({ orderNum: 'ORD-1', selectedProducts: ['Producto A', 'Producto B'], targetCompany: 'Almacenes del Caribe' });
        fails('products', { ...body, deliveryDate: '2025-01-10 08:00' }, 'DELIVERY_BEFORE_START');
    });

    test('orderNum unique', () => {
        fails('products', body, 'ORDER_NUMBER_DUPLICATE', 409, { records: [other(body, { orderNum: 'ORD-1' })] });
    });
});

describe('19. recruitment', () => {
    const body = { ...person('100000001', { nameField: 'applicantName' }), position: 'Gerente de TI', academicDegree: 'doctorado', expYears: 10 };

    test('status defaults to Recibido; degree comparison by level', () => {
        expect(build('recruitment', body)).toMatchObject({ status: 'Recibido', academicDegree: 'Doctorado' });
        expect(build('recruitment', { ...body, academicDegree: 'Maestría' }).academicDegree).toBe('Maestría');
        fails('recruitment', { ...body, academicDegree: 'Licenciatura' }, 'DEGREE_BELOW_REQUIRED');
    });
});

describe('20. recycling', () => {
    test('points per kg of the material, rounded to 2 decimals', () => {
        expect(build('recycling', { ...person(), centerName: 'C', materialType: 'carton', weightKg: 1.333 })).toMatchObject({ materialType: 'Cartón', pointsEarned: 10.66 });
    });
});

describe('21. rentals', () => {
    const body = { ...person('100000001', { nameField: 'tenantName' }), province: 'san jose', canton: 'san jose central', district: 'merced', propertyCode: 'dep-202', monthlyRent: 1000, deposit: 500, startDate: '2030-01-01', endDate: '2030-02-01' };

    test('deposit exactly 50% is allowed; the property must be in the selected district', () => {
        expect(build('rentals', body)).toMatchObject({ propertyCode: 'DEP-202', district: 'Merced' });
        fails('rentals', { ...body, deposit: 499.99 }, 'DEPOSIT_BELOW_MINIMUM');
        fails('rentals', { ...body, district: 'Carmen' }, 'PROPERTY_LOCATION_MISMATCH');
    });

    test('contracts back to back do not overlap', () => {
        const previous = other(body, { propertyCode: 'DEP-202', startDate: '2029-01-01', endDate: '2030-01-01' });
        expect(build('rentals', body, { records: [previous] }).startDate).toBe('2030-01-01');
        fails('rentals', { ...body, startDate: '2029-12-31' }, 'PROPERTY_ALREADY_RENTED', 409, { records: [previous] });
    });
});

describe('22. shipments', () => {
    const body = { ...person(), containerNum: 'cont-1234', containerType: 'seco 20ft', temp: 45, weight: 28000, product: 'cafe en grano', dateTime: past };

    test('limits of the container are inclusive', () => {
        expect(build('shipments', body)).toMatchObject({ containerNum: 'CONT-1234', containerType: 'Seco 20ft', product: 'Café en Grano' });
        fails('shipments', { ...body, temp: 45.1 }, 'TEMPERATURE_OUT_OF_RANGE');
        fails('shipments', { ...body, weight: 28000.5 }, 'WEIGHT_LIMIT_EXCEEDED');
    });

    test('refrigerated products need a refrigerated container', () => {
        fails('shipments', { ...body, product: 'Banano', temp: 10 }, 'REFRIGERATION_REQUIRED');
        expect(build('shipments', { ...body, product: 'Banano', containerType: 'Refrigerado 20ft', temp: 10, weight: 100 }).product).toBe('Banano');
    });
});

describe('23. sinpe-transactions', () => {
    const body = { ...person('100000001', { phoneField: 'originPhone' }), recipientPhone: '60000000', recipientName: 'R', amount: 40000, dateTime: past };
    // another minute of the same day (the same phones at the same date-time would be a repeated transfer)
    const sameDay = `${past.slice(0, 10)} ${past.endsWith('00:00') ? '00:01' : '00:00'}`;
    const sent = (amount, patch = {}) => other(body, { amount, dateTime: sameDay, ...patch });

    test('daily limit counts only the same day and the same origin phone', () => {
        const records = [sent(60000), sent(99999, { id: '100000997', originPhone: '71111111' }), sent(99999, { id: '100000996', dateTime: nowDateTime(shift(-11)) })];
        expect(build('sinpe-transactions', body, { records }).amount).toBe(40000);
        fails('sinpe-transactions', { ...body, amount: 40000.01 }, 'DAILY_LIMIT_EXCEEDED', 400, { records });
    });

    test('a single transfer above the limit is rejected', () => {
        fails('sinpe-transactions', { ...body, amount: 100000.01 }, 'DAILY_LIMIT_EXCEEDED');
    });

    test('editing a transfer does not count itself twice', () => {
        const previous = { ...body, amount: 90000 };
        expect(build('sinpe-transactions', { ...previous, amount: 100000 }, { previous, records: [previous] }).amount).toBe(100000);
    });
});

describe('24. trainings', () => {
    const body = { ...person(), courseName: 'apis rest con node.js', instructor: 'I', hours: 32, grade: 70 };

    test('approved when grade >= 70 (client value ignored)', () => {
        expect(build('trainings', { ...body, approved: false })).toMatchObject({ courseName: 'APIs REST con Node.js', approved: true });
        expect(build('trainings', { ...body, grade: 69.99 }).approved).toBe(false);
    });
});

describe('25. vaccinations', () => {
    const body = { ...person('100000001', { nameField: 'patientName' }), vaccineName: 'influenza', appliedDoses: 1 };

    test('totalDoses from the catalog; complete scheme -> nextDoseDate null', () => {
        expect(build('vaccinations', { ...body, nextDoseDate: futureDay, totalDoses: 9 })).toMatchObject({ vaccineName: 'Influenza', totalDoses: 1, nextDoseDate: null });
    });

    test('incomplete scheme needs a future nextDoseDate', () => {
        const covid = { ...body, vaccineName: 'covid-19' };
        fails('vaccinations', covid, 'NEXT_DOSE_DATE_REQUIRED');
        fails('vaccinations', { ...covid, nextDoseDate: today() }, 'NEXT_DOSE_DATE_NOT_FUTURE');
        expect(build('vaccinations', { ...covid, nextDoseDate: futureDay })).toMatchObject({ totalDoses: 2, nextDoseDate: futureDay });
    });

    test('an unchanged past nextDoseDate can be edited', () => {
        const previous = { ...body, vaccineName: 'Tetánica', appliedDoses: 1, totalDoses: 3, nextDoseDate: '2025-09-29' };
        expect(build('vaccinations', { ...previous, address: 'Heredia' }, { previous, records: [previous] }).nextDoseDate).toBe('2025-09-29');
    });
});

describe('26. vehicles', () => {
    const body = { ...person(), vehicleId: 'veh-1', rangeKm: 300, initialBattery: 0, finalBattery: 100, brand: 'tesla', vehicleType: 'sedan electrico', chargeDate: past };

    test('battery limits 0..100 and final > initial', () => {
        expect(build('vehicles', body)).toMatchObject({ vehicleId: 'VEH-1', brand: 'Tesla', vehicleType: 'Sedán Eléctrico' });
        fails('vehicles', { ...body, initialBattery: 100 }, 'INVALID_BATTERY_LEVELS');
        fails('vehicles', { ...body, initialBattery: -1 }, 'VALIDATION_ERROR');
    });

    test('charge date can be now but not in the future', () => {
        expect(build('vehicles', { ...body, chargeDate: nowDateTime() }).chargeDate).toBe(nowDateTime());
        fails('vehicles', { ...body, chargeDate: future }, 'CHARGE_DATE_IN_FUTURE');
    });
});

describe('27. water-readings', () => {
    const body = { ...person(), province: 'heredia', canton: 'heredia', district: 'mercedes', sector: 'sector centro - heredia', meterNumber: 'm-1', previousReading: 10, currentReading: 10 };

    test('equal readings -> zero consumption', () => {
        expect(build('water-readings', body)).toMatchObject({ meterNumber: 'M-1', consumptionM3: 0, estimatedCost: 0 });
    });

    test('rate of the province (Heredia 520); readings are integers', () => {
        expect(build('water-readings', { ...body, currentReading: 12 })).toMatchObject({ consumptionM3: 2, estimatedCost: 1040 });
        fails('water-readings', { ...body, currentReading: 12.5 }, 'VALIDATION_ERROR');
    });

    test('a meter belongs to one person, who can register many readings (not the same one twice)', () => {
        const first = { recordId: 'WAT-0001', ...build('water-readings', body) };
        expect(build('water-readings', { ...body, previousReading: 10, currentReading: 20 }, { records: [first] }).consumptionM3).toBe(10);
        fails('water-readings', body, 'READING_ALREADY_REGISTERED', 409, { records: [first] });
        fails('water-readings', { ...body, id: '100000999', currentReading: 30 }, 'METER_OWNER_MISMATCH', 409, { records: [first] });
    });
});

/* ---------- what one person may (not) repeat: records are identified by recordId, not by the cédula ---------- */

describe('records of the same person (id = cédula repeats; each module defines what may not)', () => {
    const { resolve } = require('../../helpers/sampleVars');
    const samples = require('../../fixtures/moduleSamples');
    /** Valid body of the module (fixture), without createdBy, with some values changed. */
    const sampleBody = (key, patch = {}) => {
        const { createdBy, ...body } = resolve(samples[key].create);
        return { ...body, ...patch };
    };
    let seq = 0;
    const stored = (key, patch) => ({ recordId: `T-${++seq}`, ...build(key, sampleBody(key, patch)) });
    const ok = (key, patch, records) => expect(() => build(key, sampleBody(key, patch), { records })).not.toThrow();
    const rejects = (key, patch, records, code, status = 409) => fails(key, sampleBody(key, patch), code, status, { records });
    const OTHER = '100000999';
    const day = d => `${d.slice(0, 10)}`;

    test('App: a patient can have several appointments, one per specialty and day, never two at the same time', () => {
        const records = [stored('appointments')];
        const at = records[0].appointmentDateTime;
        ok('appointments', { specialty: 'Medicina General', doctorName: 'Dr. Luis Mora', appointmentDateTime: `${day(at)} 07:00` }, records);
        rejects('appointments', { specialty: 'Medicina General', doctorName: 'Dr. Luis Mora' }, records, 'PATIENT_SCHEDULE_CONFLICT');
        rejects('appointments', { doctorName: 'Dr. Mario Jiménez', appointmentDateTime: `${day(at)} 07:00` }, records, 'APPOINTMENT_ALREADY_SCHEDULED');
        ok('appointments', { id: OTHER, doctorName: 'Dr. Mario Jiménez', appointmentDateTime: `${day(at)} 07:00` }, records);
    });

    test('Bid: a person can bid again only after being outbid', () => {
        const records = [stored('bids')];                                         // 210000 by the person
        rejects('bids', { bidAmount: 300000 }, records, 'BIDDER_ALREADY_WINNING');
        ok('bids', { id: OTHER, bidAmount: 300000 }, records);
        records.push({ recordId: 'T-B', ...build('bids', sampleBody('bids', { id: OTHER, bidAmount: 300000 }), { records }) });
        ok('bids', { bidAmount: 310000 }, records);
        ok('bids', { articleCode: 'ART-004', bidAmount: 500000 }, records);       // another article
    });

    test('Dash: one record per person, month and year', () => {
        const records = [stored('dashboard')];
        rejects('dashboard', {}, records, 'CONTRIBUTION_ALREADY_REGISTERED');
        ok('dashboard', { month: 4 }, records);
        ok('dashboard', { id: OTHER }, records);
    });

    test('Ens: several policies, but not two of the same type with overlapping validity', () => {
        const records = [stored('lab-tests')];                                    // 2025-01-01 .. 2026-01-01
        rejects('lab-tests', { policyNum: 'POL-2', startDate: '2025-12-01', expirationDate: '2026-12-01' }, records, 'POLICY_ALREADY_ACTIVE');
        ok('lab-tests', { policyNum: 'POL-2', startDate: '2026-01-01', expirationDate: '2027-01-01' }, records);
        ok('lab-tests', { policyNum: 'POL-2', insuranceType: 'Automóvil' }, records);
    });

    test('Eve: once per event (venue + date)', () => {
        const records = [stored('events')];
        rejects('events', { seatNum: 'C-3' }, records, 'ALREADY_REGISTERED_FOR_EVENT');
        ok('events', { seatNum: 'C-3', venue: 'Teatro Nacional' }, records);
    });

    test('Exch: several exchanges a day, up to dailyLimit per person and currency; not the same one twice', () => {
        const records = [stored('exchanges', { amountToExchange: 1900 })];
        const at = records[0].dateTime;
        ok('exchanges', { amountToExchange: 100, dateTime: `${day(at)} 23:59` }, records);
        rejects('exchanges', { amountToExchange: 100.01, dateTime: `${day(at)} 23:59` }, records, 'DAILY_EXCHANGE_LIMIT_EXCEEDED', 400);
        ok('exchanges', { amountToExchange: 2000, currencyType: 'EUR', dateTime: `${day(at)} 23:59` }, records);
        ok('exchanges', { id: OTHER, amountToExchange: 2000, dateTime: `${day(at)} 23:59` }, records);
        rejects('exchanges', { amountToExchange: 1 }, records, 'EXCHANGE_ALREADY_REGISTERED');
        rejects('exchanges', { amountToExchange: 2000.01, dateTime: `${day(at)} 23:59` }, [], 'DAILY_EXCHANGE_LIMIT_EXCEEDED', 400);
        // editing an exchange does not count itself twice
        expect(build('exchanges', sampleBody('exchanges', { amountToExchange: 2000 }), { previous: records[0], records }).totalAmountToPay).toBe(1031000);
    });

    test('Fli: a passenger books a flight once; a flight number keeps its route that day', () => {
        const records = [stored('flights')];
        rejects('flights', {}, records, 'PASSENGER_ALREADY_BOOKED');
        ok('flights', { id: OTHER }, records);
        rejects('flights', { id: OTHER, destination: 'MIA' }, records, 'FLIGHT_NUMBER_CONFLICT');
        ok('flights', { flightNumber: 'AV-641' }, records);
    });

    test('Inv: a product code keeps its name; not two entries at the same date-time', () => {
        const records = [stored('inventory')];
        rejects('inventory', { productName: 'Mouse', dateTime: `${day(records[0].dateTime)} 00:00` }, records, 'PRODUCT_CODE_CONFLICT');
        rejects('inventory', { id: OTHER, productName: 'TECLADO POSTMAN' }, records, 'ENTRY_ALREADY_REGISTERED');
        ok('inventory', { productName: 'teclado postman', dateTime: `${day(records[0].dateTime)} 00:00` }, records);
    });

    test('Lib: a book is not reserved twice in the same branch for overlapping dates', () => {
        const records = [stored('books')];
        rejects('books', { id: OTHER, reservedBooks: ['Mamita Yunai', 'Don Quijote'] }, records, 'BOOK_ALREADY_RESERVED');
        ok('books', { reservedBooks: ['Mamita Yunai'] }, records);
        ok('books', { reservedBooks: ['Don Quijote'], branch: 'Sede San Carlos' }, records);
    });

    test('Lic: each medical code is used once', () => {
        const records = [stored('licenses')];
        rejects('licenses', {}, records, 'MEDICAL_CODE_DUPLICATE');
        ok('licenses', { medicalCode: 'MED-1000' }, records);
    });

    test('Mark: same name and channel only with dates that do not overlap', () => {
        const records = [stored('campaigns')];
        rejects('campaigns', { id: OTHER, campaignName: 'CAMPAÑA POSTMAN', startDate: '2025-03-31', endDate: '2025-05-01' }, records, 'CAMPAIGN_ALREADY_EXISTS');
        ok('campaigns', { startDate: '2025-04-01', endDate: '2025-05-01' }, records);
        ok('campaigns', { channel: 'Televisión' }, records);
    });

    test('Med, Pha: not two records of the same person at the same date-time', () => {
        rejects('prescriptions', {}, [stored('prescriptions')], 'PRESCRIPTION_ALREADY_REGISTERED');
        ok('prescriptions', { id: OTHER }, [stored('prescriptions')]);
        rejects('pharmacy-stock', {}, [stored('pharmacy-stock')], 'SALE_ALREADY_REGISTERED');
    });

    test('Notif: not two unread notifications with the same title for a person', () => {
        const unread = [stored('notifications')];
        rejects('notifications', {}, unread, 'NOTIFICATION_ALREADY_PENDING');
        ok('notifications', { read: true }, unread);
        ok('notifications', {}, [stored('notifications', { read: true })]);
    });

    test('Pay: one record per employee; Recru: one application per position; Vac: one record per vaccine', () => {
        rejects('payroll', { position: 'Contador' }, [stored('payroll')], 'EMPLOYEE_ALREADY_IN_PAYROLL');
        rejects('recruitment', { status: 'Recibido' }, [stored('recruitment')], 'ALREADY_APPLIED');
        ok('recruitment', { position: 'Desarrollador Android' }, [stored('recruitment')]);
        rejects('vaccinations', {}, [stored('vaccinations')], 'VACCINE_ALREADY_REGISTERED');
        ok('vaccinations', { vaccineName: 'COVID-19' }, [stored('vaccinations')]);
    });

    test('Sin: the same transfer is not registered twice', () => {
        rejects('sinpe-transactions', { amount: 1 }, [stored('sinpe-transactions')], 'TRANSFER_ALREADY_REGISTERED');
    });

    test('Train: a failed course can be repeated, an approved one cannot', () => {
        ok('trainings', {}, [stored('trainings', { grade: 50 })]);
        rejects('trainings', { grade: 50 }, [stored('trainings', { grade: 90 })], 'COURSE_ALREADY_APPROVED');
        ok('trainings', { courseName: 'Bases de Datos con Room' }, [stored('trainings', { grade: 90 })]);
    });

    test('Veh: a vehicle belongs to one person; not two charges at the same date-time', () => {
        const records = [stored('vehicles')];
        rejects('vehicles', {}, records, 'CHARGE_ALREADY_REGISTERED');
        rejects('vehicles', { id: OTHER, chargeDate: `${day(records[0].chargeDate)} 00:00` }, records, 'VEHICLE_OWNER_MISMATCH');
        ok('vehicles', { chargeDate: `${day(records[0].chargeDate)} 00:00` }, records);
    });
});
