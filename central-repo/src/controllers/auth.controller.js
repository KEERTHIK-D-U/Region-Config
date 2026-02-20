const jwt = require('jsonwebtoken');
const userModel = require('../models/user.model');

const register = async (req, res) => {
    try{
        const { username, password, role, region} = req.body;

        if (!username || !password || !role) {
            return res.status(400).json({error: "All fields are required"});
        }

        const user = await userModel.createUser(username, password, role , role === 'CLIENT' ? region : null);
        res.json({message:" User Registered Successfully", user});
    }
    catch (err){
        console.error(err);
        res.status(500).json({error: "Registration Failed"});
    }
};

const login = async (req, res) => {
    try{
        const {username, password} = req.body;

        const user= await userModel.findUser(username, password);

        if (!user){
            return res.status(401).json({error: "Invalid Credential"});
        }

        const token = jwt.sign({
            id: user.id,
            role: user.role,
            region: user.region
        }, 
        process.env.JWT_SECRET, 
        {expiresIn: '1h'});

        res.json({message: "Login Successful", token});
    }
    catch (err){
        console.error(err);
        res.status(500).json({error: "Login Failed"});
    };
};

module.exports ={
    register,
    login
}