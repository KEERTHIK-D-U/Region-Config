const axios = require('axios');
const db = require('./db');

const serverUrl = 'http://localhost:3000';
const region = 'US';
const poolInterval = 10000;

const getCurrentVersion = () => {
    return new Promise((resolve, reject)=>{
        db.get ('SELECT current_version FROM client_state WHERE region = ?', [region],
            (err,row)=> {
                if (err){
                    reject(err);
                }
                else{
                    resolve(row?Number(row.current_version) :0);
                }
            }
         );
    });  
};


const updateClientVersion = (version) => {
            db.run('INSERT INTO client_state (region, current_version) VALUES (?, ?)',
                [region, version]);
}


const applyDelta = (changes) => {
    changes.forEach(change => {
        db.run (
            `INSERT INTO configs (config_key, config_value) VALUES (?, ?)
            ON CONFLICT(config_key)
            DO UPDATE SET config_value = excluded.config_value`,
            [change.key, change.newValue]
        );
    });
}


const sync = async() => {
    try {
        console.log("Checking for Updates.............")

        const currentVersion = await getCurrentVersion();

        const latestRes = await axios.get(`${serverUrl}/configs/latest/${region}`);

        const latestVersion = latestRes.data.latestVers;
        
        if (latestVersion === currentVersion){
            console.log("Already up to date");
            return;
        }

        console.log(`New version available: ${currentVersion} -> ${latestVersion}`);


        const deltaRes = await axios.post(
            `${serverUrl}/configs/comparedelta`,
            {   
                region: region,
                fromVersion: currentVersion,
                toVersion: latestVersion
            }
        );

        const changes = deltaRes.data.changes;

        if (Array.isArray(changes)){
        applyDelta(changes);
        }
        updateClientVersion(latestVersion);

        console.log("Update Sucessful",latestVersion);

    }
    catch (error){
        console.error("Error during sync:", error.message);
    }
};


sync();

setInterval(sync, poolInterval);