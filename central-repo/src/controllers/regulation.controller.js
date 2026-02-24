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

    const maxVersion = await regulationModel.getMaxVersion(uniqueId);

    const newVersion = Number(maxVersion)+1;

    const newVersionId = await regulationModel.createVersion(uniqueId, regulation.region, newVersion, description, req.user.username || "intrnal");

    if (maxVersion > 0) {

            const previousVersionResult = await require('../config/db').query(
                `SELECT id FROM regulation_versions
                WHERE regulation_unique_id = $1
                AND version_number = $2`,
                [uniqueId, maxVersion]
            );

            const previousVersionId = previousVersionResult.rows[0].id;

            await regulationModel.copyRights(previousVersionId, newVersionId, uniqueId, regulation.region, newVersion);
        }
        await regulationModel.applyChanges(newVersionId, uniqueId, regulation.region, newVersion, changes);

        res.json({
            message: "RC Version created",
            version: newVersion,
            unique_Id: uniqueId,
            region: regulation.region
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

        const versionData = await regulationModel.getVersionByNumber(unique_id, versionNumber);

        if (!versionData) {
            return res.status(404).json({error: "Version not found"});
        }

        if (versionData.status !== 'RC') {
            return res.status(400).json({error: "Only RC versions can be promoted"});
        }

        await regulationModel.promoteToReleased(
            unique_id, 
            versionNumber, 
            req.user.username || 'admin'
        );

        res.json({
            message: "Version promoted to RELEASED",
            unique_id: unique_id,
            region: regulation.region,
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

        const versionData = await regulationModel.getVersionByNumber(unique_id, versionNumber);

        if (!versionData) {
            return res.status(404).json({error: "Version not found"});
        }

        if (versionData.status !== 'RELEASED') {
            return res.status(404).json({error: "Released version not found"});
        }

        const rights = await regulationModel.getRightsByVersion(versionData.id);

        res.json({
            unique_id: unique_id,
            region: regulation.region,
            version: versionNumber,
            status: versionData.status,
            description: versionData.description,
            created_by: versionData.created_by,
            reviewed_by: versionData.reviewed_by,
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

        const regulation = await regulationModel.getRegulationByUniqueId(unique_id);

        if (!regulation) {
            return res.status(404).json({error: "Regulation not found"});
        }

        const oldVersionData = await regulationModel.getVersionByNumber(unique_id, fromVersion);
        const newVersionData = await regulationModel.getVersionByNumber(unique_id, toVersion);

        if (!oldVersionData || !newVersionData) {
            return res.status(404).json({error: "One or both versions not found"});
        }

        const oldRights = await regulationModel.getRightsByVersion(oldVersionData.id);
        const newRights = await regulationModel.getRightsByVersion(newVersionData.id);

        const oldMap = {};
        oldRights.forEach(right => {
            oldMap[right.name] = right.value;
        });

        const newMap = {};
        newRights.forEach(right => {
            newMap[right.name] = right.value;
        });

        const changes = [];

        for (let name in newMap) {
            if (!(name in oldMap)) {
                changes.push({
                    operation: "INSERT",
                    name: name,
                    oldValue: null,
                    newValue: newMap[name]
                });
            } else if (oldMap[name] !== newMap[name]) {
                changes.push({
                    operation: "UPDATE",
                    name: name,
                    oldValue: oldMap[name],
                    newValue: newMap[name]
                });
            }
        }

        for (let name in oldMap) {
            if (!(name in newMap)) {
                changes.push({
                    operation: "DELETE",
                    name: name,
                    oldValue: oldMap[name],
                    newValue: null
                });
            }
        }

        res.json({
            unique_id: unique_id,
            region: regulation.region,
            fromVersion: fromVersion,
            toVersion: toVersion,
            changes: changes
        });
    }
    catch (error){
        console.error(error);
        res.status(500).json({error: "Failed to get Delta"});
    }
}


const reviewRCVersion = async (req, res) => {
    try {
        const { unique_id, version } = req.params;
        const versionNumber = parseFloat(version);

        const regulation = await regulationModel.getRegulationByUniqueId(unique_id);

        if (!regulation) {
            return res.status(404).json({error: "Regulation not found"});
        }

        const versionData = await regulationModel.getVersionByNumber(unique_id, versionNumber);

        if (!versionData) {
            return res.status(404).json({error: "Version not found"});
        }

        if (versionData.status !== 'RC') {
            return res.status(400).json({error: "This version is already RELEASED"});
        }

        const currentRights = await regulationModel.getRightsByVersion(versionData.id);

        const previousVersionNumber = versionNumber - 1;
        let changes = [];

        if (previousVersionNumber > 0) {
            const previousVersionData = await regulationModel.getVersionByNumber(
                unique_id, 
                previousVersionNumber
            );

            if (previousVersionData) {
                const previousRights = await regulationModel.getRightsByVersion(previousVersionData.id);

                const oldMap = {};
                previousRights.forEach(right => {
                    oldMap[right.name] = right.value;
                });

                const newMap = {};
                currentRights.forEach(right => {
                    newMap[right.name] = right.value;
                });

                for (let name in newMap) {
                    if (!(name in oldMap)) {
                        changes.push({
                            operation: "INSERT",
                            name: name,
                            oldValue: null,
                            newValue: newMap[name]
                        });
                    } else if (oldMap[name] !== newMap[name]) {
                        changes.push({
                            operation: "UPDATE",
                            name: name,
                            oldValue: oldMap[name],
                            newValue: newMap[name]
                        });
                    }
                }

                for (let name in oldMap) {
                    if (!(name in newMap)) {
                        changes.push({
                            operation: "DELETE",
                            name: name,
                            oldValue: oldMap[name],
                            newValue: null
                        });
                    }
                }
            }
        }

        res.json({
            unique_id: unique_id,
            region: regulation.region,
            version: versionNumber,
            status: "RC",
            description: versionData.description,
            created_by: versionData.created_by,
            created_at: versionData.created_at,
            currentRights: currentRights,
            changesFromPrevious: changes,
            previousVersion: previousVersionNumber > 0 ? previousVersionNumber : null
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({error: "Failed to review RC version"});
    }
};

module.exports = {
    createRegulation,
    createNewVersion,
    promoteVersion,
    getSnapshot,
    getDelta,
    reviewRCVersion
};