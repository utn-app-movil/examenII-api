/**
 * Business rules and calculations of each module, tested directly on
 * CrudService.build (no HTTP, no files).
 */
const modules = require('../../../src/modules');
const CrudService = require('../../../src/services/crudService');
const { today, addMonths, nowDateTime, currentYear } = require('../../../src/utils/dateUtils');

const service = key => new CrudService(modules.find(m => m.key === key));
const build = (key, body, { previous = null, records = [] } = {}) => service(key).build(body, previous, records);
const fails = (key, body, code, status = 400, opts) =>
    expect(() => build(key, body, opts)).toThrow(expect.objectContaining({ responseCode: code, statusCode: status }));

const shift = days => { const d = new Date(); d.setDate(d.getDate() + days); return d; };
const future = nowDateTime(shift(10));
const past = nowDateTime(shift(-10));

describe('1. appointments', () => {
    const body = { name: 'Ana', doctorName: 'dra. ana lopez', specialty: 'PEDIATRIA', appointmentDateTime: future };

    test('stores catalog names with their official spelling', () => {
        expect(build('appointments', body)).toMatchObject({ doctorName: 'Dra. Ana López', specialty: 'Pediatría' });
    });

    test('date must be after now on create, but an unchanged past date can be edited', () => {
        fails('appointments', { ...body, appointmentDateTime: nowDateTime() }, 'APPOINTMENT_DATE_NOT_FUTURE');
        const previous = { id: 'APP-1', ...body, appointmentDateTime: past };
        expect(build('appointments', { ...body, appointmentDateTime: past, name: 'Ana B' }, { previous, records: [previous] }).name).toBe('Ana B');
    });

    test('duplicate patient + time slot -> 409', () => {
        fails('appointments', body, 'APPOINTMENT_DUPLICATE', 409, { records: [{ id: 'APP-1', ...body, name: 'ANA' }] });
    });
});

describe('2. bids', () => {
    const body = { name: 'M', articleCode: 'art-001', bidAmount: 50, bidDateTime: past };
    const existing = amount => ({ id: 'BID-1', name: 'X', articleCode: 'ART-001', bidAmount: amount, awarded: false, bidDateTime: past });

    test('first bid must reach the base price', () => {
        expect(build('bids', body).articleCode).toBe('ART-001');
        fails('bids', { ...body, bidAmount: 49.99 }, 'BID_BELOW_BASE_PRICE');
    });

    test('later bids must exceed the max by the minimum increment (5)', () => {
        const records = [existing(100), existing(80)];
        fails('bids', { ...body, bidAmount: 100 }, 'BID_AMOUNT_TOO_LOW', 400, { records });
        fails('bids', { ...body, bidAmount: 104.99 }, 'BID_AMOUNT_TOO_LOW', 400, { records });
        expect(build('bids', { ...body, bidAmount: 105 }, { records }).bidAmount).toBe(105);
    });

    test('bids on other articles do not count', () => {
        expect(build('bids', body, { records: [{ ...existing(999), articleCode: 'ART-002' }] }).bidAmount).toBe(50);
    });

    test('date can be now but not in the future', () => {
        expect(build('bids', { ...body, bidDateTime: nowDateTime() }).bidDateTime).toBe(nowDateTime());
        fails('bids', { ...body, bidDateTime: future }, 'BID_DATE_IN_FUTURE');
    });

    test('editing a bid without changing the amount skips the amount rule', () => {
        const previous = existing(60);
        const records = [previous, existing(200)];
        expect(build('bids', { ...previous, description: 'nota' }, { previous, records }).description).toBe('nota');
    });

    test('only one awarded bid per article', () => {
        fails('bids', { ...body, bidAmount: 500, awarded: true }, 'ARTICLE_ALREADY_AWARDED', 409, { records: [{ ...existing(100), awarded: true }] });
    });
});

describe('3. clients', () => {
    const body = { companyName: 'X', corporateId: '3101000001', province: 'alajuela', canton: 'san carlos', district: 'la fortuna', services: ['soporte', 'Soporte', 'mantenimiento'] };

    test('canonical territory names and de-duplicated services', () => {
        expect(build('clients', body)).toMatchObject({ province: 'Alajuela', canton: 'San Carlos', district: 'La Fortuna', services: ['Soporte', 'Mantenimiento'] });
    });

    test('same district name in another canton is rejected', () => {
        fails('clients', { ...body, district: 'San Rafael' }, 'DISTRICT_NOT_FOUND');
    });

    test.each(['310100000', '31010000011', 'ABCDEFGHIJ'])('corporateId %s -> VALIDATION_ERROR', corporateId => {
        fails('clients', { ...body, corporateId }, 'VALIDATION_ERROR');
    });
});

describe('4. dashboard', () => {
    const body = { name: 'Laura', contributionsTotal: 10, month: 1, year: currentYear() };

    test('active fiscal year is the current year', () => {
        const catalog = service('dashboard').catalog();
        expect(catalog.fiscalYears.find(y => y.active).year).toBe(currentYear());
        fails('dashboard', { ...body, year: currentYear() - 1 }, 'FISCAL_YEAR_NOT_ACTIVE');
    });

    test('contributionType is optional', () => {
        expect(build('dashboard', body).contributionType).toBeNull();
    });

    test('same person can contribute in another month', () => {
        const records = [{ id: 'DASH-1', ...body }];
        expect(build('dashboard', { ...body, month: 2 }, { records }).month).toBe(2);
        fails('dashboard', body, 'CONTRIBUTION_DUPLICATE', 409, { records });
    });
});

describe('5. lab-tests', () => {
    test.each([[6.5, true], [8.5, true], [6.49, false], [8.500001, false]])('PH %p -> approved %p (inclusive range)', (resultValue, approved) => {
        expect(build('lab-tests', { testName: 'Prueba de PH', sampleCode: 'S', resultValue }).approved).toBe(approved);
    });

    test('client cannot force approved', () => {
        expect(build('lab-tests', { testName: 'Glucosa en sangre', sampleCode: 'S', resultValue: 200, approved: true }).approved).toBe(false);
    });
});

describe('6. events', () => {
    const body = { eventName: 'E', location: 'teatro nacional', province: 'San José', canton: 'san jose central', district: 'catedral', capacity: 1100, eventDate: future };

    test('capacity equal to the venue maximum is allowed', () => {
        expect(build('events', body)).toMatchObject({ location: 'Teatro Nacional', canton: 'San José Central', district: 'Catedral', capacity: 1100 });
        fails('events', { ...body, capacity: 1101 }, 'CAPACITY_EXCEEDED');
    });

    test('canton and district are required and must belong to the province / canton', () => {
        fails('events', { ...body, canton: 'Escazú', district: 'Carmen' }, 'DISTRICT_NOT_FOUND');
        fails('events', { ...body, canton: 'Alajuela Central' }, 'CANTON_NOT_FOUND');
        fails('events', { ...body, district: undefined }, 'VALIDATION_ERROR');
    });
});

describe('7. exchanges', () => {
    test.each([
        ['CRC', 'USD', 51550, 515.5, 100],
        ['USD', 'CRC', 100, 515.5, 51550],
        ['crc', 'usd', 1000, 515.5, 1.94],
        ['EUR', 'CRC', 10, 560.25, 5602.5],
        ['USD', 'EUR', 100, 0.920125, 92.01]
    ])('%s -> %s %p: rate %p, converted %p', (originCurrency, targetCurrency, amountOriginal, exchangeRate, amountConverted) => {
        expect(build('exchanges', { originCurrency, targetCurrency, amountOriginal }))
            .toMatchObject({ exchangeRate, amountConverted });
    });
});

describe('8. flights', () => {
    test('without aircraftModel seatsAvailable is kept as sent', () => {
        expect(build('flights', { flightNumber: 'av640', origin: 'LIR', destination: 'MIA', totalPassengers: 10, seatsAvailable: 5 }))
            .toMatchObject({ flightNumber: 'AV640', origin: 'Liberia (LIR)', aircraftModel: null, seatsAvailable: 5 });
    });

    test('with aircraftModel seatsAvailable is calculated', () => {
        expect(build('flights', { flightNumber: 'CM-100', origin: 'SJO', destination: 'PTY', aircraftModel: 'Embraer E190', totalPassengers: 99, seatsAvailable: 50 }).seatsAvailable).toBe(1);
    });
});

describe('9. inventory', () => {
    test.each([[10, 10, true], [9, 10, true], [11, 10, false]])('stock %i / min %i -> alert %p', (currentStock, minStock, alert) => {
        expect(build('inventory', { barcode: '12345678', productName: 'P', category: 'Oficina', currentStock, minStock }).lowStockAlert).toBe(alert);
    });
});

describe('10. books', () => {
    const body = { title: 'T', author: 'A', genre: 'Novela', isbn: '0-306-40615-2', pages: 1, publishYear: currentYear() };

    test('current year allowed, next year not; genre is required', () => {
        expect(build('books', body).loanDays).toBe(15);
        fails('books', { ...body, genre: undefined }, 'VALIDATION_ERROR');
        fails('books', { ...body, publishYear: currentYear() + 1 }, 'VALIDATION_ERROR');
    });

    test('loanDays by genre', () => {
        expect(build('books', { ...body, genre: 'infantil' })).toMatchObject({ genre: 'Infantil', loanDays: 7 });
    });

    test.each(['978-0307474728', '9780307474728', '0-306-40615-2', '030640615X'])('valid isbn %s', isbn => {
        expect(build('books', { ...body, isbn }).isbn).toBe(isbn);
    });

    test.each(['123', '978-030747472', 'abcdefghij'])('invalid isbn %s', isbn => {
        fails('books', { ...body, isbn }, 'VALIDATION_ERROR');
    });
});

describe('11. licenses', () => {
    test('expiration = issue + validity years of the type', () => {
        expect(build('licenses', { idCard: '101110111', licenseType: 'd1', issueDate: '2024-02-29' }))
            .toMatchObject({ licenseType: 'D1', expirationDate: '2029-02-28' });
    });

    test('issued today is allowed', () => {
        expect(build('licenses', { idCard: '101110111', licenseType: 'A1', issueDate: today() }).issueDate).toBe(today());
    });
});

describe('12. campaigns', () => {
    const body = { campaignName: 'C', channel: 'Correo electrónico', budget: 2000 };

    test('budget equal to the channel limit is allowed; actualExpense defaults to 0', () => {
        expect(build('campaigns', body)).toMatchObject({ actualExpense: 0, active: true, startDate: null });
        fails('campaigns', { ...body, budget: 2000.01 }, 'BUDGET_EXCEEDS_CHANNEL_LIMIT');
    });

    test('same start and end date is not a valid range', () => {
        fails('campaigns', { ...body, startDate: '2025-01-01', endDate: '2025-01-01' }, 'INVALID_DATE_RANGE');
    });
});

describe('13. prescriptions', () => {
    test('defaults from the drug and doses per day', () => {
        expect(build('prescriptions', { patientName: 'P', medication: 'ibuprofeno 400mg', intervalHours: 7 }))
            .toMatchObject({ medication: 'Ibuprofeno 400mg', administrationRoute: 'Oral', requiresPrescription: false, dosesPerDay: 3.43 });
    });

    test('explicit route and requiresPrescription win', () => {
        expect(build('prescriptions', { patientName: 'P', medication: 'Ibuprofeno 400mg', intervalHours: 12, administrationRoute: 'topica', requiresPrescription: true }))
            .toMatchObject({ administrationRoute: 'Tópica', requiresPrescription: true, dosesPerDay: 2 });
    });
});

describe('14. notifications', () => {
    test('message of exactly 10 characters is allowed; createdAt kept on update', () => {
        const created = build('notifications', { title: 'T', message: '1234567890', priority: 'critica' });
        expect(created).toMatchObject({ priority: 'Crítica', read: false });
        const previous = { id: 'NTF-1', ...created, createdAt: '2025-01-01 08:00' };
        expect(build('notifications', { ...created, read: true }, { previous, records: [previous] }).createdAt).toBe('2025-01-01 08:00');
        fails('notifications', { title: 'T', message: '123456789', priority: 'Baja' }, 'VALIDATION_ERROR');
    });
});

describe('15. payroll', () => {
    test('only active legal deductions (CCSS 10.67%) and overtime rate of the position', () => {
        expect(build('payroll', { employeeName: 'E', position: 'Contador', grossSalary: 800000, extraHours: 2.5 }))
            .toMatchObject({ deductions: 85360, netSalary: 732140 });
    });

    test('extraHours defaults to 0', () => {
        expect(build('payroll', { employeeName: 'E', position: 'Contador', grossSalary: 100 })).toMatchObject({ extraHours: 0, deductions: 10.67, netSalary: 89.33 });
    });
});

describe('16. insurance-payments', () => {
    test('insurer accepted by name, stored as code', () => {
        expect(build('insurance-payments', { policyNumber: 'p-1', insuredName: 'I', insurer: 'mapfre seguros costa rica', premium: 12000, coverage: 1500000 }))
            .toMatchObject({ policyNumber: 'P-1', insurer: 'MAPFRE' });
    });

    test('premium equal to coverage is rejected', () => {
        fails('insurance-payments', { policyNumber: 'P', insuredName: 'I', insurer: 'INS', premium: 1000000, coverage: 1000000 }, 'PREMIUM_NOT_LESS_THAN_COVERAGE');
    });
});

describe('17. pharmacy-stock', () => {
    const body = { drugName: 'D', batchNumber: 'b1', storageCondition: 'refrigerado', storageTemp: 2, expirationDate: addMonths(today(), 1) };

    test.each([[2, true], [8, true], [1.9, false], [8.1, false]])('Refrigerado %p °C allowed: %p', (storageTemp, ok) => {
        if (ok) expect(build('pharmacy-stock', { ...body, storageTemp }).expired).toBe(false);
        else fails('pharmacy-stock', { ...body, storageTemp }, 'TEMPERATURE_OUT_OF_RANGE');
    });

    test('Ambiente / Congelado ranges', () => {
        expect(build('pharmacy-stock', { ...body, storageCondition: 'Ambiente', storageTemp: 25 }).storageCondition).toBe('Ambiente');
        fails('pharmacy-stock', { ...body, storageCondition: 'Congelado', storageTemp: 0 }, 'TEMPERATURE_OUT_OF_RANGE');
    });

    test('expiring today is not allowed', () => {
        fails('pharmacy-stock', { ...body, expirationDate: today() }, 'EXPIRATION_DATE_NOT_FUTURE');
    });

    test('present() recalculates expired on every read', () => {
        const def = modules.find(m => m.key === 'pharmacy-stock');
        expect(def.present({ expirationDate: '2000-01-01', expired: false }).expired).toBe(true);
        expect(def.present({ expirationDate: '2999-01-01', expired: true }).expired).toBe(false);
    });
});

describe('18. products', () => {
    test.each([[13, 3390], [4, 3120], [2, 3060], [1, 3030], [0, 3000]])('IVA %p%% -> %p', (taxRate, finalPrice) => {
        expect(build('products', { productCode: '12345678', name: 'P', price: 3000, taxRate }).finalPrice).toBe(finalPrice);
    });

    test('rounds to 2 decimals', () => {
        expect(build('products', { productCode: '12345678', name: 'P', price: 9.99, taxRate: 13 }).finalPrice).toBe(11.29);
    });
});

describe('19. recruitment', () => {
    const body = { applicantName: 'K', email: 'K@Mail.COM', position: 'gerente de ti', expYears: 0 };

    test('email stored lowercase, status defaults to Recibido', () => {
        expect(build('recruitment', body)).toMatchObject({ email: 'k@mail.com', position: 'Gerente de TI', status: 'Recibido', academicDegree: null });
    });

    test('degree comparison by level', () => {
        expect(build('recruitment', { ...body, academicDegree: 'Doctorado' }).academicDegree).toBe('Doctorado');
        fails('recruitment', { ...body, academicDegree: 'Licenciatura' }, 'DEGREE_BELOW_REQUIRED');
    });

    test.each(['a@b', 'ab.c', 'a b@c.d', '@c.d'])('invalid email %s', email => {
        fails('recruitment', { ...body, email }, 'VALIDATION_ERROR');
    });
});

describe('20. recycling', () => {
    test.each([['Vidrio', 3, 15], ['carton', 2.25, 18], ['Papel', 0.333, 2]])('%s %p kg -> %p points', (materialType, weightKg, points) => {
        expect(build('recycling', { centerName: 'C', materialType, weightKg }).pointsEarned).toBe(points);
    });
});

describe('21. rentals', () => {
    const body = { tenantName: 'T', province: 'limon', canton: 'limon', district: 'rio blanco', propertyCode: 'loc-701', monthlyRent: 100000, deposit: 50000, startDate: '2030-01-01', endDate: '2030-01-31' };

    test('deposit exactly 50% is allowed; totalDays calculated', () => {
        expect(build('rentals', body)).toMatchObject({ province: 'Limón', canton: 'Limón', district: 'Río Blanco', propertyCode: 'LOC-701', totalDays: 30 });
        fails('rentals', { ...body, deposit: 49999.99 }, 'DEPOSIT_BELOW_MINIMUM');
    });

    test('contracts back to back do not overlap', () => {
        const records = [{ id: 'RNT-1', ...body, province: 'Limón', propertyCode: 'LOC-701' }];
        expect(build('rentals', { ...body, startDate: '2030-01-31', endDate: '2030-03-01' }, { records }).totalDays).toBe(29);
        fails('rentals', { ...body, startDate: '2030-01-30', endDate: '2030-03-01' }, 'PROPERTY_ALREADY_RENTED', 409, { records });
    });
});

describe('22. shipments', () => {
    test.each([['San José', 'Escazú', 'Escazú Centro', 1, 2400], ['Limón', 'Pococí', 'Guápiles', 0.5, 3275]])('%s: %p kg -> %p', (province, canton, district, weightKg, cost) => {
        expect(build('shipments', { trackingNumber: 't', recipient: 'R', province, canton, district, weightKg }))
            .toMatchObject({ trackingNumber: 'T', shippingCost: cost, status: 'Pendiente' });
    });
});

describe('23. sinpe-transactions', () => {
    const body = { originPhone: '88881111', recipientPhone: '87654321', recipientName: 'M', bankName: 'BAC Credomatic', amount: 40000 };
    const todayAt = time => `${today()} ${time}`;
    const sent = (amount, dateTime, originPhone = '88881111') => ({ id: `SIN-${amount}`, ...body, originPhone, amount, sinpeDateTime: dateTime });

    test('sinpeDateTime is now; bankName accepted by name or code and stored as the name', () => {
        expect(build('sinpe-transactions', { ...body, bankName: 'bac credomatic' })).toMatchObject({ bankName: 'BAC Credomatic', sinpeDateTime: expect.stringMatching(new RegExp(`^${today()} `)) });
        expect(build('sinpe-transactions', { ...body, bankName: 'bncr' }).bankName).toBe('Banco Nacional de Costa Rica');
        fails('sinpe-transactions', { ...body, bankName: undefined }, 'VALIDATION_ERROR');
    });

    test('daily limit counts only today and the same origin phone', () => {
        const records = [sent(60000, todayAt('00:01')), sent(90000, '2000-01-01 10:00'), sent(90000, todayAt('00:02'), '80000000')];
        expect(build('sinpe-transactions', body, { records }).amount).toBe(40000);
        fails('sinpe-transactions', { ...body, amount: 40000.01 }, 'DAILY_LIMIT_EXCEEDED', 400, { records });
    });

    test('a single transfer above the limit is rejected', () => {
        fails('sinpe-transactions', { ...body, amount: 100000.01 }, 'DAILY_LIMIT_EXCEEDED');
    });

    test('editing keeps the original date and counts that day', () => {
        const previous = sent(10000, '2025-03-29 11:20');
        const records = [previous, sent(80000, '2025-03-29 12:00')];
        expect(build('sinpe-transactions', { ...body, amount: 20000 }, { previous, records }).sinpeDateTime).toBe('2025-03-29 11:20');
        fails('sinpe-transactions', { ...body, amount: 20001 }, 'DAILY_LIMIT_EXCEEDED', 400, { previous, records });
    });
});

describe('24. trainings', () => {
    test.each([[70, true], [69.99, false], [100, true], [0, false]])('grade %p -> approved %p', (grade, approved) => {
        expect(build('trainings', { courseName: 'inglés técnico', instructor: 'I', hours: 1, grade })).toMatchObject({ courseName: 'Inglés Técnico', approved });
    });
});

describe('25. vaccinations', () => {
    const body = { patientName: 'E', vaccineName: 'covid-19', appliedDoses: 2 };

    test('totalDoses and nextDoseDate = today + booster months', () => {
        expect(build('vaccinations', body)).toMatchObject({ vaccineName: 'COVID-19', totalDoses: 2, nextDoseDate: addMonths(today(), 6) });
        fails('vaccinations', { ...body, appliedDoses: 3 }, 'DOSES_EXCEED_TOTAL');
    });

    test('nextDoseDate is kept when appliedDoses does not change', () => {
        const previous = { id: 'VAC-1', patientName: 'E', vaccineName: 'COVID-19', appliedDoses: 1, totalDoses: 2, nextDoseDate: '2025-01-01' };
        expect(build('vaccinations', { ...previous, patientName: 'E' }, { previous, records: [previous] }).nextDoseDate).toBe('2025-01-01');
        expect(build('vaccinations', { ...previous, appliedDoses: 2 }, { previous, records: [previous] }).nextDoseDate).toBe(addMonths(today(), 6));
    });
});

describe('26. vehicles', () => {
    test.each(['123456', 'AB-123', 'ABC-123456', 'cl-154920'])('valid plate %s', licensePlate => {
        expect(build('vehicles', { licensePlate, brand: 'Kia', fuelType: 'Gasolina', passengerCapacity: 1 }).licensePlate).toBe(licensePlate.toUpperCase());
    });

    test.each(['12345', '1234567', 'A-123', 'ABCD-123', 'AB-12', 'AB-1234567', 'AB123'])('invalid plate %s', licensePlate => {
        fails('vehicles', { licensePlate, brand: 'Kia', fuelType: 'Gasolina', passengerCapacity: 1 }, 'VALIDATION_ERROR');
    });
});

describe('27. water-readings', () => {
    const body = { meterNumber: 'm-1', province: 'San José', canton: 'Escazú', district: 'San Rafael', sector: 'sector este - san jose', previousReading: 100, currentReading: 100 };

    test('equal readings -> zero consumption', () => {
        expect(build('water-readings', body)).toMatchObject({ meterNumber: 'M-1', sector: 'Sector Este - San José', consumptionM3: 0, estimatedCost: 0 });
    });

    test('decimal readings, rate of the province', () => {
        expect(build('water-readings', { ...body, currentReading: 112.5 })).toMatchObject({ consumptionM3: 12.5, estimatedCost: 6875 });
    });
});
