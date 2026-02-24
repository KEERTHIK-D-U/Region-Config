const pool = require('../config/db');

const getRegulationByUniqueId = async (uniqueId) => {
    const result = await pool.query(
        `SELECT * FROM regulation WHERE unique_id =$1`,[uniqueId]
    );
    return result.rows[0];
};

const getMaxVersion = async (uniqueId) => {
    const result = await pool.query(
        `SELECT MAX(version_number) as max_version FROM regulation_versions WHERE regulation_unique_id = $1`, [uniqueId]
    );
    return result.rows[0].max_version || 0;
}

const createVersion = async (uniqueId, region, versionNumber, description, createdBy) =>
{
    const result = await pool.query(
        `INSERT INTO regulation_versions (regulation_unique_id,region,version_number,status,description,created_by)
        VALUES ($1, $2, $3, 'RC', $4, $5) RETURNING id`, [uniqueId,region,versionNumber,description,createdBy]
    );
    return result.rows[0].id;
}

const getRightsByVersion = async (versionId) => {
    const result = await pool.query(
        `SELECT name, value
        FROM rights WHERE regulation_version_id = $1`, [versionId]
    );
    return result.rows;
}

const copyRights = async (oldVersionId, newVersionId, uniqueId, region, newVersionNumber) => {
    await pool.query(
        `INSERT INTO rights (regulation_version_id, regulation_unique_id, region, version_number, name, value)
        SELECT $1, $2, $3, $4, name, value  FROM rights WHERE regulation_version_id =$5`,
        [newVersionId, uniqueId, region, newVersionNumber, oldVersionId]
    );
};

const applyChanges = async (versionId, uniqueId, region, versionNumber, changes) => {
    for (let change of changes)
    {
        if (change.delete === true || (change.value === null && change.delete !== false)){
            await pool.query(
                `DELETE FROM rights
                WHERE regulation_version_id = $1 AND name = $2`,
                [versionId, change.name]
            );
            console.log(`The right is deleted: ${change.name}`); 
        } else{
        const update = await pool.query(
            `UPDATE rights SET value =$1 WHERE regulation_version_id = $2 and name = $3`,
            [change.value, versionId, change.name]
        );
        if (update.rowCount === 0){
            await pool.query(
                `INSERT INTO rights (regulation_version_id, regulation_unique_id, region, version_number, name, value)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [versionId, uniqueId, region, versionNumber, change.name, change.value]
            );
            console.log(`The new Right inserted ${change.name} = ${change.value}`);            
        } else {
            console.log(`The Right got updated ${change.name} = ${change.value}`)
        }
    }
    }
}



const promoteToReleased = async (uniqueId, versionNumber, reviewedBy) => {
    await pool.query(
        `UPDATE regulation_versions SET status = 'RELEASED', reviewed_by = $1, reviewed_at = NOW()
        WHERE regulation_unique_id = $2 AND version_number = $3`, [reviewedBy, uniqueId, versionNumber]
    );
};

const getLatestReleasedVersion = async (uniqueId) => {
    const result = await pool.query(
        `SELECT MAX(version_number) as latest_version FROM regulation_versions
        WHERE regulation_unique_id = $1 AND status = 'RELEASED'`, [uniqueId]
    );
    return result.rows[0].latest_version || 0;
}


const getVersionByNumber = async (uniqueId, versionNumber) => {
    const result = await pool.query(
        `SELECT * FROM regulation_versions WHERE regulation_unique_id = $1 AND version_number = $2`,
        [uniqueId, versionNumber]
    )
    return result.rows[0];
};

module.exports = {
    getRegulationByUniqueId,
    getMaxVersion,
    createVersion,
    getRightsByVersion,
    copyRights,
    applyChanges,
    promoteToReleased,
    getLatestReleasedVersion,
    getVersionByNumber
}