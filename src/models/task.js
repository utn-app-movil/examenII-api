class Task {

    constructor(data){

        this.id = data.id;

        this.title = data.title;

        this.description = data.description;

        this.dueDate = data.dueDate;

        this.creationDate = data.creationDate;

        this.status = data.status;

        this.assignedTo = data.assignedTo;

        this.priority = data.priority;

        this.notes = data.notes;

        this.parentTaskId = data.parentTaskId;

        this.cancellationReason = data.cancellationReason;

        this.statusChangeDateTime =
            data.statusChangeDateTime;

        this.productId = data.productId;

        this.productNombre =
            data.productNombre;
    }
}

module.exports = Task;