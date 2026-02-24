const jwt = require('jsonwebtoken');


const authenticate = (req, res, next) => {
   const header = req.headers.authorization;

   if (!header){
    return res.status(401).json({error: "No token provided"});
   }

   const token = header.split(" ")[1];

   try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
   } 
   catch (error) {
        return res.status(401).json({error:"Invalid Token"});
   }
};

const requireAdmin = (req, res, next) => {
    if (req.user.role !== "ADMIN"){
        return res.status(403).json({error: "Admin access only"});
    }
    next();
}

const requireInternal = (req, res, next) => {
    if (req.user.role !== "INTERNAL" && "ADMIN"){
        return res.status(403).json({error: "Internal access only"})
    }
    next();
}

const requireClient = (req, res, next) => {
    if (req.user.role !== "CLIENT"){
        return res.status(403).json({error: "Client access only"});
    }
    next();
}


module.exports={
    authenticate,
    requireAdmin,
    requireInternal,
    requireClient
}