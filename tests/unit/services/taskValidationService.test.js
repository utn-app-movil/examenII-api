jest.mock('../../../src/repositories/peopleRepository');
jest.mock('../../../src/repositories/productRepository');
jest.mock('../../../src/repositories/taskRepository');

const validation = require('../../../src/services/validation/taskValidationService');
const peopleRepository = require('../../../src/repositories/peopleRepository');
const productRepository = require('../../../src/repositories/productRepository');
const taskRepository = require('../../../src/repositories/taskRepository');
const { today } = require('../../../src/utils/dateUtils');

const shiftDays = days => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return today(date);
};

const validTask = (overrides = {}) => ({
    title: 'Task',
    description: 'Desc',
    dueDate: '2099-01-01',
    assignedTo: 'Juan Pérez',
    priority: 'HIGH',
    ...overrides
});

beforeEach(() => jest.resetAllMocks());

describe('validateTaskFields', () => {

    test('accepts a valid task', () => {
        expect(() => validation.validateTaskFields(validTask())).not.toThrow();
    });

    test.each([
        ['title', ''],
        ['title', '   '],
        ['title', 5],
        ['description', undefined],
        ['dueDate', undefined],
        ['dueDate', '2025-13-01'],
        ['dueDate', '2025-02-29'],
        ['dueDate', '2025/01/01'],
        ['priority', 'URGENT'],
        ['priority', undefined],
        ['status', 'DONE'],
        ['notes', 123],
        ['parentTaskId', 0],
        ['parentTaskId', '1'],
        ['parentTaskId', 1.5],
        ['productId', -1],
        ['cancellationReason', 42]
    ])('rejects %s = %p', (field, value) => {
        expect(() => validation.validateTaskFields(validTask({ [field]: value })))
            .toThrow(expect.objectContaining({ responseCode: 'VALIDATION_ERROR', statusCode: 400 }));
    });

    test.each([null, [], 'text'])('rejects a non-object body (%p)', body => {
        expect(() => validation.validateTaskFields(body))
            .toThrow(expect.objectContaining({ responseCode: 'VALIDATION_ERROR' }));
    });

    test('accepts nullable fields as null', () => {
        expect(() => validation.validateTaskFields(validTask({
            notes: null, parentTaskId: null, productId: null, cancellationReason: null, status: null
        }))).not.toThrow();
    });

    test('partial mode only checks the fields present', () => {
        expect(() => validation.validateTaskFields({ priority: 'LOW' }, { partial: true })).not.toThrow();
        expect(() => validation.validateTaskFields({ title: '' }, { partial: true }))
            .toThrow(expect.objectContaining({ responseCode: 'VALIDATION_ERROR' }));
    });
});

describe('validatePerson', () => {

    test('passes when the person is in the list', async () => {
        peopleRepository.findAll.mockResolvedValue([{ id: 1, name: 'Juan Pérez' }]);
        await expect(validation.validatePerson('Juan Pérez')).resolves.toBeUndefined();
    });

    test.each([undefined, null, '', '  '])('PERSON_REQUIRED for %p', async value => {
        await expect(validation.validatePerson(value))
            .rejects.toMatchObject({ responseCode: 'PERSON_REQUIRED', statusCode: 400 });
        expect(peopleRepository.findAll).not.toHaveBeenCalled();
    });

    test('PERSON_NOT_FOUND when not in the list', async () => {
        peopleRepository.findAll.mockResolvedValue([{ id: 1, name: 'Juan Pérez' }]);
        await expect(validation.validatePerson('Pedro'))
            .rejects.toMatchObject({ responseCode: 'PERSON_NOT_FOUND', statusCode: 400 });
    });
});

describe('validateProduct', () => {

    test('returns null when no product is given', async () => {
        await expect(validation.validateProduct(null)).resolves.toBeNull();
        await expect(validation.validateProduct(undefined)).resolves.toBeNull();
    });

    test('returns the product when it has stock', async () => {
        const product = { id: 1, nombre: 'Mouse', cantidad: 3 };
        productRepository.findAll.mockResolvedValue([product]);
        await expect(validation.validateProduct(1)).resolves.toBe(product);
    });

    test('PRODUCT_NOT_FOUND', async () => {
        productRepository.findAll.mockResolvedValue([]);
        await expect(validation.validateProduct(9))
            .rejects.toMatchObject({ responseCode: 'PRODUCT_NOT_FOUND' });
    });

    test('PRODUCT_NO_STOCK with the spec message', async () => {
        productRepository.findAll.mockResolvedValue([{ id: 1, nombre: 'Mouse', cantidad: 0 }]);
        await expect(validation.validateProduct(1)).rejects.toMatchObject({
            responseCode: 'PRODUCT_NO_STOCK',
            message: "El producto 'Mouse' no tiene stock disponible (Stock: 0)."
        });
    });
});

describe('validateParentTask', () => {

    test('no parent is valid', async () => {
        await expect(validation.validateParentTask(null)).resolves.toBeUndefined();
    });

    test.each(['PENDING', 'IN_PROGRESS'])('parent in %s is valid', async status => {
        await expect(validation.validateParentTask(1, null, [{ id: 1, status }])).resolves.toBeUndefined();
    });

    test.each(['COMPLETED', 'CANCELLED'])('parent in %s is rejected', async status => {
        await expect(validation.validateParentTask(1, null, [{ id: 1, status }]))
            .rejects.toMatchObject({ responseCode: 'INVALID_PARENT_TASK' });
    });

    test('missing parent is rejected (reads repository when no snapshot given)', async () => {
        taskRepository.findAll.mockResolvedValue([]);
        await expect(validation.validateParentTask(99))
            .rejects.toMatchObject({ responseCode: 'INVALID_PARENT_TASK' });
        expect(taskRepository.findAll).toHaveBeenCalled();
    });

    test('a task cannot be its own parent', async () => {
        await expect(validation.validateParentTask(3, 3, [{ id: 3, status: 'PENDING' }]))
            .rejects.toMatchObject({ responseCode: 'INVALID_PARENT_TASK' });
    });
});

describe('validateTaskHierarchy', () => {

    test('detects a cycle', async () => {
        const tasks = [
            { id: 1, parentTaskId: null },
            { id: 2, parentTaskId: 1 },
            { id: 3, parentTaskId: 2 }
        ];
        await expect(validation.validateTaskHierarchy(1, 3, tasks))
            .rejects.toMatchObject({ responseCode: 'INVALID_PARENT_TASK' });
    });

    test('accepts a valid chain', async () => {
        const tasks = [{ id: 1, parentTaskId: null }, { id: 2, parentTaskId: 1 }];
        await expect(validation.validateTaskHierarchy(3, 2, tasks)).resolves.toBeUndefined();
    });

    test('terminates on corrupted data that already contains a loop', async () => {
        const tasks = [{ id: 1, parentTaskId: 2 }, { id: 2, parentTaskId: 1 }];
        await expect(validation.validateTaskHierarchy(5, 1, tasks)).resolves.toBeUndefined();
    });
});

describe('validateMutable', () => {

    test.each(['PENDING', 'IN_PROGRESS'])('%s is mutable', status => {
        expect(() => validation.validateMutable({ status })).not.toThrow();
    });

    test('COMPLETED cannot be modified (data null)', () => {
        expect(() => validation.validateMutable({ status: 'COMPLETED' }, 'modificar')).toThrow(
            expect.objectContaining({
                responseCode: 'TASK_IMMUTABLE',
                statusCode: 409,
                data: null,
                message: 'Una tarea completada o cancelada no se puede modificar.'
            })
        );
    });

    test('CANCELLED cannot be deleted (data false)', () => {
        expect(() => validation.validateMutable({ status: 'CANCELLED' }, 'eliminar')).toThrow(
            expect.objectContaining({
                responseCode: 'TASK_IMMUTABLE',
                data: false,
                message: 'Una tarea completada o cancelada no se puede eliminar.'
            })
        );
    });
});

describe('validateStatusTransition', () => {

    test.each([
        ['PENDING', 'PENDING'],
        ['PENDING', 'IN_PROGRESS'],
        ['PENDING', 'CANCELLED'],
        ['IN_PROGRESS', 'COMPLETED'],
        ['IN_PROGRESS', 'CANCELLED']
    ])('%s -> %s is allowed', (from, to) => {
        expect(() => validation.validateStatusTransition(from, to)).not.toThrow();
    });

    test.each([
        ['PENDING', 'COMPLETED', 'INVALID_STATE_TRANSITION', 400],
        ['IN_PROGRESS', 'PENDING', 'INVALID_STATE_TRANSITION', 400],
        ['COMPLETED', 'PENDING', 'TASK_IMMUTABLE', 409],
        ['COMPLETED', 'CANCELLED', 'TASK_IMMUTABLE', 409],
        ['CANCELLED', 'IN_PROGRESS', 'TASK_IMMUTABLE', 409],
        ['UNKNOWN', 'PENDING', 'INVALID_STATE', 400]
    ])('%s -> %s fails with %s', (from, to, code, http) => {
        expect(() => validation.validateStatusTransition(from, to))
            .toThrow(expect.objectContaining({ responseCode: code, statusCode: http }));
    });

    test('IN_PROGRESS -> PENDING uses the spec message', () => {
        expect(() => validation.validateStatusTransition('IN_PROGRESS', 'PENDING'))
            .toThrow('Una tarea en progreso no puede moverse a estado Pendiente.');
    });
});

describe('validateNoOpenSubtasks', () => {

    const tasks = [
        { id: 1, status: 'IN_PROGRESS', parentTaskId: null },
        { id: 2, status: 'PENDING', parentTaskId: 1 },
        { id: 3, status: 'COMPLETED', parentTaskId: 1 }
    ];

    test.each(['COMPLETED', 'CANCELLED'])('closing to %s with open subtasks fails', status => {
        expect(() => validation.validateNoOpenSubtasks(1, status, tasks)).toThrow(
            expect.objectContaining({ responseCode: 'TASK_HAS_OPEN_SUBTASKS', statusCode: 409 })
        );
    });

    test('moving to IN_PROGRESS ignores subtasks', () => {
        expect(() => validation.validateNoOpenSubtasks(1, 'IN_PROGRESS', tasks)).not.toThrow();
    });

    test('closing is allowed when all subtasks are closed', () => {
        const closed = tasks.map(t => (t.id === 2 ? { ...t, status: 'CANCELLED' } : t));
        expect(() => validation.validateNoOpenSubtasks(1, 'COMPLETED', closed)).not.toThrow();
    });
});

describe('validateDueDateForInProgress', () => {

    test.each([
        ['today', 0],
        ['tomorrow', 1]
    ])('%s is allowed', (_, days) => {
        expect(() => validation.validateDueDateForInProgress(shiftDays(days))).not.toThrow();
    });

    test.each([
        ['yesterday', shiftDays(-1)],
        ['an invalid date', 'not-a-date']
    ])('%s fails with EXPIRED_DUE_DATE', (_, value) => {
        expect(() => validation.validateDueDateForInProgress(value))
            .toThrow(expect.objectContaining({ responseCode: 'EXPIRED_DUE_DATE', statusCode: 400 }));
    });
});

describe('validateCancellationReason', () => {

    test('accepts a reason', () => {
        expect(() => validation.validateCancellationReason('Sin presupuesto')).not.toThrow();
    });

    test.each([undefined, null, '', '   '])('rejects %p', value => {
        expect(() => validation.validateCancellationReason(value)).toThrow(
            expect.objectContaining({
                responseCode: 'MISSING_CANCELLATION_REASON',
                message: 'Debe indicar la razón de cancelación.'
            })
        );
    });
});
