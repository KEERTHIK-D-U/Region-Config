const jwt = require('jsonwebtoken');
const SECRET ="mysecretkey";

const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];

    if (!authHeader) {
        return res.status(403).json({error: "No secret token provided"});
    }

    const token = authHeader.split(" ")[1];

    jwt.verify(token, SECRET, (err, decoded) => {
        if (err) {
            return res.status(403).json({error: "Invalid Token"});
        }

        req.user = decoded;
        next();
    });
};


const authAdmin = (req, res, next) => {
    if (req.user.role !== 'ADMIN') {
        return res.status(403).json({error: "Admin access only"});
    }

    next();
}

const authInternal = (req, res, next) => {
    if (req.user.role !== 'INTERNAL' && req.user.role !== 'ADMIN'){
        return res.status(403).json({error: "Internal access only"});
    }
    next();
}

module.exports = {
    verifyToken,
    authAdmin,
    authInternal
}