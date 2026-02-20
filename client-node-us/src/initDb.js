// const db = require('./db');

// db.run(
//     `CREATE TABLE IF NOT EXISTS configs(
//     config_key TEXT PRIMARY KEY,
//     config_value TEXT)`
// )

// db.run(
//     `CREATE TABLE IF NOT EXISTS client_state(
//     region TEXT PRIMARY KEY,
//     current_version REAL)`,
//     () => {
//         console.log('Tables created successfully');
//         db.close();
//     }
// );


const db = require('./db');

const initDb = () => {
    db.run(
        `CREATE TABLE IF NOT EXISTS client_state(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        unique_id TEXT UNIQUE NOT NULL,
        region TEXT NOT NULL,
        current_version NUMERIC DEFAULT 0,
        last_synced TIMESTAMP
        )`,
        (err) => {
            if(err){
                console.error("Failed to create clinet_state table",err.message);
            }
            else {
                console.log("client_state table created success")
            }
        });

        db.run(
            `CREATE TABLE IF NOT EXISTS configs(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            unique_id TEXT NOT NULL,
            name TEXT NOT NULL,
            value TEXT,
            UNIQUE(unique_id,name)
            )`,
            (err) => {
                if (err){
                    console.error("Failed to create configs tab",err.message);
                }
                else {
                    console.log("Configs tab creates");
                }
            }
        );
        

        db.run(
            `INSERT OR IGNORE INTO client_state (unique_id, region, current_version)
            VALUES ('US-GDPR','US',0)`,
            (err)=>{
                if(err){
                    console.error("Failed to insert defeault state:",err.message);
                }
                else{
                    console.log("Default state imported");
                }
            }
        )
};

initDb();

module.exports = initDb;