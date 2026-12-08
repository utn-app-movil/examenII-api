# Examen II API

API REST (Express + almacenamiento en archivos JSON) que consume la aplicación Android del **Examen II**
(patrón Repository + Room, offline-first). Incluye el login, el catálogo territorial de Costa Rica y los
**27 módulos** de la especificación, cada uno con su catálogo maestro para Room, CRUD, filtros y reglas de negocio.

Toda respuesta usa el sobre `{ "data": ..., "responseCode": "...", "message": "..." }`; la app debe decidir según `responseCode`.

## Ejecutar

```bash
npm install
npm start            # http://localhost:3000  (Swagger en /swagger)
npm run dev          # con recarga automática
```

Desde el emulador de Android el servidor local es `http://10.0.2.2:3000`.

| URL | Contenido |
|-----|-----------|
| `/swagger` | Swagger UI (documentación interactiva; botón **Authorize** para pegar el token) |
| `/openapi.json` (alias `/swagger.json`) | Documento OpenAPI 3.0 en JSON |
| `/openapi.yaml` | Documento OpenAPI 3.0 en YAML (igual a [docs/swagger.yaml](docs/swagger.yaml)) |

Variables de entorno (opcionales, se admite `.env`):

| Variable | Valor por defecto | Uso |
|----------|-------------------|-----|
| `PORT` | `3000` | Puerto HTTP |
| `DATA_DIR` | `./data` | Carpeta de los archivos JSON |
| `TZ` | la del sistema | Zona horaria para "ahora" / "hoy" (p. ej. `America/Costa_Rica`; en la nube suele ser UTC) |
| `JWT_SECRET` | secreto de desarrollo | Clave para firmar los tokens. **Cámbiela en producción.** |
| `JWT_EXPIRES_IN` | `28800` (8 h) | Vigencia del token en segundos |
| `AUTH_REQUIRED` | `true` | `false` desactiva la validación del token (solo para pruebas) |

## Autenticación

`POST /api/auth/login` es público:

```json
{ "username": "estudiante@utn.ac.cr", "password": "Password123!" }
```

Respuesta (`data`): solo la sesión, que la app guarda en la tabla `user_session` de Room:

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": { "id": "USR-001", "name": "Juan Pérez", "email": "estudiante@utn.ac.cr", "role": "ADMIN" }
}
```

El login **no** devuelve tipos de cambio ni territorio: cada módulo que los necesita los devuelve en su
`GET /api/{modulo}/catalog` (ver [Tipos de cambio y territorio](#tipos-de-cambio-y-territorio)).

Usuarios de prueba ([src/data/users.json](src/data/users.json), contraseñas con hash scrypt):

| Usuario | Contraseña | Rol |
|---------|------------|-----|
| `estudiante@utn.ac.cr` | `Password123!` | ADMIN |
| `profesor@utn.ac.cr` | `Password123!` | USER |

Además hay un usuario por estudiante (`USR-003` a `USR-050`, rol USER, campo `group`: "Grupo 1" o "Grupo 2").
El usuario es `nombre.apellido@utn.ac.cr` (sin tildes; la ñ pasa a n), por ejemplo `jimena.acosta@utn.ac.cr`.
Cada estudiante tiene una contraseña aleatoria propia. En el repositorio solo se guarda su hash. Las contraseñas en
texto plano se entregan aparte, en `credenciales/usuarios-estudiantes.csv`, que no se versiona (está en `.gitignore`).

Errores del login:

| Caso | HTTP | Respuesta |
|------|------|-----------|
| Usuario inexistente o contraseña incorrecta | 401 | `{ "data": null, "responseCode": "INVALID_CREDENTIALS", "message": "Usuario o contraseña incorrectos." }` |
| Falta `username` o `password` (o no es texto) | 400 | `VALIDATION_ERROR`, con `data = [{ field, message }]` |

La respuesta 401 es idéntica, y tarda lo mismo, si el usuario no existe o si la contraseña es incorrecta: no revela
qué usuarios están registrados. El usuario no distingue mayúsculas ni espacios alrededor; la contraseña sí.
En Retrofit, el cuerpo del 401 se lee con `response.errorBody()`.

Todas las demás rutas `/api/*` requieren `Authorization: Bearer <token>`
(401 `UNAUTHORIZED`, `INVALID_TOKEN` o `TOKEN_EXPIRED`).

## Tipos de cambio y territorio

El login no devuelve catálogos. Al abrir cada Activity, la app llama al `/catalog` de su módulo (sección 3 de la
especificación), que incluye los tipos de cambio o el territorio cuando el módulo los necesita:

| Catálogo | Tablas Room | Módulos (`GET /api/{modulo}/catalog`) |
|----------|-------------|---------------------------------------|
| `exchangeRates`: `[{ code, name, rate }]` (CRC 1.0, USD 515.50, EUR 560.25) | `tbl_tasas_cambio` | Solo Exch `exchanges` |
| `provinces`, `cantons` (`provinceId`), `districts` (`cantonId`), listas planas | `tbl_provincias`, `tbl_cantones`, `tbl_distritos` | Cli `clients`, Eve `events`, Rent `rentals`, Wat `water-readings` (sección 2.2) |

Por ejemplo, `GET /api/events/catalog` devuelve `provinces`, `cantons`, `districts` y `venues`, y
`GET /api/exchanges/catalog` devuelve `exchangeRates`, `currencies` y `banks`.

También están disponibles por separado (sincronización periódica):

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/currencies/rates` | Tipos de cambio `[{ code, name, rate }]` para `tbl_tasas_cambio` (colones por unidad; CRC = 1) |
| GET | `/api/territory/hierarchy` | Jerarquía completa `provincia -> cantons -> districts` (7 provincias, 84 cantones, 491 distritos). La app la aplana en `tbl_provincias`, `tbl_cantones` (`provinceId`) y `tbl_distritos` (`cantonId`) |
| GET | `/api/territory/provinces` | Provincias |
| GET | `/api/territory/provinces/{provinceId}/cantons` | Cantones de una provincia |
| GET | `/api/territory/cantons/{cantonId}/districts` | Distritos de un cantón |

Los ids siguen la numeración del INEC: provincia `1`, cantón `102`, distrito `10203`. Los nombres del cantón `101`
(`San José Central`), del cantón `201` (`Alajuela Central`) y del distrito `10201` (`Escazú Centro`) siguen el ejemplo de la especificación.

**Cli, Rent y Wat** reciben `province`, `canton` y `district` (obligatorios, elegidos con los DropdownLists en cascada
`spnProvince`, `spnCanton` y `spnDistrict`); el servidor valida que el cantón pertenezca a la provincia
(`CANTON_NOT_FOUND`) y el distrito al cantón (`DISTRICT_NOT_FOUND`). En **Eve** el JSON de la especificación no tiene
ubicación: cada sede de `tbl_sedes_eventos` trae su `province`, `canton` y `district`, de modo que los spinners en
cascada filtran las sedes.

## Módulos

Cada módulo expone los mismos endpoints:

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/{modulo}/catalog` | Catálogo maestro: una lista por tabla de Room. Llamarlo al abrir la Activity y hacer `@Upsert`. |
| GET | `/api/{modulo}?filtro=valor` | Lista (filtros combinables, ver Swagger). Todos los módulos aceptan además `createdBy` y `updatedBy` |
| GET | `/api/{modulo}?id={cédula}` | Todos los registros de una persona |
| GET | `/api/{modulo}/{recordId}` | Un registro (`recordId` generado por la API, p. ej. `EXCH-0001`) |
| POST | `/api/{modulo}` | Crear (201); el cuerpo trae la cédula en `id` y el usuario logueado en `createdBy`; la respuesta trae el `recordId` generado |
| PUT | `/api/{modulo}/{recordId}` | Actualizar; acepta cuerpo completo o parcial, siempre con `createdBy` |
| DELETE | `/api/{modulo}/{recordId}` | Eliminar; devuelve el registro eliminado |

Cada registro empieza con `recordId` (lo genera la API) y sigue con los **atributos de la persona** de la sección 4: `id` (cédula, `txtId`), `name`
(`applicantName` en Recru, `tenantName` en Rent, `patientName` en Vac), `firstName`, `lastName`, `phone`
(`originPhone` en Sin), `email` y `address`. Después vienen los atributos propios del módulo
(`*` = calculado por el servidor):

| # | Activity | Ruta | Atributos del módulo | Tablas Room del catálogo | Filtros de la lista |
|---|----------|------|----------------------|--------------------------|---------------------|
| 1 | App | `/api/appointments` | doctorName, specialty, appointmentDateTime | tbl_especialidades, tbl_doctores | name, firstName, specialty, doctorName, date |
| 2 | Bid | `/api/bids` | articleCode, description, bidAmount, awarded, bidDateTime | tbl_articulos, tbl_incremento_minimo | name, firstName, articleCode, awarded |
| 3 | Cli | `/api/clients` | companyName, corporateId, province, canton, district, services | tbl_provincias, tbl_cantones, tbl_distritos, tbl_servicios | name, firstName, companyName, province, canton, district, service |
| 4 | Dash | `/api/dashboard` | contributionsTotal, month, year | tbl_tipos_aporte, tbl_ano_fiscal | name, firstName, year, month, minTotal |
| 5 | Ens | `/api/lab-tests` | policyNum, company, insuranceType, premium, startDate, expirationDate | tbl_empresas_aseguradoras, tbl_tipos_seguro | name, firstName, company, insuranceType, policyNum |
| 6 | Eve | `/api/events` | institution, venue, seatNum, eventType, dateTime | tbl_provincias, tbl_cantones, tbl_distritos, tbl_sedes_eventos | name, firstName, venue, eventType, institution, date |
| 7 | Exch | `/api/exchanges` | exchangeRate\*, amountToExchange, currencyType, bank, totalAmountToPay\*, dateTime | tbl_tasas_cambio, tbl_monedas, tbl_bancos | name, firstName, currencyType, bank, date |
| 8 | Fli | `/api/flights` | flightNumber, origin, destination, airline, passengers, dateTime | tbl_aeropuertos, tbl_aerolineas | name, firstName, origin, destination, airline, date |
| 9 | Inv | `/api/inventory` | productCode, productName, quantity, supplier, unitCost, dateTime | tbl_proveedores | name, firstName, productCode, productName, supplier, date |
| 10 | Lib | `/api/books` | reservedBooks, branch, resDate, retDate | tbl_sedes_biblioteca | name, firstName, branch, book, resDate |
| 11 | Lic | `/api/licenses` | licenseTypes, medicalCode, score, dateTime | tbl_tipos_licencia, tbl_vigencia_anos | name, firstName, licenseType, minScore |
| 12 | Mark | `/api/campaigns` | campaignName, channel, budget, actualExpense, active, startDate, endDate | tbl_canales_difusion, tbl_limites_presupuesto | name, firstName, channel, active, campaignName |
| 13 | Med | `/api/prescriptions` | medications, bloodPressure, weight, height, oxygen, dateTime | tbl_farmacos | name, firstName, medication, date |
| 14 | Notif | `/api/notifications` | title, message, priority, read | tbl_prioridades | name, firstName, priority, read, title |
| 15 | Pay | `/api/payroll` | position, grossSalary, extraHours, deductions\*, netSalary\* | tbl_puestos, tbl_porcentajes_ley | name, firstName, position, minSalary, maxSalary |
| 16 | Payen | `/api/insurance-payments` | policyNumber, insurer, premium, coverage | tbl_aseguradoras, tbl_coberturas_base | name, firstName, insurer, policyNumber |
| 17 | Pha | `/api/pharmacy-stock` | medicationTypes, totalAmount, dateTime | tbl_catalogos_medicamentos | name, firstName, medicationType, minAmount, date |
| 18 | Prod | `/api/products` | orderNum, selectedProducts, quantity, targetCompany, startDate, deliveryDate | tbl_empresas_destino | name, firstName, orderNum, targetCompany, product, deliveryDate |
| 19 | Recru | `/api/recruitment` | position, academicDegree, expYears, status | tbl_vacantes, tbl_grados_academicos | applicantName, firstName, position, academicDegree, minExpYears, status |
| 20 | Recy | `/api/recycling` | centerName, materialType, weightKg, pointsEarned\* | tbl_materiales_reciclables, tbl_puntos_kg | name, firstName, materialType, centerName |
| 21 | Rent | `/api/rentals` | province, canton, district, propertyCode, monthlyRent, deposit, startDate, endDate | tbl_provincias, tbl_cantones, tbl_distritos, tbl_propiedades | tenantName, firstName, province, canton, district, propertyCode, minRent, maxRent |
| 22 | Ship | `/api/shipments` | containerNum, containerType, temp, weight, product, dateTime | tbl_tipos_contenedor, tbl_productos_transporte | name, firstName, containerNum, containerType, product, date |
| 23 | Sin | `/api/sinpe-transactions` | recipientPhone, recipientName, amount, description, dateTime | tbl_bancos, tbl_limites_sinpe | name, firstName, originPhone, recipientPhone, date |
| 24 | Train | `/api/trainings` | courseName, instructor, hours, grade, approved\* | tbl_cursos, tbl_nota_minima | name, firstName, courseName, approved, instructor |
| 25 | Vac | `/api/vaccinations` | vaccineName, appliedDoses, totalDoses\*, nextDoseDate | tbl_catalogo_vacunas, tbl_intervalo_refuerzo | patientName, firstName, vaccineName, complete, nextDoseDate |
| 26 | Veh | `/api/vehicles` | vehicleId, rangeKm, initialBattery, finalBattery, brand, vehicleType, chargeDate | tbl_marcas, tbl_tipos_vehiculo | name, firstName, vehicleId, brand, vehicleType, date |
| 27 | Wat | `/api/water-readings` | province, canton, district, sector, meterNumber, previousReading, currentReading, consumptionM3\*, estimatedCost\* | tbl_provincias, tbl_cantones, tbl_distritos, tbl_tarifa_m3 | name, firstName, province, canton, district, sector, meterNumber |

`GET /api/{modulo}/catalog` devuelve **exactamente** esas tablas, en ese orden (una lista por `@Entity` de Room).
Los tipos de cambio (`tbl_tasas_cambio`) solo los devuelve Exch.

Algunas reglas usan además **datos de referencia** que valida la API y que **no** se devuelven en el catálogo
(la app usa valores fijos en la pantalla y la API responde el error si no son válidos):

| Activity | Datos de referencia | Uso |
|----------|---------------------|-----|
| Eve | `tbl_tipos_evento` | Valores válidos de `eventType` (Congreso Académico, Concierto, Conferencia, Taller, Feria) |
| Lib | `tbl_libros` | Valores válidos de `reservedBooks` (`chkBook1..3`: Don Quijote, Cien Años de Soledad, Mamita Yunai) |
| Prod | `tbl_productos` | Valores válidos de `selectedProducts` (`chkProdA..C`: Producto A, B, C) |
| Rent | `tbl_porcentaje_deposito` | Depósito mínimo: 50 % de la renta mensual |
| Wat | `tbl_sectores_medidor` | Sectores válidos de `sector` por provincia |

El `status` de Recru se valida con su lista fija (Recibido, Entrevistado, Contratado, Rechazado).

Ejemplo de cuerpo (`POST /api/appointments`), igual al JSON de la especificación:

```json
{
  "id": "101110222",
  "name": "Carlos",
  "firstName": "Ruiz",
  "lastName": "Mora",
  "phone": "88881122",
  "email": "carlos@gmail.com",
  "address": "San José, Central",
  "doctorName": "Dra. Ana López",
  "specialty": "Pediatría",
  "appointmentDateTime": "2027-04-15 10:30",
  "createdBy": "USR-001"
}
```

### Convenciones

- **recordId**: identifica cada registro. Lo genera la API en el `POST` con el prefijo de la Activity y un consecutivo
  (`APP-0001`, `EXCH-0002`, `WAT-0010`...); es la clave primaria en Room y el valor de `{recordId}` en
  `GET` / `PUT` / `DELETE`. No distingue mayúsculas y no cambia; un `recordId` enviado en el cuerpo se ignora. El
  consecutivo sigue después del mayor guardado.
- **id = cédula de la persona** (`txtId`, de 9 a 12 dígitos y sin guiones): **se puede repetir**, porque una persona puede
  tener varios registros en un módulo (varios cambios de divisas, citas, vuelos...). `GET /api/{modulo}?id={cédula}`
  devuelve todos los registros de una persona. En un `PUT` la cédula se puede corregir. Lo que una persona **no** puede
  repetir lo define cada módulo (ver [Registros por persona](#registros-por-persona-qué-no-se-puede-repetir)).
- **Persona**: `phone` / `originPhone` / `recipientPhone` con 8 dígitos; `email` con formato válido, se guarda en minúscula.
- **Fechas**: `YYYY-MM-DD`; fecha y hora: `YYYY-MM-DD HH:mm`, en la zona horaria del servidor.
- **Auditoría**: ver la sección siguiente.
- **Campos calculados** (`*` en la tabla: `exchangeRate`, `totalAmountToPay`, `netSalary`, `approved`, `consumptionM3`...): los calcula el servidor con los catálogos; si la app los envía, se ignoran.
- **Valores de catálogo**: se comparan sin distinguir mayúsculas ni tildes (`"pediatria"` = `"Pediatría"`) y se guardan con la ortografía oficial del catálogo.
- **Reglas de fecha** (cita, evento y vuelo futuros; oferta, ingreso, despacho, carga y Sinpe no futuros): se validan al crear y al cambiar la fecha, de modo que un registro antiguo se puede editar sin cambiar su fecha.
- **Errores**: ver más abajo.

### Registros por persona (qué no se puede repetir)

Una persona (cédula) puede tener varios registros en cada módulo. Estas reglas evitan los duplicados que no tienen
sentido (409 salvo que se indique otro código):

| Módulo | Se permite | No se permite | Código |
|--------|-----------|---------------|--------|
| App | Varias citas por paciente | Dos citas del paciente a la misma hora; dos citas de la misma especialidad el mismo día | `PATIENT_SCHEDULE_CONFLICT`, `APPOINTMENT_ALREADY_SCHEDULED` |
| Bid | Volver a ofertar por un artículo cuando otro lo superó | Superar la propia oferta cuando ya es la más alta | `BIDDER_ALREADY_WINNING` |
| Cli | Una persona de contacto con varias empresas | Repetir la cédula jurídica | `CORPORATE_ID_DUPLICATE` |
| Dash | Un registro por mes | Dos registros de la persona en el mismo mes y año | `CONTRIBUTION_ALREADY_REGISTERED` |
| Ens | Varias pólizas | Dos pólizas del mismo tipo con vigencias traslapadas; repetir `policyNum` | `POLICY_ALREADY_ACTIVE`, `POLICY_NUMBER_DUPLICATE` |
| Eve | Inscribirse en varios eventos | Inscribirse dos veces en el mismo evento (sede y fecha); un asiento ocupado | `ALREADY_REGISTERED_FOR_EVENT`, `SEAT_ALREADY_TAKEN` |
| Exch | **Varios cambios de divisas, también el mismo día** | Superar el **límite diario por persona y moneda** (`dailyLimit` de `tbl_monedas`: USD 2000, EUR 2000); registrar dos veces el mismo cambio (misma fecha y hora) | 400 `DAILY_EXCHANGE_LIMIT_EXCEEDED`, `EXCHANGE_ALREADY_REGISTERED` |
| Fli | Reservar varios vuelos | Reservar dos veces el mismo vuelo (número y día); un número de vuelo con otra ruta o aerolínea ese día | `PASSENGER_ALREADY_BOOKED`, `FLIGHT_NUMBER_CONFLICT` |
| Inv | Varios ingresos del mismo producto | Un `productCode` con otro nombre; dos ingresos del producto a la misma fecha y hora | `PRODUCT_CODE_CONFLICT`, `ENTRY_ALREADY_REGISTERED` |
| Lib | Varias reservas | Reservar un libro ya reservado en la misma sede en fechas traslapadas | `BOOK_ALREADY_RESERVED` |
| Lic | Varios trámites (renovaciones) | Usar dos veces el mismo dictamen médico (`medicalCode`) | `MEDICAL_CODE_DUPLICATE` |
| Mark | Repetir una campaña en otras fechas | La misma campaña en el mismo canal con fechas traslapadas | `CAMPAIGN_ALREADY_EXISTS` |
| Med | Varias recetas | Dos recetas del paciente a la misma fecha y hora | `PRESCRIPTION_ALREADY_REGISTERED` |
| Notif | Varias notificaciones | Dos notificaciones **sin leer** con el mismo título | `NOTIFICATION_ALREADY_PENDING` |
| Pay | **Un solo registro por empleado** (no hay periodo: se actualiza con `PUT`) | Registrar de nuevo al empleado | `EMPLOYEE_ALREADY_IN_PAYROLL` |
| Payen | Varias pólizas | Repetir `policyNumber` | `POLICY_NUMBER_DUPLICATE` |
| Pha | Varias ventas | Dos ventas a la persona a la misma fecha y hora | `SALE_ALREADY_REGISTERED` |
| Prod | Varias órdenes | Repetir `orderNum` | `ORDER_NUMBER_DUPLICATE` |
| Recru | Postularse a varios puestos | Postularse dos veces al mismo puesto | `ALREADY_APPLIED` |
| Recy | Varias entregas | (sin restricción) | |
| Rent | Varios alquileres | Un inmueble alquilado en fechas traslapadas | `PROPERTY_ALREADY_RENTED` |
| Ship | Varios envíos | Repetir `containerNum` | `CONTAINER_NUMBER_DUPLICATE` |
| Sin | Varias transferencias al día | Superar el límite diario por teléfono de origen; la misma transferencia dos veces (teléfonos, fecha y hora) | 400 `DAILY_LIMIT_EXCEEDED`, `TRANSFER_ALREADY_REGISTERED` |
| Train | Repetir un curso perdido | Registrar de nuevo un curso ya aprobado | `COURSE_ALREADY_APPROVED` |
| Vac | Varias vacunas | Dos registros de la misma vacuna (las dosis se actualizan con `PUT`) | `VACCINE_ALREADY_REGISTERED` |
| Veh | Varias cargas | Un vehículo de otra persona; dos cargas del vehículo a la misma fecha y hora | `VEHICLE_OWNER_MISMATCH`, `CHARGE_ALREADY_REGISTERED` |
| Wat | Varias lecturas de un medidor | Un medidor de otra persona; la misma lectura dos veces | `METER_OWNER_MISMATCH`, `READING_ALREADY_REGISTERED` |

### Auditoría (sección 1.5: quién crea y quién actualiza)

Todo `POST` y `PUT` de los 27 módulos **debe incluir `createdBy`** con el id del usuario logueado
(`user_session.userId` en Room, el `user.id` del login):

| Situación | Respuesta |
|-----------|-----------|
| Falta `createdBy` | 400 `VALIDATION_ERROR` (`data` incluye `{ "field": "createdBy", "message": "Campo requerido." }`) |
| `createdBy` es otro usuario que el del token | 400 `CREATED_BY_MISMATCH`: `createdBy ('USR-002') no coincide con el usuario de la sesión (USR-001).` |
| Sin autenticación (`AUTH_REQUIRED=false`) | Se usa el `createdBy` enviado |

Todo registro, en la respuesta y en `data/<modulo>.json`, termina con cuatro campos de auditoría:

| Campo | Se asigna en | Valor |
|-------|--------------|-------|
| `createdBy` | `POST` | El `createdBy` enviado (usuario del token), p. ej. `USR-001`; no cambia después |
| `createdAt` | `POST` | Fecha y hora del servidor `YYYY-MM-DD HH:mm:ss`; no cambia después |
| `updatedBy` | cada `PUT` exitoso | El `createdBy` enviado en el `PUT` (usuario de la última actualización); `null` si nunca se actualizó |
| `updatedAt` | cada `PUT` exitoso | Fecha y hora de la última actualización; `null` si nunca se actualizó |

```json
{
  "id": "101110222", "name": "Carlos", "...": "...", "appointmentDateTime": "2027-04-15 10:30",
  "createdBy": "USR-001", "createdAt": "2025-03-01 09:15:00",
  "updatedBy": "USR-002", "updatedAt": "2025-03-05 16:40:12"
}
```

- `USR-001` = estudiante, `USR-002` = profesor. `SYSTEM` identifica los datos iniciales de `npm run seed`.
- `createdAt`, `updatedBy` y `updatedAt` enviados por la app se ignoran; un `PUT` rechazado (400 / 409) no modifica nada.
- Filtros: `GET /api/{modulo}?createdBy=USR-001` o `?updatedBy=USR-002`.

### Respuestas de error

Toda respuesta con HTTP distinto de 200 / 201 usa el mismo sobre, con `responseCode` y `message` **nunca vacíos**
y el mensaje en español, listo para mostrarlo al usuario (sin detalles técnicos):

```json
{ "data": null, "responseCode": "RECORD_NOT_FOUND", "message": "No se encontró la cita con recordId 'APP-9999'." }
```

| HTTP | responseCode | Cuándo | message |
|------|--------------|--------|---------|
| 400 | `VALIDATION_ERROR` | Campos requeridos (incluido `createdBy`), tipo o formato inválido; el cuerpo no es un objeto JSON. `data` = `[{ field, message }]` | `Datos inválidos: id (Campo requerido.); ...` |
| 400 | `CREATED_BY_MISMATCH` | `createdBy` no es el usuario del token | `createdBy ('USR-002') no coincide con el usuario de la sesión (USR-001).` |
| 400 / 409 | Código de la regla (`DOCTOR_SPECIALTY_MISMATCH`, `EXCHANGE_ALREADY_REGISTERED`...) | Regla de negocio del módulo o registro repetido (ver [Registros por persona](#registros-por-persona-qué-no-se-puede-repetir)) | Explica la regla con los valores de la solicitud |
| 400 | `INVALID_FILTER` | Filtro de la lista con un valor del tipo incorrecto | `Filtro 'minSalary' inválido: se esperaba un número.` |
| 400 | `INVALID_JSON` | El cuerpo no es JSON válido | El cuerpo de la solicitud no es un JSON válido. |
| 400 | `INVALID_BODY` | El cuerpo no se pudo leer (p. ej. gzip dañado) | No se pudo leer el cuerpo de la solicitud. |
| 400 | `INVALID_URL` | La URL tiene un `%` mal codificado | La URL contiene caracteres mal codificados. |
| 401 | `UNAUTHORIZED` / `INVALID_TOKEN` / `TOKEN_EXPIRED` | Falta el token, no es válido o venció | (ver Swagger) |
| 401 | `INVALID_CREDENTIALS` | Login con usuario o contraseña incorrectos | Usuario o contraseña incorrectos. |
| 404 | `RECORD_NOT_FOUND` | `recordId` inexistente (GET, PUT, DELETE) | Nombra el registro y el `recordId` |
| 404 | `PROVINCE_NOT_FOUND` / `CANTON_NOT_FOUND` | Id territorial inexistente | Nombra el id |
| 404 | `ENDPOINT_NOT_FOUND` | Ruta o método inexistente | Endpoint no encontrado. |
| 413 | `PAYLOAD_TOO_LARGE` | Cuerpo de más de 100 KB | El cuerpo de la solicitud supera el tamaño máximo permitido (100 KB). |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Charset o `Content-Encoding` no soportado | El cuerpo debe enviarse como JSON en UTF-8 (Content-Type: application/json). |
| 500 | `INTERNAL_ERROR` | Error inesperado (se registra en el log del servidor) | Error interno del servidor. |

Orden de validación de un `POST` / `PUT`: campos y `createdBy` (400) → `createdBy` = usuario del token (400) →
reglas de negocio del módulo (400 / 409) → valores que no se pueden repetir (409).

Los códigos y mensajes generales están en [src/utils/httpErrors.js](src/utils/httpErrors.js). En Swagger, cada operación
muestra un ejemplo por cada código de error posible (incluida cada regla de negocio del módulo).
En Retrofit, el cuerpo de un error se lee con `response.errorBody()`.

### Reglas de negocio y cálculos

La tabla completa por módulo (regla y código de error) está en la descripción de cada `POST` / `PUT` en Swagger. Resumen:

| Módulo | Reglas y cálculos |
|--------|-------------------|
| App | `appointmentDateTime` posterior a ahora; el médico debe atender la especialidad; un médico no tiene dos citas a la misma hora (409); el paciente tampoco, ni dos citas de la misma especialidad el mismo día (409) |
| Bid | Primera oferta >= precio base; las siguientes > máxima previa + incremento mínimo; fecha no futura; una sola oferta adjudicada por artículo (409); no superar la propia oferta más alta (409) |
| Cli | Provincia / cantón / distrito en cascada; al menos un servicio de `tbl_servicios`; `corporateId` de 10 dígitos y único (409) |
| Dash | `month` 1-12; `year` = año fiscal activo de `tbl_ano_fiscal` (el actual); un registro por persona, mes y año (409) |
| Ens | Prima >= prima mínima del tipo de seguro; `expirationDate > startDate`; `policyNum` único (409); sin dos pólizas del mismo tipo traslapadas por persona (409) |
| Eve | Sede del catálogo y tipo de evento de los datos de referencia; `dateTime` posterior a ahora; un asiento por sede y fecha (409); una inscripción por persona y evento (409) |
| Exch | `exchangeRate` = tasa oficial de `tbl_tasas_cambio` para `currencyType` (USD, EUR); `totalAmountToPay = amountToExchange * exchangeRate`; límite diario **acumulado** por persona y moneda (`dailyLimit`: USD 2000, EUR 2000) |
| Fli | Aeropuertos y aerolínea del catálogo (por nombre o código); `origin != destination`; vuelo futuro; 1-9 pasajeros; una reserva por persona y vuelo; el número de vuelo mantiene su ruta ese día (409) |
| Inv | `quantity > 0`, `unitCost > 0`; proveedor del catálogo; ingreso no futuro; `productCode` con un solo nombre (409) |
| Lib | Libros de los datos de referencia `tbl_libros` (al menos uno); `retDate > resDate` y dentro del plazo de la sede (`maxLoanDays`); un libro no se reserva dos veces en fechas traslapadas (409) |
| Lic | Uno o varios tipos de `tbl_tipos_licencia`; `score > 65`; `medicalCode` único (409) |
| Mark | `budget` <= límite del canal; `endDate > startDate`; sin la misma campaña y canal en fechas traslapadas (409) |
| Med | Uno o varios medicamentos de `tbl_farmacos`; presión `sistólica/diastólica` con sistólica mayor |
| Notif | Prioridad de `tbl_prioridades`; mensaje de 10 a 500 caracteres |
| Pay | `deductions = grossSalary * Σ % de ley activos` (CCSS 10.67 %); `netSalary = grossSalary + extraHours * overtimeRate - deductions`; un registro por empleado (409) |
| Payen | `premium < coverage`; prima y cobertura >= las mínimas de la aseguradora; `policyNumber` único (409) |
| Pha | Tipos de medicamento de `tbl_catalogos_medicamentos`; despacho no futuro |
| Prod | Productos A / B / C (datos de referencia) y empresa destino del catálogo; `deliveryDate > startDate`; `orderNum` único (409) |
| Recru | Grado académico >= el exigido por la vacante; `status` Recibido / Entrevistado / Contratado / Rechazado; una postulación por persona y puesto (409) |
| Recy | `pointsEarned = weightKg * puntos por kg` del material |
| Rent | El inmueble debe estar en la provincia / cantón / distrito elegidos; `endDate > startDate`; `deposit >= 50 %` de la renta; sin contratos traslapados por inmueble (409) |
| Ship | Producto que requiere frío en contenedor refrigerado; `temp` en el rango y `weight` <= carga máxima del tipo; `containerNum` único (409) |
| Sin | Teléfonos de 8 dígitos y distintos; fecha no futura; límite diario **acumulado** por `originPhone` (100 000) |
| Train | `approved = grade >= 70` (tbl_nota_minima); un curso aprobado no se registra de nuevo (409) |
| Vac | `totalDoses` del catálogo; `appliedDoses <= totalDoses`; con el esquema incompleto `nextDoseDate` es obligatoria y futura; completo → `null`; un registro por paciente y vacuna (409) |
| Veh | Batería 0-100 y `finalBattery > initialBattery`; marca y tipo del catálogo; carga no futura; el vehículo pertenece a una persona (409) |
| Wat | Ubicación en cascada; sector de la provincia (datos de referencia); `consumptionM3 = currentReading - previousReading`; `estimatedCost = consumptionM3 * tarifa m³` de la provincia; el medidor pertenece a una persona y cada lectura se registra una vez (409) |

Con los catálogos incluidos, los JSON de ejemplo de la especificación dan exactamente los valores esperados
(por ejemplo, divisas: 100 USD = 51 550; planilla: deducciones 128 040 y neto 1 121 960; reciclaje: 125 puntos; agua: 17 500).

## Almacenamiento (archivos JSON)

- `data/<modulo>.json`: registros de cada módulo (`appointments.json`, `bids.json`…), identificados por `recordId`.
- Las escrituras son atómicas (archivo temporal + rename) y se serializan con un candado, así que las peticiones simultáneas no pierden datos.
- Los catálogos maestros, el territorio y los usuarios son datos de solo lectura versionados en el código: cada archivo de [src/modules/](src/modules/), [src/data/territory.js](src/data/territory.js) y [src/data/users.json](src/data/users.json).

`npm run seed` crea los archivos que falten con el JSON de ejemplo de cada módulo de la especificación (con `createdBy: "SYSTEM"`)
y completa los registros guardados por versiones anteriores: les asigna un `recordId` (en el orden del archivo) y los campos de
auditoría (`createdBy: "SYSTEM"`, los demás en `null`);
`npm run seed -- --force` restablece todos los archivos de datos (y borra el antiguo `data/sequences.json`, que ya no se usa).

## Estructura

```
src/
  app.js, server.js
  config/          env.js (JWT / auth), swagger.js
  data/            territory.js, shared.js (monedas, tipos de cambio, bancos), users.json
  modules/         un archivo por módulo: campos (persona + módulo), catálogos, filtros, reglas, cálculos, ejemplo
  services/        crudService (genérico), audit (createdBy / updatedBy), catalogService, authService, currencyService, territoryService, validation/fieldValidator
  repositories/    crudRepository (data/<modulo>.json)
  controllers/, routes/, middleware/ (auth, errores, 404)
  docs/openapi.js  genera el documento OpenAPI a partir de los módulos
scripts/           generate-docs.js, generate-postman.js, seed.js
```

Para agregar o cambiar una regla, se edita el archivo del módulo en `src/modules/`; la ruta, Swagger y Postman se derivan de él.
Después de cambiar un módulo ejecute `npm run generate` para regenerar `docs/swagger.yaml` y `postman_collection.json`
(un test falla si `docs/swagger.yaml` quedó desactualizado).

## Postman

Importe [postman_collection.json](postman_collection.json) y ajuste la variable `baseUrl` (por defecto `http://localhost:3000`).

- **00. Autenticación**: ejecútela primero. El login (solo token y usuario) guarda `{{token}}` y `{{userId}}`; el token se envía como Bearer en toda la colección. Incluye credenciales incorrectas, campos requeridos y llamadas sin token o con un token inválido.
- **00. Errores generales**: JSON mal formado, charset no soportado, URL mal codificada, endpoint inexistente.
- **00. Monedas**: tipos de cambio (`/api/currencies/rates`).
- **00. Territorio**: jerarquía y spinners en cascada.
- **01 a 27**: una carpeta por módulo, para el Collection Runner: catálogo, crear con la cédula en `id` y `createdBy` = `{{userId}}` (guarda el `recordId` generado), listar, filtrar, listar creados por mí (`createdBy`), listar por cédula (`?id=`), obtener por `recordId`, actualizar (verifica `updatedBy`), cuerpo vacío (incluye `createdBy` requerido), `createdBy` de otro usuario (400), **una petición por cada regla de negocio** (incluidas las de registros repetidos), **otro registro de la misma persona** (201, con su propio `recordId`) y su eliminación, eliminar y comprobar el 404. Cada carpeta crea su propio registro y lo elimina al final.

Cada petición tiene aserciones. Las fechas relativas (`futureDate`, `pastDateTime`…) se calculan antes de cada petición.

## Pruebas

```bash
npm test                 # todo, con cobertura
npm run test:unit
npm run test:integration
```

| Carpeta | Qué cubre |
|---------|-----------|
| `tests/unit/utils` | Fechas (meses, años bisiestos, días), texto, redondeo, JWT, contraseñas |
| `tests/unit/services` | Validador de campos, CrudService genérico (CRUD, `recordId` generado, filtros, orden, unicidad por campo / por día / condicional, la cédula se puede repetir, `createdBy` requerido y validado contra la sesión), auditoría y `npm run seed`, login, tipos de cambio, territorio |
| `tests/unit/modules` | Los 27 módulos: atributos de la persona, el catálogo devuelve exactamente las tablas de Room de la Activity (los datos de referencia no se devuelven), el JSON de la especificación (mismas propiedades y orden) reproduce sus cálculos, códigos documentados, reglas y cálculos con casos límite, y qué puede repetir una misma persona en cada módulo |
| `tests/unit/repositories`, `tests/unit/middleware` | Archivos JSON (transacciones, rollback, concurrencia, `recordId` consecutivo sin repetirse); auth, errores y 404 |
| `tests/integration/auth.api.test.js` | Login y protección con token |
| `tests/integration/territory.api.test.js` | Tipos de cambio y jerarquía territorial; el login no los devuelve; el territorio (Cli, Eve, Rent, Wat) y los tipos de cambio (solo Exch) en el catálogo de cada módulo que los necesita (y no en los demás) |
| `tests/integration/modules.api.test.js` | Los 27 módulos por HTTP: catálogo, ciclo CRUD completo por `recordId`, otro registro de la misma cédula (201) y los registros que no se pueden repetir (409), límite diario de divisas, persistencia en JSON, filtros, cada regla de negocio y auditoría (`createdBy` requerido y validado; crea `USR-001`, actualiza `USR-002`) |
| `tests/integration/errors.api.test.js` | Todas las respuestas de error (400, 401, 404, 409, 413, 415, 500) por HTTP: `responseCode` y `message` no vacíos, sin texto técnico, y documentados en Swagger para ese endpoint |
| `tests/integration/openapi.spec.test.js` | Contrato Swagger: `docs/swagger.yaml` al día, `$ref`, rutas documentadas = implementadas, códigos, ejemplos y respuestas reales contra los esquemas |
| `tests/integration/postman.collection.test.js` | Ejecuta toda la colección de Postman contra la app y verifica sus aserciones |

Los ejemplos de petición de las pruebas y de Postman están en [tests/fixtures/moduleSamples.js](tests/fixtures/moduleSamples.js).
Las pruebas de integración usan una carpeta de datos temporal; los archivos de `data/` nunca se modifican.
