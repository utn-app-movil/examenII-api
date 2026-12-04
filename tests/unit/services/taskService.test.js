/**
 * TaskService with the real validation rules; only the repositories
 * (file storage) are mocked.
 */
jest.mock('../../../src/repositories/taskRepository');
jest.mock('../../../src/repositories/peopleRepository');
jest.mock('../../../src/repositories/productRepository');

const taskRepository = require('../../../src/repositories/taskRepository');
const peopleRepository = require('../../../src/repositories/peopleRepository');
const productRepository = require('../../../src/repositories/productRepository');
const taskService = require('../../../src/services/taskService');
const { today } = require('../../../src/utils/dateUtils');

const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

let store;

const task = (overrides = {}) => ({
    id: 1,
    title: 'Task',
    description: 'Desc',
    dueDate: '2099-01-01',
    creationDate: '2026-01-01',
    status: 'PENDING',
    assignedTo: 'Juan Pérez',
    priority: 'HIGH',
    notes: '',
    parentTaskId: null,
    cancellationReason: null,
    statusChangeDateTime: '2026-01-01T08:00:00',
    productId: null,
    productNombre: null,
    statusHistory: [{ status: 'PENDING', dateTime: '2026-01-01T08:00:00' }],
    ...overrides
});

const newTask = (overrides = {}) => ({
    title: 'Task',
    description: 'Desc',
    dueDate: '2099-01-01',
    assignedTo: 'Juan Pérez',
    priority: 'HIGH',
    ...overrides
});

beforeEach(() => {
    jest.resetAllMocks();
    store = [];

    taskRepository.findAll.mockImplementation(async () => store);
    taskRepository.findById.mockImplementation(async id => store.find(t => t.id === Number(id)) || null);
    taskRepository.transaction.mockImplementation(async cb => cb(store, {}));
    taskRepository.nextId.mockImplementation(async tasks => Math.max(0, ...tasks.map(t => t.id)) + 1);

    peopleRepository.findAll.mockResolvedValue([
        { id: 1, name: 'Juan Pérez' },
        { id: 2, name: 'María Gómez' }
    ]);
    productRepository.findAll.mockResolvedValue([
        { id: 1, nombre: 'Mouse', cantidad: 5 },
        { id: 2, nombre: 'Teclado', cantidad: 0 }
    ]);
});

describe('getAllTasks', () => {

    beforeEach(() => {
        store.push(
            task({ id: 1 }),
            task({ id: 2, status: 'IN_PROGRESS', parentTaskId: 1 }),
            task({ id: 3, status: 'COMPLETED' })
        );
    });

    test('returns all tasks without filters', async () => {
        expect(await taskService.getAllTasks()).toHaveLength(3);
    });

    test('filters by status', async () => {
        const result = await taskService.getAllTasks('IN_PROGRESS');
        expect(result.map(t => t.id)).toEqual([2]);
    });

    test('filters by parentTaskId (string from the query)', async () => {
        const result = await taskService.getAllTasks(undefined, '1');
        expect(result.map(t => t.id)).toEqual([2]);
    });

    test('rejects an unknown status', async () => {
        await expect(taskService.getAllTasks('DONE'))
            .rejects.toMatchObject({ responseCode: 'INVALID_STATUS', statusCode: 400 });
    });

    test('rejects an invalid parentTaskId', async () => {
        await expect(taskService.getAllTasks(null, 'abc'))
            .rejects.toMatchObject({ responseCode: 'VALIDATION_ERROR' });
    });
});

describe('getTaskById', () => {

    test('returns the task', async () => {
        store.push(task());
        expect((await taskService.getTaskById('1')).id).toBe(1);
    });

    test.each(['999', 'abc', '0', '-1'])('TASK_NOT_FOUND for id %p', async id => {
        await expect(taskService.getTaskById(id))
            .rejects.toMatchObject({ responseCode: 'TASK_NOT_FOUND', statusCode: 404 });
    });
});

describe('createTask', () => {

    test('creates a PENDING task with server-controlled fields', async () => {
        const result = await taskService.createTask(newTask({
            id: 99,
            status: 'COMPLETED',
            creationDate: '2000-01-01',
            statusChangeDateTime: '2000-01-01T00:00:00',
            cancellationReason: 'x',
            productNombre: 'fake',
            title: '  Trimmed  '
        }));

        expect(result).toMatchObject({
            id: 1,
            title: 'Trimmed',
            status: 'PENDING',
            creationDate: today(),
            cancellationReason: null,
            notes: '',
            parentTaskId: null,
            productId: null,
            productNombre: null
        });
        expect(result.statusChangeDateTime).toMatch(DATETIME);
        expect(result.statusHistory).toEqual([{ status: 'PENDING', dateTime: result.statusChangeDateTime }]);
        expect(store).toHaveLength(1);
    });

    test('ids come from the repository sequence', async () => {
        store.push(task({ id: 7 }));
        expect((await taskService.createTask(newTask())).id).toBe(8);
    });

    test('fills productNombre from the product', async () => {
        const result = await taskService.createTask(newTask({ productId: 1 }));
        expect(result).toMatchObject({ productId: 1, productNombre: 'Mouse' });
    });

    test('creates a subtask of an open parent', async () => {
        store.push(task({ id: 1, status: 'IN_PROGRESS' }));
        const result = await taskService.createTask(newTask({ parentTaskId: 1 }));
        expect(result.parentTaskId).toBe(1);
    });

    test.each([
        ['invalid fields', newTask({ priority: 'X' }), 'VALIDATION_ERROR'],
        ['unknown person', newTask({ assignedTo: 'Pedro' }), 'PERSON_NOT_FOUND'],
        ['product without stock', newTask({ productId: 2 }), 'PRODUCT_NO_STOCK'],
        ['missing parent', newTask({ parentTaskId: 50 }), 'INVALID_PARENT_TASK']
    ])('rejects %s and stores nothing', async (_, body, code) => {
        await expect(taskService.createTask(body)).rejects.toMatchObject({ responseCode: code });
        expect(store).toHaveLength(0);
    });
});

describe('updateTask', () => {

    test('TASK_NOT_FOUND for a missing or invalid id', async () => {
        await expect(taskService.updateTask(5, { title: 'x' })).rejects.toMatchObject({ responseCode: 'TASK_NOT_FOUND' });
        await expect(taskService.updateTask('abc', { title: 'x' })).rejects.toMatchObject({ responseCode: 'TASK_NOT_FOUND' });
    });

    test.each(['COMPLETED', 'CANCELLED'])('a %s task is immutable', async status => {
        store.push(task({ status }));
        await expect(taskService.updateTask(1, { title: 'x' }))
            .rejects.toMatchObject({ responseCode: 'TASK_IMMUTABLE', statusCode: 409 });
    });

    test('edits fields without touching the status timestamp', async () => {
        store.push(task());
        const result = await taskService.updateTask(1, {
            title: ' Nuevo ',
            priority: 'LOW',
            notes: null,
            id: 77,
            creationDate: '1999-01-01',
            statusChangeDateTime: '1999-01-01T00:00:00'
        });

        expect(result).toMatchObject({
            id: 1,
            title: 'Nuevo',
            priority: 'LOW',
            notes: '',
            creationDate: '2026-01-01',
            statusChangeDateTime: '2026-01-01T08:00:00'
        });
        expect(result.statusHistory).toHaveLength(1);
    });

    test('a status change stores the date/time and appends to the history', async () => {
        store.push(task());
        const result = await taskService.updateTask(1, { status: 'IN_PROGRESS' });

        expect(result.status).toBe('IN_PROGRESS');
        expect(result.statusChangeDateTime).toMatch(DATETIME);
        expect(result.statusChangeDateTime).not.toBe('2026-01-01T08:00:00');
        expect(result.statusHistory.map(h => h.status)).toEqual(['PENDING', 'IN_PROGRESS']);
        expect(store[0].status).toBe('IN_PROGRESS');
    });

    test('rejects IN_PROGRESS -> PENDING', async () => {
        store.push(task({ status: 'IN_PROGRESS' }));
        await expect(taskService.updateTask(1, { status: 'PENDING' }))
            .rejects.toMatchObject({ responseCode: 'INVALID_STATE_TRANSITION' });
    });

    test('rejects IN_PROGRESS when the due date has passed', async () => {
        store.push(task({ dueDate: '2000-01-01' }));
        await expect(taskService.updateTask(1, { status: 'IN_PROGRESS' }))
            .rejects.toMatchObject({ responseCode: 'EXPIRED_DUE_DATE' });
    });

    test('cancel requires a reason, which is stored trimmed', async () => {
        store.push(task());
        await expect(taskService.updateTask(1, { status: 'CANCELLED' }))
            .rejects.toMatchObject({ responseCode: 'MISSING_CANCELLATION_REASON' });

        const result = await taskService.updateTask(1, { status: 'CANCELLED', cancellationReason: '  Sin fondos ' });
        expect(result.cancellationReason).toBe('Sin fondos');
    });

    test('cancellationReason is ignored when the task is not cancelled', async () => {
        store.push(task());
        const result = await taskService.updateTask(1, { cancellationReason: 'x' });
        expect(result.cancellationReason).toBeNull();
    });

    test('a parent cannot be completed while it has open subtasks', async () => {
        store.push(task({ id: 1, status: 'IN_PROGRESS' }), task({ id: 2, parentTaskId: 1 }));
        await expect(taskService.updateTask(1, { status: 'COMPLETED' }))
            .rejects.toMatchObject({ responseCode: 'TASK_HAS_OPEN_SUBTASKS', statusCode: 409 });
    });

    test('a failed rule leaves the stored task unchanged', async () => {
        store.push(task({ status: 'IN_PROGRESS' }));
        await expect(taskService.updateTask(1, { title: 'Nuevo', status: 'PENDING' })).rejects.toBeDefined();
        expect(store[0].title).toBe('Task');
    });

    test('validates assignedTo only when it changes', async () => {
        store.push(task({ assignedTo: 'Persona eliminada' }));
        await expect(taskService.updateTask(1, { assignedTo: 'Persona eliminada', title: 'ok' })).resolves.toBeDefined();
        await expect(taskService.updateTask(1, { assignedTo: 'Pedro' }))
            .rejects.toMatchObject({ responseCode: 'PERSON_NOT_FOUND' });

        const result = await taskService.updateTask(1, { assignedTo: 'María Gómez' });
        expect(result.assignedTo).toBe('María Gómez');
    });

    test('changing the product re-validates stock and updates the name', async () => {
        store.push(task());
        await expect(taskService.updateTask(1, { productId: 2 }))
            .rejects.toMatchObject({ responseCode: 'PRODUCT_NO_STOCK' });

        expect(await taskService.updateTask(1, { productId: 1 }))
            .toMatchObject({ productId: 1, productNombre: 'Mouse' });
        expect(await taskService.updateTask(1, { productId: null }))
            .toMatchObject({ productId: null, productNombre: null });
    });

    test('an unchanged product without stock does not block a full update', async () => {
        store.push(task({ productId: 2, productNombre: 'Teclado' }));
        await expect(taskService.updateTask(1, { ...store[0], title: 'ok' })).resolves.toBeDefined();
    });

    test('changing the parent validates state and cycles', async () => {
        store.push(task({ id: 1 }), task({ id: 2, parentTaskId: 1 }), task({ id: 3, status: 'COMPLETED' }));

        await expect(taskService.updateTask(1, { parentTaskId: 2 }))
            .rejects.toMatchObject({ responseCode: 'INVALID_PARENT_TASK' });
        await expect(taskService.updateTask(2, { parentTaskId: 3 }))
            .rejects.toMatchObject({ responseCode: 'INVALID_PARENT_TASK' });

        expect((await taskService.updateTask(2, { parentTaskId: null })).parentTaskId).toBeNull();
    });
});

describe('deleteTask', () => {

    test('deletes a task', async () => {
        store.push(task());
        await expect(taskService.deleteTask(1)).resolves.toBe(true);
        expect(store).toHaveLength(0);
    });

    test('TASK_NOT_FOUND', async () => {
        await expect(taskService.deleteTask(1)).rejects.toMatchObject({ responseCode: 'TASK_NOT_FOUND' });
    });

    test('TASK_IMMUTABLE with data false', async () => {
        store.push(task({ status: 'COMPLETED' }));
        await expect(taskService.deleteTask(1))
            .rejects.toMatchObject({ responseCode: 'TASK_IMMUTABLE', statusCode: 409, data: false });
    });

    test('TASK_HAS_SUBTASKS', async () => {
        store.push(task({ id: 1 }), task({ id: 2, parentTaskId: 1 }));
        await expect(taskService.deleteTask(1))
            .rejects.toMatchObject({ responseCode: 'TASK_HAS_SUBTASKS', statusCode: 409 });
        expect(store).toHaveLength(2);
    });
});

test('getMetrics counts tasks by status', async () => {
    store.push(
        task({ status: 'PENDING' }),
        task({ status: 'PENDING' }),
        task({ status: 'IN_PROGRESS' }),
        task({ status: 'COMPLETED' }),
        task({ status: 'CANCELLED' })
    );

    expect(await taskService.getMetrics()).toEqual({
        totalTasks: 5,
        pendingCount: 2,
        inProgressCount: 1,
        completedCount: 1,
        cancelledCount: 1
    });
});
