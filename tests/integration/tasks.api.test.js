/**
 * End-to-end tests of the business rules through the HTTP API.
 * Runs against a temporary data directory (DATA_DIR) so the real
 * data/*.json files are never modified.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

const { today } = require('../../src/utils/dateUtils');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'taskmanager-test-'));
process.env.DATA_DIR = DATA_DIR;

const app = require('../../src/app');

function shiftDays(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return today(date);
}

const FUTURE = shiftDays(30);
const PAST = shiftDays(-1);

function resetData() {
    fs.writeFileSync(path.join(DATA_DIR, 'tasks.json'), '[]');
    fs.writeFileSync(path.join(DATA_DIR, 'sequences.json'), '{}');
    fs.writeFileSync(path.join(DATA_DIR, 'people.json'), JSON.stringify([
        { id: 1, name: 'Juan Pérez' },
        { id: 2, name: 'María Gómez' }
    ]));
    fs.writeFileSync(path.join(DATA_DIR, 'products.json'), JSON.stringify([
        { id: 1, nombre: 'Mouse Inalámbrico', categoria: 'Electrónica', precio: 18.99, cantidad: 35, fotoPath: '' },
        { id: 2, nombre: 'Teclado Ergonómico', categoria: 'Electrónica', precio: 45.5, cantidad: 0, fotoPath: '' }
    ]));
}

function taskPayload(overrides = {}) {
    return {
        id: 0,
        title: 'Mantenimiento Servidores',
        description: 'Aplicar parches de seguridad',
        dueDate: FUTURE,
        creationDate: '2000-01-01',
        status: 'PENDING',
        assignedTo: 'Juan Pérez',
        priority: 'HIGH',
        notes: 'Revisar backups antes',
        parentTaskId: null,
        cancellationReason: null,
        statusChangeDateTime: '2000-01-01T00:00:00',
        productId: null,
        productNombre: null,
        ...overrides
    };
}

async function createTask(overrides) {
    const res = await request(app).post('/api/tasks').send(taskPayload(overrides));
    expect(res.status).toBe(201);
    return res.body.data;
}

/** Writes a task straight to storage (to set up states the API would refuse). */
function seedTask(task) {
    const file = path.join(DATA_DIR, 'tasks.json');
    const tasks = JSON.parse(fs.readFileSync(file, 'utf8'));
    tasks.push({ ...taskPayload(), ...task });
    fs.writeFileSync(file, JSON.stringify(tasks));
}

const put = (id, body) => request(app).put(`/api/tasks/${id}`).send(body);

beforeEach(resetData);

afterAll(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

describe('POST /api/tasks', () => {

    test('R2: new tasks are PENDING, with server-set dates and the ApiResponse envelope', async () => {
        const res = await request(app).post('/api/tasks')
            .send(taskPayload({ status: 'COMPLETED', productId: 1 }));

        expect(res.status).toBe(201);
        expect(res.body.responseCode).toBe('TASK_CREATED');
        expect(res.body.message).toBe('Tarea creada con éxito.');
        expect(res.body.data).toMatchObject({
            id: 1,
            status: 'PENDING',
            creationDate: today(),
            cancellationReason: null,
            productId: 1,
            productNombre: 'Mouse Inalámbrico'
        });
        expect(res.body.data.statusChangeDateTime.startsWith(today())).toBe(true);
    });

    test('R10: ids are incremental and never reused after delete', async () => {
        expect((await createTask()).id).toBe(1);
        expect((await createTask()).id).toBe(2);

        await request(app).delete('/api/tasks/2').expect(200);

        expect((await createTask()).id).toBe(3);
    });

    test('R1: a subtask can be created under a PENDING or IN_PROGRESS parent', async () => {
        const parent = await createTask();
        const child = await createTask({ parentTaskId: parent.id });
        expect(child.parentTaskId).toBe(parent.id);

        await put(parent.id, { status: 'IN_PROGRESS' }).expect(200);
        const child2 = await createTask({ parentTaskId: parent.id });
        expect(child2.parentTaskId).toBe(parent.id);

        const list = await request(app).get(`/api/tasks?parentTaskId=${parent.id}`);
        expect(list.body.data.map(t => t.id)).toEqual([child.id, child2.id]);
    });

    test.each(['COMPLETED', 'CANCELLED'])('R1: parent in %s is rejected', async status => {
        seedTask({ id: 50, status });

        const res = await request(app).post('/api/tasks').send(taskPayload({ parentTaskId: 50 }));

        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('INVALID_PARENT_TASK');
    });

    test('R1: non-existent parent is rejected', async () => {
        const res = await request(app).post('/api/tasks').send(taskPayload({ parentTaskId: 999 }));
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('INVALID_PARENT_TASK');
    });

    test('R5: assignedTo must be in the people list', async () => {
        const missing = await request(app).post('/api/tasks').send(taskPayload({ assignedTo: '' }));
        expect(missing.body.responseCode).toBe('PERSON_REQUIRED');

        const unknown = await request(app).post('/api/tasks').send(taskPayload({ assignedTo: 'Pedro' }));
        expect(unknown.status).toBe(400);
        expect(unknown.body.responseCode).toBe('PERSON_NOT_FOUND');
    });

    test('product without stock is rejected', async () => {
        const res = await request(app).post('/api/tasks').send(taskPayload({ productId: 2 }));
        expect(res.status).toBe(400);
        expect(res.body).toEqual({
            data: null,
            responseCode: 'PRODUCT_NO_STOCK',
            message: "El producto 'Teclado Ergonómico' no tiene stock disponible (Stock: 0)."
        });
    });

    test.each([
        ['title', ''],
        ['description', undefined],
        ['dueDate', '15/06/2025'],
        ['dueDate', '2025-02-30'],
        ['priority', 'URGENT']
    ])('invalid %s (%p) returns VALIDATION_ERROR', async (field, value) => {
        const res = await request(app).post('/api/tasks').send(taskPayload({ [field]: value }));
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('VALIDATION_ERROR');
    });

    test('malformed JSON returns INVALID_JSON', async () => {
        const res = await request(app).post('/api/tasks')
            .set('Content-Type', 'application/json').send('{"title":');
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('INVALID_JSON');
    });
});

describe('PUT /api/tasks/{id} - state machine', () => {

    test('R4: PENDING -> IN_PROGRESS and R9b: status change timestamp is stored', async () => {
        const task = await createTask();

        const res = await put(task.id, { ...task, status: 'IN_PROGRESS' });

        expect(res.status).toBe(200);
        expect(res.body.responseCode).toBe('TASK_UPDATED');
        expect(res.body.data.status).toBe('IN_PROGRESS');
        expect(res.body.data.statusChangeDateTime).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
        expect(res.body.data.statusHistory.map(h => h.status)).toEqual(['PENDING', 'IN_PROGRESS']);
    });

    test('R4 + R8: PENDING -> CANCELLED requires a reason', async () => {
        const task = await createTask();

        const noReason = await put(task.id, { status: 'CANCELLED', cancellationReason: '  ' });
        expect(noReason.status).toBe(400);
        expect(noReason.body).toEqual({
            data: null,
            responseCode: 'MISSING_CANCELLATION_REASON',
            message: 'Debe indicar la razón de cancelación.'
        });

        const ok = await put(task.id, { status: 'CANCELLED', cancellationReason: 'Falta de presupuesto' });
        expect(ok.status).toBe(200);
        expect(ok.body.data.cancellationReason).toBe('Falta de presupuesto');
    });

    test('R4: PENDING -> COMPLETED is not allowed', async () => {
        const task = await createTask();
        const res = await put(task.id, { status: 'COMPLETED' });
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('INVALID_STATE_TRANSITION');
    });

    test('R6: IN_PROGRESS -> PENDING is not allowed', async () => {
        const task = await createTask();
        await put(task.id, { status: 'IN_PROGRESS' }).expect(200);

        const res = await put(task.id, { status: 'PENDING' });

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
            data: null,
            responseCode: 'INVALID_STATE_TRANSITION',
            message: 'Una tarea en progreso no puede moverse a estado Pendiente.'
        });
    });

    test.each([
        ['COMPLETED', {}],
        ['CANCELLED', { cancellationReason: 'Sin ventana de mantenimiento aprobada' }]
    ])('R7: IN_PROGRESS -> %s is allowed', async (status, extra) => {
        const task = await createTask();
        await put(task.id, { status: 'IN_PROGRESS' }).expect(200);

        const res = await put(task.id, { status, ...extra });

        expect(res.status).toBe(200);
        expect(res.body.data.status).toBe(status);
    });

    test.each(['COMPLETED', 'CANCELLED'])('R3: a %s task cannot be modified or deleted', async status => {
        seedTask({ id: 7, status, cancellationReason: 'x' });

        const upd = await put(7, { title: 'Nuevo título' });
        expect(upd.status).toBe(409);
        expect(upd.body).toEqual({
            data: null,
            responseCode: 'TASK_IMMUTABLE',
            message: 'Una tarea completada o cancelada no se puede modificar.'
        });

        const del = await request(app).delete('/api/tasks/7');
        expect(del.status).toBe(409);
        expect(del.body).toEqual({
            data: false,
            responseCode: 'TASK_IMMUTABLE',
            message: 'Una tarea completada o cancelada no se puede eliminar.'
        });
    });

    test('R9: cannot move to IN_PROGRESS when the due date has passed', async () => {
        seedTask({ id: 8, status: 'PENDING', dueDate: PAST });

        const res = await put(8, { status: 'IN_PROGRESS' });

        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('EXPIRED_DUE_DATE');
    });

    test('R9: a due date of today is allowed', async () => {
        const task = await createTask({ dueDate: today() });
        await put(task.id, { status: 'IN_PROGRESS' }).expect(200);
    });

    test('R9: the new dueDate sent in the same request is the one checked', async () => {
        const task = await createTask();
        const res = await put(task.id, { status: 'IN_PROGRESS', dueDate: PAST });
        expect(res.body.responseCode).toBe('EXPIRED_DUE_DATE');
    });

    test('editing fields without a status change keeps statusChangeDateTime', async () => {
        const task = await createTask();

        const res = await put(task.id, { ...task, title: 'Otro', statusChangeDateTime: '1999-01-01T00:00:00' });

        expect(res.status).toBe(200);
        expect(res.body.data.title).toBe('Otro');
        expect(res.body.data.statusChangeDateTime).toBe(task.statusChangeDateTime);
        expect(res.body.data.creationDate).toBe(task.creationDate);
    });

    test('a task cannot be its own parent or create a cycle', async () => {
        const a = await createTask();
        const b = await createTask({ parentTaskId: a.id });

        expect((await put(a.id, { parentTaskId: a.id })).body.responseCode).toBe('INVALID_PARENT_TASK');
        expect((await put(a.id, { parentTaskId: b.id })).body.responseCode).toBe('INVALID_PARENT_TASK');
    });

    test('a parent cannot be closed while it has open subtasks', async () => {
        const parent = await createTask();
        const child = await createTask({ parentTaskId: parent.id });
        await put(parent.id, { status: 'IN_PROGRESS' }).expect(200);

        for (const body of [{ status: 'COMPLETED' }, { status: 'CANCELLED', cancellationReason: 'x' }]) {
            const res = await put(parent.id, body);
            expect(res.status).toBe(409);
            expect(res.body.responseCode).toBe('TASK_HAS_OPEN_SUBTASKS');
        }

        await put(child.id, { status: 'CANCELLED', cancellationReason: 'No aplica' }).expect(200);
        const done = await put(parent.id, { status: 'COMPLETED' });
        expect(done.status).toBe(200);
        expect(done.body.data.status).toBe('COMPLETED');
    });

    test('a full-object PUT (as the Android app sends it) only applies editable fields', async () => {
        const task = await createTask({ productId: 1 });

        const res = await put(task.id, {
            ...task,
            id: 999,
            productNombre: 'Otro nombre',
            creationDate: '1999-01-01',
            status: 'CANCELLED',
            cancellationReason: 'Sin ventana de mantenimiento aprobada'
        });

        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({
            id: task.id,
            productNombre: 'Mouse Inalámbrico',
            creationDate: task.creationDate,
            status: 'CANCELLED',
            cancellationReason: 'Sin ventana de mantenimiento aprobada'
        });
        const stored = await request(app).get(`/api/tasks/${task.id}`);
        expect(stored.body.data.status).toBe('CANCELLED');
    });

    test('unknown task returns 404 TASK_NOT_FOUND', async () => {
        const res = await put(123, { title: 'x' });
        expect(res.status).toBe(404);
        expect(res.body.responseCode).toBe('TASK_NOT_FOUND');
    });
});

describe('GET endpoints', () => {

    test('GET /api/tasks filters by status and rejects unknown statuses', async () => {
        const a = await createTask();
        await createTask();
        await put(a.id, { status: 'IN_PROGRESS' });

        const res = await request(app).get('/api/tasks?status=IN_PROGRESS');
        expect(res.body.responseCode).toBe('TASKS_FOUND');
        expect(res.body.data.map(t => t.id)).toEqual([a.id]);

        const bad = await request(app).get('/api/tasks?status=DONE');
        expect(bad.status).toBe(400);
        expect(bad.body.responseCode).toBe('INVALID_STATUS');
    });

    test('GET /api/tasks/{id}', async () => {
        const task = await createTask();

        const ok = await request(app).get(`/api/tasks/${task.id}`);
        expect(ok.body.responseCode).toBe('TASK_FOUND');

        const missing = await request(app).get('/api/tasks/999');
        expect(missing.status).toBe(404);
        expect(missing.body).toEqual({
            data: null,
            responseCode: 'TASK_NOT_FOUND',
            message: 'La tarea con el ID especificado no fue encontrada.'
        });
    });

    test('GET /api/tasks/metrics', async () => {
        const a = await createTask();
        await createTask();
        await put(a.id, { status: 'CANCELLED', cancellationReason: 'x' });

        const res = await request(app).get('/api/tasks/metrics');

        expect(res.body).toEqual({
            data: { totalTasks: 2, pendingCount: 1, inProgressCount: 0, completedCount: 0, cancelledCount: 1 },
            responseCode: 'METRICS_FOUND',
            message: 'Métricas obtenidas con éxito.'
        });
    });

    test('GET /api/people and /api/products', async () => {
        const people = await request(app).get('/api/people');
        expect(people.body.data.map(p => p.name)).toContain('Juan Pérez');

        const products = await request(app).get('/api/products');
        expect(products.body.responseCode).toBe('INFO_FOUND');
        expect(products.body.data).toHaveLength(2);
    });

    test('GET /api/people/{id} and /api/products/{id} with 404s', async () => {
        const person = await request(app).get('/api/people/2');
        expect(person.body).toEqual({
            data: { id: 2, name: 'María Gómez' },
            responseCode: 'PERSON_FOUND',
            message: 'Persona encontrada con éxito.'
        });
        const noPerson = await request(app).get('/api/people/99');
        expect(noPerson.status).toBe(404);
        expect(noPerson.body.responseCode).toBe('PERSON_NOT_FOUND');

        const product = await request(app).get('/api/products/1');
        expect(product.body.responseCode).toBe('PRODUCT_FOUND');
        expect(product.body.data.nombre).toBe('Mouse Inalámbrico');
        const noProduct = await request(app).get('/api/products/99');
        expect(noProduct.status).toBe(404);
        expect(noProduct.body.responseCode).toBe('PRODUCT_NOT_FOUND');
    });

    test('DELETE /api/tasks/{id} success and 404', async () => {
        const task = await createTask();

        const res = await request(app).delete(`/api/tasks/${task.id}`);
        expect(res.body).toEqual({ data: true, responseCode: 'TASK_DELETED', message: 'Tarea eliminada correctamente.' });

        const again = await request(app).delete(`/api/tasks/${task.id}`);
        expect(again.status).toBe(404);
        expect(again.body.responseCode).toBe('TASK_NOT_FOUND');
    });

    test('unknown endpoint returns 404 ENDPOINT_NOT_FOUND', async () => {
        const res = await request(app).get('/api/unknown');
        expect(res.status).toBe(404);
        expect(res.body.responseCode).toBe('ENDPOINT_NOT_FOUND');
    });
});

test('concurrent creates get unique sequential ids', async () => {
    const results = await Promise.all(
        Array.from({ length: 10 }, () => request(app).post('/api/tasks').send(taskPayload()))
    );

    const ids = results.map(r => r.body.data.id).sort((x, y) => x - y);
    expect(ids).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
