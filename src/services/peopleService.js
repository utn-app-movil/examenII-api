const peopleRepository =
    require('../repositories/peopleRepository');

const AppError =
    require('../utils/AppError');

class PeopleService {

    /**
     * GET /api/people
     * Selectable list of people a task can be assigned to.
     */
    async getAllPeople() {
        return peopleRepository.findAll();
    }

    /**
     * GET /api/people/{id}
     */
    async getPersonById(id) {

        const people = await peopleRepository.findAll();

        const person = people.find(item => item.id === Number(id));

        if (!person) {
            throw new AppError(
                'La persona con el ID especificado no fue encontrada.',
                'PERSON_NOT_FOUND',
                404
            );
        }

        return person;
    }
}

module.exports = new PeopleService();
