# TaskManager API

REST API (Express + JSON file storage) consumed by the TaskManager Android app.
Every response uses the envelope `{ "data": ..., "responseCode": "...", "message": "..." }`.

## Run

```bash
npm install
npm start            # http://localhost:3000
```

| URL | Content |
|-----|---------|
| `/swagger` | Swagger UI (interactive docs, "Try it out") |
| `/openapi.json` (alias `/swagger.json`) | OpenAPI 3.0 document as JSON |
| `/openapi.yaml` | OpenAPI source ([docs/swagger.yaml](docs/swagger.yaml)) |

Environment variables (optional, `.env` supported):

| Variable   | Default   | Purpose |
|------------|-----------|---------|
| `PORT`     | `3000`    | HTTP port |
| `DATA_DIR` | `./data`  | Folder with `tasks.json`, `people.json`, `products.json`, `sequences.json` |
| `TZ`       | system    | Time zone for "today" (due-date check) and status timestamps, e.g. `America/Bogota`. Set it on Azure, which runs in UTC. |

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/tasks?status=&parentTaskId=` | List tasks (optionally by status / subtasks of a task) |
| GET    | `/api/tasks/{id}` | Get a task |
| POST   | `/api/tasks` | Create a task or subtask |
| PUT    | `/api/tasks/{id}` | Update fields and/or change status (full or partial body) |
| DELETE | `/api/tasks/{id}` | Delete a task |
| GET    | `/api/tasks/metrics` | Counts by status |
| GET    | `/api/people`, `/api/people/{id}` | Selectable list for `assignedTo` |
| GET    | `/api/products`, `/api/products/{id}` | Products inventory |

Full request/response examples and every `responseCode` are documented in Swagger.

## Business rules

| # | Rule | Error |
|---|------|-------|
| 1 | A task can be a subtask (`parentTaskId`) of an existing task in `PENDING` or `IN_PROGRESS` | 400 `INVALID_PARENT_TASK` |
| 2 | New tasks are always created `PENDING` (status sent by the client is ignored) | — |
| 3 | `COMPLETED` / `CANCELLED` tasks cannot be modified or deleted | 409 `TASK_IMMUTABLE` |
| 4 | `PENDING` → `IN_PROGRESS` or `CANCELLED` only | 400 `INVALID_STATE_TRANSITION` |
| 5 | `assignedTo` must be a name from `/api/people` | 400 `PERSON_REQUIRED` / `PERSON_NOT_FOUND` |
| 6 | `IN_PROGRESS` → `PENDING` is not allowed | 400 `INVALID_STATE_TRANSITION` |
| 7 | `IN_PROGRESS` → `COMPLETED` or `CANCELLED` | — |
| 8 | Moving to `CANCELLED` requires `cancellationReason` | 400 `MISSING_CANCELLATION_REASON` |
| 9 | Cannot move to `IN_PROGRESS` if `dueDate` < today | 400 `EXPIRED_DUE_DATE` |
| 10 | Each status change stores `statusChangeDateTime` and appends to `statusHistory` | — |
| 11 | Ids are incremental and never reused (counter in `data/sequences.json`) | — |
| 12 | A parent cannot be `COMPLETED`/`CANCELLED` while it has open subtasks | 409 `TASK_HAS_OPEN_SUBTASKS` |
| 13 | A task with subtasks cannot be deleted | 409 `TASK_HAS_SUBTASKS` |
| 14 | `productId` must exist and have stock | 400 `PRODUCT_NOT_FOUND` / `PRODUCT_NO_STOCK` |

Server-controlled fields (ignored if sent): `id`, `creationDate`, `statusChangeDateTime`, `statusHistory`, `productNombre`.

## Postman

Import [postman_collection.json](postman_collection.json) and set the `baseUrl` collection variable
(default `http://localhost:3000`). Every request has test assertions.

- **Tasks**: one example per endpoint, in an order that works from an empty database.
- **Business rules (run in order)**: end-to-end scenario for the Collection Runner that checks every rule.
- **People**, **Products**.

Both task folders create their own data, so run them against a local or test server, not production.

## Tests

```bash
npm test                 # everything, with coverage
npm run test:unit
npm run test:integration
```

| Folder | What it covers |
|--------|----------------|
| `tests/unit/services` | Every validation rule, TaskService (create/update/delete/metrics), people and product services |
| `tests/unit/repositories` | File storage: transactions, rollback on error, concurrency, id sequence |
| `tests/unit/utils`, `tests/unit/middleware` | Date helpers, error / 404 handlers |
| `tests/integration/tasks.api.test.js` | Every business rule through HTTP |
| `tests/integration/openapi.spec.test.js` | Swagger contract: `$ref`s, routes documented, examples and real responses match the schemas |
| `tests/integration/postman.collection.test.js` | Runs the whole Postman collection against the app and checks its assertions |

Integration tests run against a temporary data folder; the files in `data/` are never modified.
