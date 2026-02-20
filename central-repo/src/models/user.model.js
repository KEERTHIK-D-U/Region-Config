const pool = require('../config/db');

const createUser = async (username, password, role, region) => {
    const result = await pool.query(
        `INSERT INTO users (username, password, role, region) 
        VALUES ($1, $2, $3, $4) 
        RETURNING id, username, role, region`,
        [username, password, role, region]
    );
    return result.rows[0];
};

const findUser = async (username, password) => {
    const result = await pool.query(
        `SELECT id , username, role, region
        FROM users
        WHERE username =$1 AND password =$2`,
        [username, password]
    );
    return result.rows[0];
};

module.exports = {
    createUser, 
    findUser
}