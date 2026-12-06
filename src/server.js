const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Examen II API running on port ${PORT} (Swagger: http://localhost:${PORT}/swagger)`);
});
