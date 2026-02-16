const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const SECRET = "mysecretkey";

const login= async(req, res) => {
    try{
        const {username, password} = req.body;

        const result = await pool.query(
            'SELECT * FROM users WHERE username = $1 AND password =$2',
            [username, password]
        );

        if(result.rows.length === 0) {
            return res.status(401). json ({error: "Invalid username or password"});
        }

        const user = result.rows[0];

        const token = jwt.sign(
            {
                id: user.id,
                role : user.role
            },
            SECRET, {expiresIn: '1h'}
        );
        res.json({
            message: "Login Succesful",
            token: token
        });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({error: "Login Failed"})
    }
};

module.exports = {
    login
}