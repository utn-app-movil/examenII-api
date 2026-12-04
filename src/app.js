require('dotenv').config();

const express = require('express');

const taskRoutes = require('./routes/taskRoutes');
const productRoutes = require('./routes/productRoutes');
const peopleRoutes = require('./routes/peopleRoutes');
const setupSwagger = require('./config/swagger');

const errorMiddleware = require('./middleware/errorMiddleware');
const notFoundMiddleware = require('./middleware/notFoundMiddleware');

const app = express();

app.use(express.json());

setupSwagger(app);

app.get('/', (req, res) => res.redirect('/swagger'));

app.use('/api/tasks', taskRoutes);
app.use('/api/products', productRoutes);
app.use('/api/people', peopleRoutes);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

module.exports = app;
