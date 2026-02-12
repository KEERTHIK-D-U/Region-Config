const express = require('express');
const router = express.Router();
const configController = require('../controllers/config.controller');

router.get('/:region', configController.getConfigs);
router.post('/rc', configController.insertRC);
router.post('/admin/promote',configController.promoteToRelease);
router.post('/comparedelta', configController.getData);
router.get('/latest/:region', configController.getLatestVersion);
module.exports = router;
