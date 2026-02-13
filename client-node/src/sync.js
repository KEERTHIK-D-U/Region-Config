const axios = require('axios');
const db = require('./db');

const serverUrl = 'http://localhost:3000';
const region = 'EU';
const poolInterval = 10000;

const getCurrentVersion = () => {
    return new Promise((resolve, reject)=>{
        db.get ('SELECT current_version FROM client_state WHERE region = ?', [region],
            (err,row)=> {
                if (err){
                    reject(err);
                }
                else if (!row) {
                    resolve(0);
                }

                else {
                    const version = parseFloat(row.current_version);
                    resolve(isNaN(version) ? 0 : version);
                }
            }
         );
    });  
};


const updateClientVersion = (version) => {
            db.run(`INSERT INTO client_state (region, current_version) VALUES (?, ?)
                ON CONFLICT(region)
                DO UPDATE SET current_version = excluded.current_version`,
                [region, version],
            (err) => {
                if (err){
                    console.error("Failed to update version:", err.message);
                }
            });
}


const applyDelta = (changes) => {
    changes.forEach(change => {
        db.run (
            `INSERT INTO configs (config_key, config_value) VALUES (?, ?)
            ON CONFLICT(config_key)
            DO UPDATE SET config_value = excluded.config_value`,
            [change.key, change.newValue],
            (err) => {
                if (err) {
                    console.error("SQLite Insert Error:", err.message);
                } else {
                    console.log("Updated key:", change.key);
                }
            }
        );
    });
}


const sync = async () => {
    try {
        console.log("Checking for Updates.............");

        const currentVersion = await getCurrentVersion();

        const latestRes = await axios.get(`${serverUrl}/configs/latest/${region}`
        );

        const latest = parseFloat(latestRes.data.latestVers);
        const current = parseFloat(currentVersion);

        if (latest <= current) {
            console.log(`Already running on latest version (v${current})`);
            return;
        }

        console.log(`Updating from version ${current} to ${latest}`);

        const deltaRes = await axios.post(
            `${serverUrl}/configs/comparedelta`,
            {
                region: region,
                fromVersion: current,
                toVersion: latest
            }
        );

        const changes = deltaRes.data.changes;

        if (Array.isArray(changes) && changes.length > 0) {
            applyDelta(changes);
        }

        updateClientVersion(latest);

        console.log(`Now running on version ${latest}`);

    } catch (error) {
        console.error("Error during sync:", error.message);
    }
};



sync();

setInterval(sync, poolInterval);