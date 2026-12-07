require('dotenv').config();

const express = require('express');

const modules = require('./modules');
const authRoutes = require('./routes/authRoutes');
const territoryRoutes = require('./routes/territoryRoutes');
const currencyRoutes = require('./routes/currencyRoutes');
const createCrudRouter = require('./routes/crudRouter');
const setupSwagger = require('./config/swagger');

const authMiddleware = require('./middleware/authMiddleware');
const errorMiddleware = require('./middleware/errorMiddleware');
const notFoundMiddleware = require('./middleware/notFoundMiddleware');

const app = express();

// Limit stated in the PAYLOAD_TOO_LARGE message (src/utils/httpErrors.js)
app.use(express.json({ limit: '100kb' }));

setupSwagger(app);

app.get('/', (req, res) => res.redirect('/swagger'));

// Public
app.use('/api/auth', authRoutes);

// Everything else under /api requires the login token
app.use('/api', authMiddleware);
app.use('/api/territory', territoryRoutes);
app.use('/api/currencies', currencyRoutes);

for (const def of modules) {
    app.use(`/api/${def.path}`, createCrudRouter(def));
}

app.use(notFoundMiddleware);
app.use(errorMiddleware);

module.exports = app;
