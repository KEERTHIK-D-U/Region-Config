const express = require('express');
const router = express.Router();
const configController = require('../controllers/config.controller');
const {verifyToken, authAdmin, authInternal} = require('../middleware/auth.middleware');

router.get('/:region', configController.getConfigs);
// router.post('/rc', verifyToken, authInternal,configController.insertRC);
// router.post('/admin/promote', verifyToken, authAdmin, configController.promoteToRelease);
router.post('/comparedelta', configController.getData);
router.get('/latest/:region', configController.getLatestVersion);



module.exports = router;