const express = require('express');
const router = express.Router();
const regulationController = require('../controllers/regulation.controller');
const { authenticate, requireInternal, requireAdmin} = require('../middleware/auth.middleware');


router.post(
    '/regulation',
    authenticate,
    requireInternal,
    regulationController.createRegulation
);

router.post(
    '/regulation/:unique_id/version',
    authenticate,
    requireInternal,
    regulationController.createNewVersion
);

router.get(
    '/regulation/:unique_id/version/:version/review',
    authenticate,
    requireAdmin,
    regulationController.reviewRCVersion
);
router.post(
    '/regulation/:unique_id/version/:version/promote',
    authenticate,
    requireAdmin,
    regulationController.promoteVersion
);



router.get(
    '/regulation/:unique_id/snapshot/:version',
    regulationController.getSnapshot
)

router.post(
    '/regulation/:unique_id/delta',
    regulationController.getDelta
)

module.exports = router;
