const pool = require('../config/db');

const getConfigsByRegion = async (region) =>{
    const query = `
    SELECT config_key, config_value,status,version
    From configs
    WHERE region = $1
    ORDER BY created_at; `;

    const result = await pool.query(query, [region]);
    return result.rows;
};


const insertRCConfig = async (region, configs) => {
    for (let i=0; i<configs.length; i++) {
        const item = configs[i];

        await pool.query(
            'INSERT INTO configs (config_key, config_value, region, status, version) VALUES ($1, $2, $3, $4, $5)',
            [item.key, item.value, region, 'RC',item.version]
        );
    }
};

const promoteRCToRelease = async (region, version) => {
    
    const query = `UPDATE configs 
    SET status = 'RELEASED'
    WHERE region = $1 AND version = $2 AND status = 'RC'`;

    await pool.query(query, [region, version]);

};


const getConfigByRegionAndVersion = async (region, version) => {
    const query = ` 
    SELECT config_key, config_value
    FROM configs 
    WHERE region = $1 AND version = $2 and status = 'RELEASED'`;

    const result = await pool.query(query, [region, version]);
    return result.rows;
};


const getLatestVersion = async (region) => {
    const query = `
    SELECT MAX(version) as latest
    FROM configs WHERE region = $1 AND status = 'RELEASED'`;

    const result = await pool.query(query, [region]);
    return result.rows[0].latest || 0;
};

module.exports = {
    getConfigsByRegion,
    insertRCConfig,
    promoteRCToRelease,
    getConfigByRegionAndVersion,
    getLatestVersion
};