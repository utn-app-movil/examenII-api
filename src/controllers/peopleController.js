const peopleService =
    require('../services/peopleService');

const ApiResponse =
    require('../utils/apiResponse');

async function getAll(req, res, next) {
    try {
        const people = await peopleService.getAllPeople();

        return res.status(200).json(
            new ApiResponse(
                people,
                'PEOPLE_FOUND',
                'Lista de personas obtenida correctamente.'
            )
        );
    } catch (error) {
        next(error);
    }
}

async function getById(req, res, next) {
    try {
        const person = await peopleService.getPersonById(req.params.id);

        return res.status(200).json(
            new ApiResponse(
                person,
                'PERSON_FOUND',
                'Persona encontrada con éxito.'
            )
        );
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getAll,
    getById
};
