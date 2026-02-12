const configModel = require('../models/config.model');


const getConfigs = async (req, res) => {
    try {
        const {region} = req.params;
        if(!region){
            return res.status(400).json({error: 'Region parameter is required'});
        }
        const configs = await configModel.getConfigsByRegion(region);
        res.json({configs});
    } catch (error) {
        console.error('Error fetching configs:', error);
        res.status(500).json({error: 'Failed to fetch'});
    }
};




const insertRC = async (req, res) =>{

    console.log('METHOD', req.method);
    console.log('Headers', req.headers['content-type']);
    console.log('Body', req.body);

    try {
        const body = req.body || {};
        const region = body.region;
        const configs = body.configs;

        if(!region || !configs){
            return res.status(400).json({error: 'Region and configs are required'});
        }

    await configModel.insertRCConfig(region, configs);

    res.json({message: 'RC Configs inserted successfully'});

} catch (error) {
    console.error(error);
    res.status(500).json({error: 'Failed to insert RC configs'});
}
};




const promoteToRelease = async (req, res) => {
    try {
        const region = req.body?.region;
        const version = req.body?.version;

        if (!region || version === undefined) {
            return res.status(400).json({error: 'Rgn and Vrsn required'});
        }

        await configModel.promoteRCToRelease(region, version);

        res.json({message: `RC Promote to rgn ${region} as Vrsn ${version}` });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({error: "Failed to promote"});
    }
};


const getData = async (req, res) => {
    try {
        const region = req.body?.region;
        const fromVersion = req.body?.fromVersion;
        const toVersion = req.body?.toVersion;

        if (!region || fromVersion === undefined || toVersion === undefined) {
            return res.json({error: 'Rgn, forVrsn and toVrsn required'});
        }

        const oldConfig = await configModel.getConfigByRegionAndVersion(region, fromVersion);

        const newConfig = await configModel.getConfigByRegionAndVersion(region, toVersion);

        const oldMap = {};
        for (let i=0; i<oldConfig.length; i++){
            const item = oldConfig[i];
            oldMap[item.config_key] = item.config_value;
        }

        const changes =[];

        for (let i=0; i<newConfig.length; i++){
            const item = newConfig[i];
            const key = item.config_key;
            const newValue = item.config_value;
            const oldValue = oldMap[key];


            if (oldValue != newValue){
                changes.push({
                    key:key,
                    oldValue: oldValue,
                    newValue: newValue
                });
            }
        }
        res.json({changes});
    }
    catch (error) {
        console.error(errot);
        res.status(500).json({error: 'Failed to Delta'})
    }
}



const getLatestVersion = async (req, res) => {
    try {
        const region = req.params.region;
        if (!region) {
            return res.status(400).json({error: 'Region required'});
        }

        const latestVers = await configModel.getLatestVersion(region);

        res.json({latestVers});

    } catch (error) {
        console.error(error);
        res.status(500).json({error: 'Failed to get latest version'});
    }
}

module.exports = {
    getConfigs,
    insertRC,
    promoteToRelease,
    getData,
    getLatestVersion,
};