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

Respuesta (`data`): `token` (JWT HS256), `user` (`id`, `name`, `email`, `role`) y `catalogs`
(`currencies` con `code`/`rate` y `provinces`) para las tablas `user_session` y `master_catalogs` de Room.

Usuarios de prueba ([src/data/users.json](src/data/users.json), contraseñas con hash scrypt):

| Usuario | Contraseña | Rol |
|---------|------------|-----|
| `estudiante@utn.ac.cr` | `Password123!` | ADMIN |
| `profesor@utn.ac.cr` | `Password123!` | USER |

Todas las demás rutas `/api/*` requieren `Authorization: Bearer <token>`
(401 `UNAUTHORIZED`, `INVALID_TOKEN` o `TOKEN_EXPIRED`).

## Catálogo territorial

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/territory/hierarchy` | `{ provinces, cantons, districts }`: 7 provincias, 84 cantones, 491 distritos en listas planas, listas para `tbl_provincias`, `tbl_cantones` (`provinceId`) y `tbl_distritos` (`cantonId`) |
| GET | `/api/territory/provinces` | Provincias |
| GET | `/api/territory/provinces/{provinceId}/cantons` | Cantones de una provincia |
| GET | `/api/territory/cantons/{cantonId}/districts` | Distritos de un cantón |

Los ids siguen la numeración del INEC: provincia `1`, cantón `102`, distrito `10203`.

## Módulos

Cada módulo expone los mismos endpoints:

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/{modulo}/catalog` | Catálogo maestro: una lista por tabla de Room. Llamarlo al abrir la Activity y hacer `@Upsert`. |
| GET | `/api/{modulo}?filtro=valor` | Lista (filtros combinables, ver Swagger) |
| GET | `/api/{modulo}/{id}` | Un registro |
| POST | `/api/{modulo}` | Crear (201) |
| PUT | `/api/{modulo}/{id}` | Actualizar; acepta cuerpo completo o parcial |
| DELETE | `/api/{modulo}/{id}` | Eliminar; devuelve el registro eliminado |

| # | Activity | Ruta | Tablas Room del catálogo | Filtros de la lista |
|---|----------|------|--------------------------|---------------------|
| 1 | App | `/api/appointments` | tbl_especialidades, tbl_doctores | specialty, name, doctorName, date |
| 2 | Bid | `/api/bids` | tbl_articulos, tbl_incremento_minimo | articleCode, awarded, name |
| 3 | Cli | `/api/clients` | tbl_provincias, tbl_cantones, tbl_distritos, tbl_servicios | province, companyName, service |
| 4 | Dash | `/api/dashboard` | tbl_tipos_aporte, tbl_ano_fiscal | month, year, name |
| 5 | Ens | `/api/lab-tests` | tbl_tipos_ensayo, tbl_rangos_tolerancia | approved, testName, sampleCode |
| 6 | Eve | `/api/events` | tbl_provincias, tbl_sedes_eventos, tbl_categorias_evento | eventDate, location, province |
| 7 | Exch | `/api/exchanges` | tbl_monedas, tbl_tasas_cambio | originCurrency, targetCurrency |
| 8 | Fli | `/api/flights` | tbl_aeropuertos, tbl_modelos_avion | origin, destination |
| 9 | Inv | `/api/inventory` | tbl_categorias_prod, tbl_bodegas | category, lowStock, warehouse, productName |
| 10 | Lib | `/api/books` | tbl_generos_literarios, tbl_politica_prestamo | genre, author, title |
| 11 | Lic | `/api/licenses` | tbl_tipos_licencia, tbl_vigencia_anos | licenseType, idCard |
| 12 | Mark | `/api/campaigns` | tbl_canales_difusion, tbl_limites_presupuesto | channel, active, campaignName |
| 13 | Med | `/api/prescriptions` | tbl_farmacos, tbl_vias_administracion | patientName, requiresPrescription, medication |
| 14 | Notif | `/api/notifications` | tbl_prioridades, tbl_canales_envio | priority, read |
| 15 | Pay | `/api/payroll` | tbl_puestos, tbl_porcentajes_ley | position, minSalary, maxSalary, employeeName |
| 16 | Payen | `/api/insurance-payments` | tbl_aseguradoras, tbl_coberturas_base | insurer, insuredName |
| 17 | Pha | `/api/pharmacy-stock` | tbl_laboratorios, tbl_condiciones_almacen | drugName, expired, storageCondition |
| 18 | Prod | `/api/products` | tbl_categorias_prod, tbl_tarifas_iva | category, minPrice, maxPrice, name |
| 19 | Recru | `/api/recruitment` | tbl_vacantes, tbl_grados_academicos | position, minExpYears, status |
| 20 | Recy | `/api/recycling` | tbl_materiales_reciclables, tbl_puntos_kg | materialType, centerName |
| 21 | Rent | `/api/rentals` | tbl_provincias, tbl_propiedades, tbl_porcentaje_deposito | province, propertyCode, minRent, maxRent, tenantName |
| 22 | Ship | `/api/shipments` | tbl_provincias, tbl_cantones, tbl_distritos, tbl_tarifas_envio | province, status, recipient |
| 23 | Sin | `/api/sinpe-transactions` | tbl_bancos, tbl_limites_sinpe | phone, originPhone, date |
| 24 | Train | `/api/trainings` | tbl_cursos, tbl_nota_minima | courseName, instructor, approved |
| 25 | Vac | `/api/vaccinations` | tbl_catalogo_vacunas, tbl_intervalo_refuerzo | vaccineName, patientName |
| 26 | Veh | `/api/vehicles` | tbl_marcas, tbl_combustibles | brand, fuelType |
| 27 | Wat | `/api/water-readings` | tbl_provincias, tbl_sectores_medidor, tbl_tarifa_m3 | province, sector, meterNumber |

Algunos catálogos incluyen tablas adicionales de apoyo (`tbl_estados_postulacion`, `tbl_estados_envio`).

### Convenciones

- **Ids**: los asigna el servidor con el prefijo del módulo (`APP-001`, `BID-102`…). Son incrementales y nunca se reutilizan (contador en `data/sequences.json`).
- **Fechas**: `YYYY-MM-DD`; fecha y hora: `YYYY-MM-DD HH:mm`, en la zona horaria del servidor.
- **Campos calculados** (por ejemplo `finalPrice`, `netSalary`, `approved`, `expirationDate`, `shippingCost`): los calcula el servidor con los catálogos; si la app los envía, se ignoran.
- **Valores de catálogo**: se comparan sin distinguir mayúsculas ni tildes (`"pediatria"` = `"Pediatría"`) y se guardan con la ortografía oficial del catálogo.
- **Reglas de fecha futura** (cita, evento, vencimiento): se validan al crear y al cambiar la fecha, de modo que un registro antiguo se puede editar sin cambiar su fecha.
- **Errores**: `400 VALIDATION_ERROR` (en `data` va la lista `[{ field, message }]`), `400` / `409` con el código de cada regla de negocio, `404 RECORD_NOT_FOUND`, `400 INVALID_FILTER`, `400 INVALID_JSON`.

### Reglas de negocio y cálculos

La tabla completa por módulo (regla y código de error) está en la descripción de cada `POST` / `PUT` en Swagger. Resumen de cálculos:

| Módulo | Cálculo |
|--------|---------|
| Ens | `approved = min <= resultValue <= max` (tbl_rangos_tolerancia) |
| Exch | CRC→USD `monto / tasa`, USD→CRC `monto * tasa` (en general `monto * tasa(origen) / tasa(destino)`), 2 decimales |
| Fli | `seatsAvailable = capacidad del modelo - totalPassengers` (si se indica `aircraftModel`) |
| Inv | `lowStockAlert = currentStock <= minStock` |
| Lib | `loanDays` según el género (tbl_politica_prestamo) |
| Lic | `expirationDate = issueDate + años de vigencia` del tipo |
| Med | `dosesPerDay = 24 / intervalHours` |
| Pay | `deductions = grossSalary * Σ % de ley activos`; `netSalary = grossSalary + extraHours * overtimeRate - deductions` (CCSS 10.67 % activa; Renta inactiva) |
| Pha | `expired = expirationDate <= hoy` (se recalcula en cada lectura) |
| Prod | `finalPrice = price + price * taxRate / 100` |
| Recy | `pointsEarned = weightKg * puntos por kg` |
| Rent | `totalDays = endDate - startDate`; `deposit >= 50 % de monthlyRent` |
| Ship | `shippingCost = baseRate + weightKg * extraKgRate` de la provincia |
| Sin | `sinpeDateTime` = ahora; límite diario **acumulado** por teléfono de origen (100 000) |
| Train | `approved = grade >= 70` (tbl_nota_minima) |
| Vac | `totalDoses` del catálogo; `nextDoseDate = hoy + meses de refuerzo` |
| Wat | `consumptionM3 = currentReading - previousReading`; `estimatedCost = consumptionM3 * tarifa m³` de la provincia |

Con los catálogos incluidos, los JSON de ejemplo de la especificación dan exactamente los valores esperados
(por ejemplo, planilla: deducciones 128 040 y neto 1 121 960; agua: 17 500).

## Almacenamiento (archivos JSON)

- `data/<modulo>.json`: registros de cada módulo (`appointments.json`, `bids.json`…).
- `data/sequences.json`: último id emitido por módulo.
- Las escrituras son atómicas (archivo temporal + rename) y se serializan con un candado, así que las peticiones simultáneas no pierden datos.
- Los catálogos maestros, el territorio y los usuarios son datos de solo lectura versionados en el código: cada archivo de [src/modules/](src/modules/), [src/data/territory.js](src/data/territory.js) y [src/data/users.json](src/data/users.json).

`npm run seed` crea los archivos que falten con el JSON de ejemplo de cada módulo de la especificación;
`npm run seed -- --force` restablece todos los archivos de datos.

## Estructura

```
src/
  app.js, server.js
  config/          env.js (JWT / auth), swagger.js
  data/            territory.js, shared.js (monedas, categorías), users.json
  modules/         un archivo por módulo: campos, catálogos, filtros, reglas, cálculos, ejemplo
  services/        crudService (genérico), catalogService, authService, territoryService, validation/fieldValidator
  repositories/    crudRepository (data/<modulo>.json + ids)
  controllers/, routes/, middleware/ (auth, errores, 404)
  docs/openapi.js  genera el documento OpenAPI a partir de los módulos
scripts/           generate-docs.js, generate-postman.js, seed.js
```

Para agregar o cambiar una regla, se edita el archivo del módulo en `src/modules/`; la ruta, Swagger y Postman se derivan de él.
Después de cambiar un módulo ejecute `npm run generate` para regenerar `docs/swagger.yaml` y `postman_collection.json`
(un test falla si `docs/swagger.yaml` quedó desactualizado).

## Postman

Importe [postman_collection.json](postman_collection.json) y ajuste la variable `baseUrl` (por defecto `http://localhost:3000`).

- **00. Autenticación**: ejecútela primero. El login guarda `{{token}}`, que se envía como Bearer en toda la colección. Incluye credenciales incorrectas, campos requeridos y llamadas sin token o con un token inválido.
- **00. Territorio**: jerarquía y spinners en cascada.
- **01 a 27**: una carpeta por módulo, para el Collection Runner: catálogo, crear, listar, filtrar, obtener, actualizar, cuerpo vacío, **una petición por cada regla de negocio**, eliminar y comprobar el 404. Cada carpeta crea su propio registro y lo elimina al final.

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
| `tests/unit/services` | Validador de campos, CrudService genérico (CRUD, filtros, orden, unicidad, ids), login, territorio |
| `tests/unit/modules` | Los 27 módulos: tablas de Room de la especificación, el ejemplo de la especificación reproduce sus cálculos, códigos documentados, y reglas y cálculos con casos límite |
| `tests/unit/repositories`, `tests/unit/middleware` | Archivos JSON (transacciones, rollback, concurrencia, secuencias); auth, errores y 404 |
| `tests/integration/auth.api.test.js` | Login y protección con token |
| `tests/integration/territory.api.test.js` | Endpoints territoriales |
| `tests/integration/modules.api.test.js` | Los 27 módulos por HTTP: catálogo, ciclo CRUD completo, persistencia en JSON, filtros y cada regla de negocio |
| `tests/integration/openapi.spec.test.js` | Contrato Swagger: `docs/swagger.yaml` al día, `$ref`, rutas documentadas = implementadas, códigos, ejemplos y respuestas reales contra los esquemas |
| `tests/integration/postman.collection.test.js` | Ejecuta toda la colección de Postman contra la app y verifica sus aserciones |

Los ejemplos de petición de las pruebas y de Postman están en [tests/fixtures/moduleSamples.js](tests/fixtures/moduleSamples.js).
Las pruebas de integración usan una carpeta de datos temporal; los archivos de `data/` nunca se modifican.
