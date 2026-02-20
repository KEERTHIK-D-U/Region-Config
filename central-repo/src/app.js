const express = require('express');
const pool  = require('./config/db');
const configRoutes = require('./routes/config.routes');
const authRoutes = require('./routes/auth.routes');
const regulationRoutes = require('./routes/regulation.routes');

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.text());


app.use('/configs', configRoutes);
app.use('/auth', authRoutes);
app.use('/', regulationRoutes);


app.get('/health', (req, res) => {
    res.send('OK');
});
app.get('/db-test', async (req, res) => {
    try {
        const result = await pool.query('SELECT NOW()');
        res.json({
            message: 'Database connection successful',
            time: result.rows[0]
        });
    } catch (error) { 
        console.error(error);
        res.status(500).json({ message: 'Database connection failed' });
    }
});


module.exports = app;