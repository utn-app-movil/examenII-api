const AppError =
    require('../../utils/AppError');

const TaskStatus =
    require('../../enums/taskStatus');

const Priority =
    require('../../enums/priority');

const { today, isValidDate } =
    require('../../utils/dateUtils');

const taskRepository =
    require('../../repositories/taskRepository');

const productRepository =
    require('../../repositories/productRepository');

const peopleRepository =
    require('../../repositories/peopleRepository');

const VALIDATION_ERROR = 'VALIDATION_ERROR';

function isBlank(value) {
    return value === undefined
        || value === null
        || (typeof value === 'string' && value.trim() === '');
}

function validationError(message) {
    return new AppError(message, VALIDATION_ERROR, 400);
}

/**
 * Validates the editable fields of a task.
 * `partial = true` (update) only checks the fields present in `data`.
 */
function validateTaskFields(data, { partial = false } = {}) {

    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        throw validationError('El cuerpo de la solicitud debe ser un objeto JSON.');
    }

    const check = field => !partial || data[field] !== undefined;

    for (const field of ['title', 'description']) {
        if (check(field)) {
            if (typeof data[field] !== 'string' || data[field].trim() === '') {
                throw validationError(`El campo '${field}' es obligatorio.`);
            }
        }
    }

    if (check('dueDate') && !isValidDate(data.dueDate)) {
        throw validationError(
            "El campo 'dueDate' es obligatorio y debe tener el formato YYYY-MM-DD."
        );
    }

    if (check('priority') && !Object.values(Priority).includes(data.priority)) {
        throw validationError(
            `El campo 'priority' debe ser uno de: ${Object.values(Priority).join(', ')}.`
        );
    }

    if (data.notes !== undefined && data.notes !== null && typeof data.notes !== 'string') {
        throw validationError("El campo 'notes' debe ser texto.");
    }

    if (
        data.status !== undefined
        && data.status !== null
        && !Object.values(TaskStatus).includes(data.status)
    ) {
        throw validationError(
            `El campo 'status' debe ser uno de: ${Object.values(TaskStatus).join(', ')}.`
        );
    }

    for (const field of ['parentTaskId', 'productId']) {
        const value = data[field];
        if (value !== undefined && value !== null && !(Number.isInteger(value) && value > 0)) {
            throw validationError(`El campo '${field}' debe ser un entero positivo o null.`);
        }
    }

    if (
        data.cancellationReason !== undefined
        && data.cancellationReason !== null
        && typeof data.cancellationReason !== 'string'
    ) {
        throw validationError("El campo 'cancellationReason' debe ser texto.");
    }
}

/** Rule 5: the task must be assigned to a person from the people list. */
async function validatePerson(assignedTo) {

    if (typeof assignedTo !== 'string' || assignedTo.trim() === '') {
        throw new AppError(
            'Debe seleccionar una persona.',
            'PERSON_REQUIRED',
            400
        );
    }

    const people = await peopleRepository.findAll();

    const exists = people.some(person => person.name === assignedTo);

    if (!exists) {
        throw new AppError(
            'La persona seleccionada no existe.',
            'PERSON_NOT_FOUND',
            400
        );
    }
}

/** The product (optional) must exist and have stock. */
async function validateProduct(productId) {

    if (productId === null || productId === undefined) {
        return null;
    }

    const products = await productRepository.findAll();

    const product = products.find(item => item.id === Number(productId));

    if (!product) {
        throw new AppError(
            'El producto no existe.',
            'PRODUCT_NOT_FOUND',
            400
        );
    }

    if (product.cantidad <= 0) {
        throw new AppError(
            `El producto '${product.nombre}' no tiene stock disponible (Stock: ${product.cantidad}).`,
            'PRODUCT_NO_STOCK',
            400
        );
    }

    return product;
}

/**
 * Rule 1: a subtask's parent must exist and be PENDING or IN_PROGRESS.
 * `tasks` may be passed to validate against the snapshot of a running
 * transaction; otherwise the tasks are read from the repository.
 */
async function validateParentTask(parentTaskId, currentTaskId = null, tasks = null) {

    if (parentTaskId === null || parentTaskId === undefined) {
        return;
    }

    const parentId = Number(parentTaskId);

    if (currentTaskId && parentId === Number(currentTaskId)) {
        throw new AppError(
            'Una tarea no puede ser su propia tarea padre.',
            'INVALID_PARENT_TASK',
            400
        );
    }

    const allTasks = tasks || await taskRepository.findAll();

    const parentTask = allTasks.find(task => task.id === parentId);

    if (!parentTask) {
        throw new AppError(
            'La tarea padre no existe.',
            'INVALID_PARENT_TASK',
            400
        );
    }

    if (![TaskStatus.PENDING, TaskStatus.IN_PROGRESS].includes(parentTask.status)) {
        throw new AppError(
            'La tarea padre debe estar en estado Pendiente o En Progreso.',
            'INVALID_PARENT_TASK',
            400
        );
    }
}

/** Prevents A -> B -> A loops when a parent is changed on update. */
async function validateTaskHierarchy(taskId, parentTaskId, tasks = null) {

    if (!taskId || !parentTaskId) {
        return;
    }

    const allTasks = tasks || await taskRepository.findAll();

    const visited = new Set();
    let currentParentId = Number(parentTaskId);

    while (currentParentId && !visited.has(currentParentId)) {

        if (currentParentId === Number(taskId)) {
            throw new AppError(
                'La jerarquía de tareas genera una referencia circular.',
                'INVALID_PARENT_TASK',
                400
            );
        }

        visited.add(currentParentId);

        const parent = allTasks.find(task => task.id === currentParentId);

        if (!parent) {
            break;
        }

        currentParentId = parent.parentTaskId;
    }
}

/** Rule 3: COMPLETED and CANCELLED tasks are read-only. */
function validateMutable(task, action = 'modificar') {
    if ([TaskStatus.COMPLETED, TaskStatus.CANCELLED].includes(task.status)) {
        throw new AppError(
            `Una tarea completada o cancelada no se puede ${action}.`,
            'TASK_IMMUTABLE',
            409,
            action === 'eliminar' ? false : null
        );
    }
}

/**
 * Rules 4, 6, 7 (state machine):
 *   PENDING     -> IN_PROGRESS | CANCELLED
 *   IN_PROGRESS -> COMPLETED   | CANCELLED   (never back to PENDING)
 *   COMPLETED / CANCELLED -> (none)
 */
function validateStatusTransition(currentStatus, newStatus) {

    if (currentStatus === newStatus) {
        return;
    }

    switch (currentStatus) {

        case TaskStatus.PENDING:
            if (![TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED].includes(newStatus)) {
                throw new AppError(
                    'Una tarea pendiente solo puede moverse a En Progreso o Cancelada.',
                    'INVALID_STATE_TRANSITION',
                    400
                );
            }
            break;

        case TaskStatus.IN_PROGRESS:
            if (newStatus === TaskStatus.PENDING) {
                throw new AppError(
                    'Una tarea en progreso no puede moverse a estado Pendiente.',
                    'INVALID_STATE_TRANSITION',
                    400
                );
            }
            if (![TaskStatus.COMPLETED, TaskStatus.CANCELLED].includes(newStatus)) {
                throw new AppError(
                    'Una tarea en progreso solo puede moverse a Completada o Cancelada.',
                    'INVALID_STATE_TRANSITION',
                    400
                );
            }
            break;

        case TaskStatus.COMPLETED:
        case TaskStatus.CANCELLED:
            throw new AppError(
                'Una tarea completada o cancelada no se puede modificar.',
                'TASK_IMMUTABLE',
                409
            );

        default:
            throw new AppError(
                'Estado actual inválido.',
                'INVALID_STATE',
                400
            );
    }
}

/**
 * A parent task cannot be closed (COMPLETED / CANCELLED) while any of its
 * subtasks is still open (PENDING / IN_PROGRESS).
 */
function validateNoOpenSubtasks(taskId, newStatus, tasks) {

    if (![TaskStatus.COMPLETED, TaskStatus.CANCELLED].includes(newStatus)) {
        return;
    }

    const openSubtasks = tasks.filter(task =>
        task.parentTaskId === Number(taskId)
        && [TaskStatus.PENDING, TaskStatus.IN_PROGRESS].includes(task.status)
    );

    if (openSubtasks.length > 0) {
        throw new AppError(
            `No se puede cerrar la tarea porque tiene subtareas abiertas (IDs: ${openSubtasks.map(t => t.id).join(', ')}).`,
            'TASK_HAS_OPEN_SUBTASKS',
            409
        );
    }
}

/** Rule 9: cannot move to IN_PROGRESS when dueDate < today. */
function validateDueDateForInProgress(dueDate) {
    if (!isValidDate(dueDate) || dueDate < today()) {
        throw new AppError(
            'No se puede mover a En Progreso porque la fecha de vencimiento es menor a la fecha actual.',
            'EXPIRED_DUE_DATE',
            400
        );
    }
}

/** Rule 8: CANCELLED requires a reason. */
function validateCancellationReason(reason) {
    if (isBlank(reason)) {
        throw new AppError(
            'Debe indicar la razón de cancelación.',
            'MISSING_CANCELLATION_REASON',
            400
        );
    }
}

module.exports = {
    validateTaskFields,
    validatePerson,
    validateProduct,
    validateParentTask,
    validateTaskHierarchy,
    validateMutable,
    validateStatusTransition,
    validateNoOpenSubtasks,
    validateDueDateForInProgress,
    validateCancellationReason
};
