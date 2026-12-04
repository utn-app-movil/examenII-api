const taskRepository =
    require('../repositories/taskRepository');

const validation =
    require('./validation/taskValidationService');

const AppError =
    require('../utils/AppError');

const { today, now } =
    require('../utils/dateUtils');

const TaskStatus =
    require('../enums/taskStatus');

/** Fields a client is allowed to send on update. Everything else is server-controlled. */
const EDITABLE_FIELDS = [
    'title',
    'description',
    'dueDate',
    'assignedTo',
    'priority',
    'notes',
    'parentTaskId',
    'productId',
    'status',
    'cancellationReason'
];

function notFound() {
    return new AppError(
        'La tarea con el ID especificado no fue encontrada.',
        'TASK_NOT_FOUND',
        404
    );
}

function parseId(id) {
    const value = Number(id);
    return Number.isInteger(value) && value > 0 ? value : null;
}

function trimOrNull(value) {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
}

class TaskService {

    /**
     * GET /api/tasks?status=&parentTaskId=
     */
    async getAllTasks(status = null, parentTaskId = null) {

        if (status && !Object.values(TaskStatus).includes(status)) {
            throw new AppError(
                `El estado '${status}' no es válido. Valores permitidos: ${Object.values(TaskStatus).join(', ')}.`,
                'INVALID_STATUS',
                400
            );
        }

        let parentFilter;
        if (parentTaskId !== null && parentTaskId !== undefined && parentTaskId !== '') {
            parentFilter = parseId(parentTaskId);
            if (parentFilter === null) {
                throw new AppError(
                    "El parámetro 'parentTaskId' debe ser un entero positivo.",
                    'VALIDATION_ERROR',
                    400
                );
            }
        }

        const tasks = await taskRepository.findAll();

        return tasks.filter(task =>
            (!status || task.status === status)
            && (parentFilter === undefined || task.parentTaskId === parentFilter)
        );
    }

    /**
     * GET /api/tasks/{id}
     */
    async getTaskById(id) {

        const taskId = parseId(id);

        const task = taskId === null
            ? null
            : await taskRepository.findById(taskId);

        if (!task) {
            throw notFound();
        }

        return task;
    }

    /**
     * POST /api/tasks
     * Rules: 1 (parent), 2 (always PENDING), 5 (person), 10 (incremental id),
     * product stock.
     * id, status, creationDate, statusChangeDateTime, cancellationReason and
     * productNombre are set by the server; values sent by the client are ignored.
     */
    async createTask(taskData) {

        validation.validateTaskFields(taskData);

        await validation.validatePerson(taskData.assignedTo);

        const product = await validation.validateProduct(taskData.productId);

        return taskRepository.transaction(async (tasks, tx) => {

            // Validated inside the transaction so the parent cannot change
            // state between the check and the insert.
            await validation.validateParentTask(taskData.parentTaskId, null, tasks);

            const timestamp = now();

            const newTask = {
                id: await taskRepository.nextId(tasks, tx),
                title: taskData.title.trim(),
                description: taskData.description.trim(),
                dueDate: taskData.dueDate,
                creationDate: today(),
                status: TaskStatus.PENDING,
                assignedTo: taskData.assignedTo,
                priority: taskData.priority,
                notes: typeof taskData.notes === 'string' ? taskData.notes : '',
                parentTaskId: taskData.parentTaskId ?? null,
                cancellationReason: null,
                statusChangeDateTime: timestamp,
                productId: product ? product.id : null,
                productNombre: product ? product.nombre : null,
                statusHistory: [
                    { status: TaskStatus.PENDING, dateTime: timestamp }
                ]
            };

            tasks.push(newTask);

            return newTask;
        });
    }

    /**
     * PUT /api/tasks/{id}
     * Accepts the full task (as the Android app sends it) or only the fields
     * to change. Rules: 3, 4, 6, 7, 8, 9 and status-change timestamp.
     */
    async updateTask(id, taskRequest) {

        const taskId = parseId(id);

        if (taskId === null) {
            throw notFound();
        }

        validation.validateTaskFields(taskRequest, { partial: true });

        const changes = {};
        for (const field of EDITABLE_FIELDS) {
            if (taskRequest[field] !== undefined) {
                changes[field] = taskRequest[field];
            }
        }

        return taskRepository.transaction(async tasks => {

            const index = tasks.findIndex(task => task.id === taskId);

            if (index < 0) {
                throw notFound();
            }

            const currentTask = tasks[index];

            // Rule 3
            validation.validateMutable(currentTask, 'modificar');

            const updatedTask = { ...currentTask };

            for (const field of ['title', 'description']) {
                if (changes[field] !== undefined) {
                    updatedTask[field] = changes[field].trim();
                }
            }
            for (const field of ['dueDate', 'priority']) {
                if (changes[field] !== undefined) {
                    updatedTask[field] = changes[field];
                }
            }
            if (changes.notes !== undefined) {
                updatedTask.notes = changes.notes ?? '';
            }

            // ---- Status change (rules 4, 6, 7, 8, 9) ----
            const newStatus = changes.status ?? currentTask.status;
            const statusChanged = newStatus !== currentTask.status;

            if (statusChanged) {

                validation.validateStatusTransition(currentTask.status, newStatus);

                if (newStatus === TaskStatus.IN_PROGRESS) {
                    validation.validateDueDateForInProgress(updatedTask.dueDate);
                }

                if (newStatus === TaskStatus.CANCELLED) {
                    validation.validateCancellationReason(changes.cancellationReason);
                }

                validation.validateNoOpenSubtasks(currentTask.id, newStatus, tasks);

                const timestamp = now();

                updatedTask.status = newStatus;
                updatedTask.statusChangeDateTime = timestamp;
                updatedTask.statusHistory = [
                    ...(currentTask.statusHistory || []),
                    { status: newStatus, dateTime: timestamp }
                ];
            }

            // The reason only exists for cancelled tasks.
            updatedTask.cancellationReason =
                updatedTask.status === TaskStatus.CANCELLED
                    ? trimOrNull(changes.cancellationReason)
                    : null;

            // ---- Assigned person (rule 5) ----
            if (changes.assignedTo !== undefined && changes.assignedTo !== currentTask.assignedTo) {
                await validation.validatePerson(changes.assignedTo);
                updatedTask.assignedTo = changes.assignedTo;
            }

            // ---- Parent task (rule 1) ----
            // Only validated when it changes, so a full-object PUT of an existing
            // subtask is not rejected because its parent moved on afterwards.
            if (
                changes.parentTaskId !== undefined
                && (changes.parentTaskId ?? null) !== (currentTask.parentTaskId ?? null)
            ) {
                await validation.validateParentTask(changes.parentTaskId, currentTask.id, tasks);
                await validation.validateTaskHierarchy(currentTask.id, changes.parentTaskId, tasks);
                updatedTask.parentTaskId = changes.parentTaskId ?? null;
            }

            // ---- Product (stock) ----
            if (
                changes.productId !== undefined
                && (changes.productId ?? null) !== (currentTask.productId ?? null)
            ) {
                const product = await validation.validateProduct(changes.productId);
                updatedTask.productId = product ? product.id : null;
                updatedTask.productNombre = product ? product.nombre : null;
            }

            tasks[index] = updatedTask;

            return updatedTask;
        });
    }

    /**
     * DELETE /api/tasks/{id}
     */
    async deleteTask(id) {

        const taskId = parseId(id);

        if (taskId === null) {
            throw notFound();
        }

        return taskRepository.transaction(async tasks => {

            const index = tasks.findIndex(task => task.id === taskId);

            if (index < 0) {
                throw notFound();
            }

            const task = tasks[index];

            validation.validateMutable(task, 'eliminar');

            if (tasks.some(child => child.parentTaskId === task.id)) {
                throw new AppError(
                    'No se puede eliminar una tarea que tiene subtareas.',
                    'TASK_HAS_SUBTASKS',
                    409,
                    false
                );
            }

            tasks.splice(index, 1);

            return true;
        });
    }

    /**
     * GET /api/tasks/metrics
     */
    async getMetrics() {

        const tasks = await taskRepository.findAll();

        const count = status => tasks.filter(task => task.status === status).length;

        return {
            totalTasks: tasks.length,
            pendingCount: count(TaskStatus.PENDING),
            inProgressCount: count(TaskStatus.IN_PROGRESS),
            completedCount: count(TaskStatus.COMPLETED),
            cancelledCount: count(TaskStatus.CANCELLED)
        };
    }
}

module.exports = new TaskService();
