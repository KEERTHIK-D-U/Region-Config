const pool = require('../config/db');

const getRegulationByUniqueId = async (uniqueId) => {
    const result = await pool.query(
        `SELECT * FROM regulation WHERE unique_id =$1`,[uniqueId]
    );
    return result.rows[0];
};

const getMaxVersion = async (regulationId) => {
    const result = await pool.query(
        `SELECT MAX(version_number) as max_version FROM regulation_versions WHERE regulation_id = $1`, [regulationId]
    );
    return result.rows[0].max_version || 0;
}

const createVersion = async (regulationId, versionNumber, description, createdBy) =>
{
    const result = await pool.query(
        `INSERT INTO regulation_versions (regulation_id, version_number, status, description, created_by)
        VALUES ($1, $2, 'RC', $3, $4) RETURNING id`, [regulationId, versionNumber, description, createdBy]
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

const copyRights = async (oldVersionId, newVersionId) => {
    await pool.query(
        `INSERT INTO rights (regulation_version_id, name, value)
        SELECT $1, name, value FROM rights WHERE regulation_version_id =$2`,
        [newVersionId, oldVersionId]
    );
};

const applyChanges = async (versionId, changes) => {
    for (let change of changes)
    {
        const update = await pool.query(
            `UPDATE rights SET value =$1 WHERE regulation_version_id = $2 and name = $3`,
            [change.value, versionId, change.name]
        );

        if (update.rowCount === 0){
            await pool.query(
                `INSERT INTO rights (regulation_version_id, name, value)
                 VALUES ($1, $2, $3)`,
                [versionId, change.name, change.value]
            );
        }
    }
}



const promoteToReleased = async (regulationId, versionNumber, reviewedBy) => {
    await pool.query(
        `UPDATE regulation_versions SET status = 'RELEASED', reviewed_by = $1, reviewed_at = NOW()
        WHERE regulation_id = $2 AND version_number = $3`, [reviewedBy, regulationId, versionNumber]
    );
};

const getLatestReleasedVersion = async (regulationId) => {
    const result = await pool.query(
        `SELECT MAX(version_number) as latest_version FROM regulation_versions
        WHERE regulation_id = $1 AND status = 'RELEASED'`, [regulationId]
    );
    return result.rows[0].latest_version || 0;
}


module.exports = {
    getRegulationByUniqueId,
    getMaxVersion,
    createVersion,
    getRightsByVersion,
    copyRights,
    applyChanges,
    promoteToReleased,
    getLatestReleasedVersion
}