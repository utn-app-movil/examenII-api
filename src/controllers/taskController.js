const taskService =
    require('../services/taskService');

const ApiResponse =
    require('../utils/apiResponse');

async function getAll(
    req,
    res,
    next
) {

    try {

        const tasks =
            await taskService
                .getAllTasks(
                    req.query.status,
                    req.query.parentTaskId
                );

        return res.status(200).json(

            new ApiResponse(

                tasks,

                'TASKS_FOUND',

                'Lista de tareas obtenida correctamente.'
            )
        );

    } catch(error) {

        next(error);
    }
}

async function getById(
    req,
    res,
    next
) {

    try {

        const task =
            await taskService
                .getTaskById(
                    req.params.id
                );

        return res
            .status(200)
            .json(

                new ApiResponse(

                    task,

                    'TASK_FOUND',

                    'Tarea encontrada con éxito.'
                )
            );

    } catch(error) {

        next(error);
    }
}

async function create(
    req,
    res,
    next
) {

    try {

        const task =
            await taskService
                .createTask(
                    req.body
                );

        return res
            .status(201)
            .json(

                new ApiResponse(

                    task,

                    'TASK_CREATED',

                    'Tarea creada con éxito.'
                )
            );

    } catch(error) {

        next(error);
    }
}


async function update(
    req,
    res,
    next
) {

    try {

        const task =
            await taskService
                .updateTask(

                    req.params.id,

                    req.body
                );

        return res
            .status(200)
            .json(

                new ApiResponse(

                    task,

                    'TASK_UPDATED',

                    'Tarea actualizada correctamente.'
                )
            );

    } catch(error){

        next(error);
    }
}

async function remove(
    req,
    res,
    next
) {

    try {

        await taskService
            .deleteTask(
                req.params.id
            );

        return res
            .status(200)
            .json(

                new ApiResponse(

                    true,

                    'TASK_DELETED',

                    'Tarea eliminada correctamente.'
                )
            );

    } catch(error){

        next(error);
    }
}

async function metrics(
    req,
    res,
    next
) {

    try {

        const data =
            await taskService
                .getMetrics();

        return res
            .status(200)
            .json(

                new ApiResponse(

                    data,

                    'METRICS_FOUND',

                    'Métricas obtenidas con éxito.'
                )
            );

    } catch(error){

        next(error);
    }
}

module.exports = {

    getAll,

    getById,

    create,

    update,

    remove,

    metrics
};