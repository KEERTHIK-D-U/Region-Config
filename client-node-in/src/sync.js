const axios = require('axios');
const express = require('express');
const cors = require('cors');
const db = require('./db');

require('./initDb')

const SERVER_URL = 'http://localhost:3000';
const UNIQUE_ID = 'IN-GDPR';
const POLL_INTERVAL = 10000;
const CLIENT_PORT = 4001;


const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

app.get('/api/status', (req, res) => {
    db.get(
        'SELECT current_version, last_synced FROM client_state WHERE unique_id = ?',
        [UNIQUE_ID],
        (err, stateRow) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            const currentVersion = stateRow ? parseFloat(stateRow.current_version) : 0;
            const lastSynced = stateRow ? stateRow.last_synced : null;

            db.all(
                'SELECT name, value FROM configs WHERE unique_id = ? ORDER BY name',
                [UNIQUE_ID],
                (err, configRows) => {
                    if (err) {
                        return res.status(500).json({ error: err.message });
                    }
                    res.json({
                        unique_id: UNIQUE_ID,
                        current_version: currentVersion,
                        last_synced: lastSynced,
                        configs: configRows || [],
                        last_delta: global.lastDelta || null
                    });
                }
            );
        }
    );
})


app.post('/api/pin-version', async (req, res) => {
    try {
        const { targetVersion } = req.body;
        
        if (!targetVersion) {
            return res.status(400).json({ error: 'Target version required' });
        }

        const version = parseFloat(targetVersion);
        
        console.log(`\n Manual version change requested: → v${version}`);
        await switchToVersion(version);
        res.json({ 
            message: `Switched to version ${version}`,
            success: true 
        });
        
    } catch (error) {
        console.error('Error pinning version:', error);
        res.status(500).json({ error: error.message });
    }
});


app.listen(CLIENT_PORT, () => {
    console.log(`UI Server running on http://localhost:${CLIENT_PORT}`);
});

global.lastDelta = null;


const getCurrentVersion = () => {
    return new Promise((resolve, reject) => {
        db.get(
            'SELECT current_version FROM client_state WHERE unique_id = ?',
            [UNIQUE_ID],
            (err, row) => {
                if (err) {
                    reject(err);
                }
                else if (!row){
                    resolve(0);
                }
                else {
                    const version = parseFloat(row.current_version);
                    resolve(isNaN(version) ? 0 : version);
                }
            }
        )
    })
}


const updateClientVersion = (version) => {
    db.run(
        `UPDATE client_state
        SET current_version = ?,
        last_synced = datetime('now')
        WHERE unique_id = ?`,
        [version, UNIQUE_ID],
        (err) => {
            if (err) {
                console.error("Failed to update version:", err.message);
            } else {
                console.log(`Version updated to ${version}`);
            }
        }
    )
}

const getLatestVersionFromServer = async () => {
    try {
        let version = await getCurrentVersion();
        let latestFound = version;

        for (let v = version + 1; v<=version +10;v++){
            try{
                const response = await axios.get(
                    `${SERVER_URL}/regulation/${UNIQUE_ID}/snapshot/${v}`
                );
                if (response.status === 200){
                    latestFound = v;
                }
            } catch (error){
                break;
            }
        }
        return latestFound;
    }
    catch (error) {
        console.error("Error fetching latest version: ", error.message);
        return await getCurrentVersion();
    }
};

const applyDelta = (changes) => {
    if(!Array.isArray(changes) || changes.length === 0){
        console.log("No changes to apply");
        return;
    }

    console.log(`Applying ${changes.length} chnages...`);

    changes.forEach(change=>{
        const {operation, name, newValue} = change;

        if (operation === "INSERT" || operation === "UPDATE"){
            db.run(
                `INSERT INTO configs (unique_id, name, value) VALUES (?,?,?)
                ON CONFLICT(unique_id, name)
                DO UPDATE SET value = excluded.value`,
                [UNIQUE_ID, name, newValue],
                err => {
                    if (err) {
                        console.error(`Failed applying ${operation} for ${name}:`, err.message);
                    }
                    else {
                        console.log(`${operation} : ${name} = ${newValue}`);
                    }
                }
            );
            }
            else if (operation === 'DELETE'){
                db.run(
                    `DELETE FROM configs WHERE unique_id = ? AND name = ?`,
                    [UNIQUE_ID, name],
                    err => {
                        if (err) {
                            console.error(`Failed applying DELETE for ${name}:`, err.message);
                        }
                        else {
                            console.log(`DELETE: ${name}`);
                         }
                }
            );
        }
    });
};

const getFullSnapshot = async (version) => {
    try{
        console.log(`Fetching full snapshot for version ${version}....`);

        const response = await axios.get(
            `${SERVER_URL}/regulation/${UNIQUE_ID}/snapshot/${version}`
        );

        const {rights} = response.data;

        if (!rights || rights.length === 0){
            console.log("No Rigths in snapshot");
            return;
        }

        console.log(`Loading ${rights.length} rights......`);

        rights.forEach(right => {
            db.run(
                `INSERT INTO configs (unique_id, name, value) VALUES (?, ?, ?)
                 ON CONFLICT(unique_id, name) DO UPDATE SET value = excluded.value`,
                [UNIQUE_ID, right.name, right.value],
                (err) => {
                    if (err) {
                        console.error(`Error Loading ${right.name}:`, err.message);
                    }
                    else {
                        console.log(`Loaded ${right.name} = ${right.value}`);
                    }
                }
            )
        })
    }
    catch (error) {
        console.error('Error getting snapshot:', error.message);
    }
}


const switchToVersion = async (targetVersion) => {
    try {
        const currentVersion = await getCurrentVersion();

        console.log(`Switching from v${currentVersion} to v${targetVersion}`);

        if (targetVersion === currentVersion) {
            console.log("Already on target version");
            return;
        }

        if (targetVersion < currentVersion) {
            console.log("Rolling back to previous version...");
            await getFullSnapshot(targetVersion);
            global.lastDelta = {
                type: 'ROLLBACK',
                from: currentVersion,
                to: targetVersion,
                message: `Rolled back from v${currentVersion} to v${targetVersion}`
            };
        } else {
            console.log("Upgrading to newer version...");

            const deltaResponse = await axios.post(
                `${SERVER_URL}/regulation/${UNIQUE_ID}/delta`,
                {
                    fromVersion: currentVersion,
                    toVersion: targetVersion
                }
            );

            const { changes } = deltaResponse.data;
            global.lastDelta = {
                type: 'UPGRADE',
                from: currentVersion,
                to: targetVersion,
                changes: changes || []
            };

            if (changes && changes.length > 0) {
                await applyDelta(changes);
            } else {
                console.log("No changes between versions");
            }
        }

        await updateClientVersion(targetVersion);
        console.log(`Successfully switched to v${targetVersion}`);

    } catch (error) {
        console.error("Error switching version:", error.message);
        throw error;
    }
};




const sync = async () => {
    try {
        console.log("\n Checking for updates....");

        const currentVersion = await getCurrentVersion();
        const latestVersion = await getLatestVersionFromServer();

        console.log(`Current Version: ${currentVersion}`);
        console.log(`Latest Versiom: ${latestVersion}`);

        if (latestVersion <= currentVersion) {
            console.log("Already using latest version");
            return;
        }

        console.log(`Updating Available: v${currentVersion} to v${latestVersion}....`);

        if (currentVersion === 0){
            await getFullSnapshot(latestVersion);
        }
        else {
            console.log(`Fetching delta : v${currentVersion} to v${latestVersion}....`)

            const deltaResponse = await axios.post(
                `${SERVER_URL}/regulation/${UNIQUE_ID}/delta`,
                {
                    fromVersion: currentVersion,
                    toVersion: latestVersion
                }
            );

            const {changes} = deltaResponse.data;

            if (changes && changes.length > 0){
                applyDelta(changes);
            }
            else{
                console.log("No Changes btw two versions")
            }
        }

        updateClientVersion(latestVersion);

        console.log(`successfully updated to v${latestVersion}`);

    }
    catch (error){
        console.error("Error during sync:",error.message);
    }
}



const showCurrentConfigs = () => {
    db.all(
        'SELECT name, value FROM configs WHERE unique_id = ?',
        [UNIQUE_ID],
        (err, rows) => {
            if (err) {
                console.error("Error fetching configs:",err.message);
            }
            else if (rows && rows.length > 0){
                console.log("\n Current Configurations:")
                rows.forEach(row => {
                    console.log(`${row.name} = ${row.value}`);
                })
            }
            else {
                console.log("\n No Configs loaded yet")
            }
        }
    )
}


console.log('RegionConfig Client {IN-GDPR} Started');
console.log(`Tracking: ${UNIQUE_ID}`);
console.log(`Server: ${SERVER_URL}`);
console.log(`Poll interval: ${POLL_INTERVAL / 1000}s\n`);
console.log(`UI: http://localhost:${CLIENT_PORT}\n`);


sync().then(() => {
    showCurrentConfigs();
});


setInterval(() => {
    sync().then(() => {
        showCurrentConfigs();
    });
}, POLL_INTERVAL);


// Old Code

// const axios = require('axios');
// const db = require('./db');

// const serverUrl = 'http://localhost:3000';
// const region = 'US';
// const poolInterval = 10000;

// const getCurrentVersion = () => {
//     return new Promise((resolve, reject)=>{
//         db.get ('SELECT current_version FROM client_state WHERE region = ?', [region],
//             (err,row)=> {
//                 if (err){
//                     reject(err);
//                 }
//                 else if (!row) {
//                     resolve(0);
//                 }

//                 else {
//                     const version = parseFloat(row.current_version);
//                     resolve(isNaN(version) ? 0 : version);
//                 }
//             }
//          );
//     });  
// };


// const updateClientVersion = (version) => {
//             db.run(`INSERT INTO client_state (region, current_version) VALUES (?, ?)
//                 ON CONFLICT(region)
//                 DO UPDATE SET current_version = excluded.current_version`,
//                 [region, version],
//             (err) => {
//                 if (err){
//                     console.error("Failed to update version:", err.message);
//                 }
//             });
// }


// const applyDelta = (changes) => {
//     changes.forEach(change => {
//         db.run (
//             `INSERT INTO configs (config_key, config_value) VALUES (?, ?)
//             ON CONFLICT(config_key)
//             DO UPDATE SET config_value = excluded.config_value`,
//             [change.key, change.newValue],
//             (err) => {
//                 if (err) {
//                     console.error("SQLite Insert Error:", err.message);
//                 } else {
//                     console.log("Updated key:", change.key);
//                 }
//             }
//         );
//     });
// }


// const sync = async () => {
//     try {
//         console.log("Checking for Updates.............");

//         const currentVersion = await getCurrentVersion();

//         const latestRes = await axios.get(`${serverUrl}/configs/latest/${region}`
//         );

//         const latest = parseFloat(latestRes.data.latestVers);
//         const current = parseFloat(currentVersion);

//         if (latest <= current) {
//             console.log(`Already running on latest version (v${current})`);
//             return;
//         }

//         console.log(`Updating from version ${current} to ${latest}`);

//         const deltaRes = await axios.post(
//             `${serverUrl}/configs/comparedelta`,
//             {
//                 region: region,
//                 fromVersion: current,
//                 toVersion: latest
//             }
//         );

//         const changes = deltaRes.data.changes;

//         if (Array.isArray(changes) && changes.length > 0) {
//             applyDelta(changes);
//         }

//         updateClientVersion(latest);

//         console.log(`Now running on version ${latest}`);

//     } catch (error) {
//         console.error("Error during sync:", error.message);
//     }
// };



// sync();

// setInterval(sync, poolInterval);