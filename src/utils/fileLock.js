class FileLock {

    constructor() {

        this.queue =
            Promise.resolve();
    }

    async execute(
        callback
    ) {

        const operation =
            this.queue.then(
                callback
            );

        this.queue =
            operation.catch(
                () => {}
            );

        return operation;
    }
}

module.exports =
    new FileLock();