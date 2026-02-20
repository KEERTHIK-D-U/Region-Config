const { get } = require('../app');
const regulationModel = require('../models/regulation.model');


const createRegulation = async (req, res) => {
    try {
        const {name, region, unique_id, description} = req.body;

        if(!name || !region || !unique_id || !description){
            return res.status(400).json({error: "Fields not procided"});
        }

        const result = await require('../config/db').query(
            `INSERT INTO regulation (name, region, unique_id, description)
             VALUES ($1, $2, $3, $4) RETURNING *`,
            [name, region, unique_id, description]
        );

        res.json({
            message: "Regualtion Created",
            regulation: result.rows[0]
        });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({error: "Failed to create regulation"});
    }
}


const createNewVersion = async (req, res) => {
    try{
    const uniqueId = req.params.unique_id;
    const {description, changes} = req.body;

    if (!description || !changes){
        return res.status(400).json({error: "The Descrption and chnages not given"});
    }

    const regulation = await regulationModel.getRegulationByUniqueId(uniqueId);

    if ((!regulation)){
        return res.status(404).json({error: "Regulation not found"});
    }

    const maxVersion = await regulationModel.getMaxVersion(regulation.id);

    const newVersion = Number(maxVersion)+1;

    const newVersionId = await regulationModel.createVersion(regulation.id, newVersion, description, req.user.username || "intrnal");

    if (maxVersion > 0) {

            const previousVersionResult = await require('../config/db').query(
                `SELECT id FROM regulation_versions
                WHERE regulation_id = $1
                AND version_number = $2`,
                [regulation.id, maxVersion]
            );

            const previousVersionId = previousVersionResult.rows[0].id;

            await regulationModel.copyRights(previousVersionId, newVersionId);
        }
        await regulationModel.applyChanges(newVersionId, changes);

        res.json({
            message: "RC Version created",
            version: newVersion
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to create version" });
    }
}


const promoteVersion = async (req, res) => {
    try {
        const {unique_id, version} = req.params;
        const versionNumber = parseFloat(version);

        const regulation = await regulationModel.getRegulationByUniqueId(unique_id);

        if (!regulation){
            return res.status(404).json({error: "Regulation not found"});
        }

        const versionResult = await require('../config/db').query(
            `SELECT id, status FROM regulation_versions 
            WHERE regulation_id = $1 AND version_number = $2`,
            [regulation.id, versionNumber]
        );

        if (versionResult.rowCount === 0){
            return res.status(404).json({error: "Version not found"});
        }

        if (versionResult.rows[0].status !== "RC"){
            return res.status(400).json({error: "Only RC versions can be promoted"})
        }

        await regulationModel.promoteToReleased(
            regulation.id,
            versionNumber,
            req.user.username || 'admin'
        );

        res.json({
            message: "Version Promoted to Released",
            unique_id: unique_id,
            version: versionNumber,
            status: "RELEASED"
        });
    }
    catch (error){
        console.error(error);
        res.status(500).json({error: "Failed to promoteV"});
    }
}


const getSnapshot = async (req, res) => {
    try {
        const {unique_id, version} = req.params;
        const versionNumber = parseFloat(version);

        const regulation = await regulationModel.getRegulationByUniqueId(unique_id);

        if(!regulation){
            return res.status(404).json({error: "Regulation not found"});
        }

        const versionResult = await require('../config/db').query(
            `SELECT id, version_number, status, description, created_at
             FROM regulation_versions
             WHERE regulation_id = $1 AND version_number = $2 AND status = 'RELEASED'`,
            [regulation.id, versionNumber]
        );
        
        if (versionResult.rowCount === 0){
            return res.status(404).json({error: "Released version not found"});
        }

        const versionRecord = versionResult.rows[0];

        const rights = await regulationModel.getRightsByVersion(versionRecord.id)

        res.json({
            unique_id: unique_id,
            region: regulation.region,
            version: versionNumber,
            status: versionRecord.status,
            description: versionRecord.description,
            rights: rights  
        });

    }
    catch (error){
        console.error(error);
        res.status(500).json({error: "Failed to get Snapshot"});
    }
}


const getDelta = async (req, res) => {
    try{
        const {unique_id} = req.params;
        const {fromVersion, toVersion} = req.body;

        if (!fromVersion || ! toVersion){
            return res.status(400).json({error: "fromVersion and toVersion are requires"})
        }

        const from = parseFloat(fromVersion);
        const to = parseFloat(toVersion);

        if (from >= to){
            return res.status(400).json({error: "fromVersion must be less than toVersion"});
        }

        const regulation = await regulationModel.getRegulationByUniqueId(unique_id);

        if (!regulation) {
            return res.status(404).json({error: "Regulation npt found"});
        }

        const fromVersionResult = await require('../config/db').query(
            `SELECT id FROM regulation_versions
            WHERE regulation_id = $1 AND version_number = $2 AND status = 'RELEASED'`,
            [regulation.id, from]
        );

         if (fromVersionResult.rows.length === 0) {
            return res.status(404).json({error: `Version ${from} not found`});
        }

        const toVersionResult = await require('../config/db').query(
            `SELECT id FROM regulation_versions 
            WHERE regulation_id = $1 AND version_number = $2 AND status = 'RELEASED'`,
            [regulation.id, to]
        )

        if (toVersionResult.rows.length === 0) {
            return res.status(404).json({error: `Version ${to} not found`})
        }

        const oldRights = await regulationModel.getRightsByVersion(fromVersionResult.rows[0].id);
        const newRights = await regulationModel.getRightsByVersion(toVersionResult.rows[0].id);

        const oldMap = {};
        oldRights.forEach(item => {
            oldMap[item.name] = item.value;
        });

        const newMap= {};
        newRights.forEach(item => {
            newMap[item.name] = item.value;
        });

        const changes = [];

        for (let name in newMap){
            if(!(name in oldMap)){
                changes.push({
                    operation: "INSERT",
                    name: name,
                    oldValue: null,
                    newValue: newMap[name]
                })
            }
            else if (oldMap[name] !== newMap[name]){
                changes.push({
                    operation: "UPDATE",
                    name: name,
                    oldValue: [oldMap[name]],
                    newValue: newMap[name]
                });
            }
        }

        for (let name in oldMap){
            if (!(name in newMap)){
                changes.push({
                    operation:"DELETE",
                    name: name,
                    oldValue: oldMap[name],
                    newValue: null
                })
            }
        }

        res.json({
            unique_id: unique_id,
            region : regulation.region,
            fromVersion: from,
            toVersion: to,
            changes: changes
        });
    }
    catch (error){
        console.error(error);
        res.status(500).json({error: "Failed to get Delta"});
    }
}


module.exports = {
    createRegulation,
    createNewVersion,
    promoteVersion,
    getSnapshot,
    getDelta
};