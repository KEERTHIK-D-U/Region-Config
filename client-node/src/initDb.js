const db = require('./db');

db.run(
    `CREATE TABLE IF NOT EXISTS configs(
    config_key TEXT PRIMARY KEY,
    config_value TEXT)`
)

db.run(
    `CREATE TABLE IF NOT EXISTS client_state(
    region TEXT PRIMARY KEY,
    current_version REAL)`,
    () => {
        console.log('Tables created successfully');
        db.close();
    }
);