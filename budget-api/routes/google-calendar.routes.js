const express = require("express");
const controller = require("../controllers/google-calendar.controller");

const router = express.Router();

router.get("/oauth/url", controller.getOAuthUrl);
router.get("/oauth/callback", controller.oauthCallback);
router.get("/status", controller.getStatus);
router.delete("/disconnect", controller.disconnect);
router.get("/events", controller.getEvents);

module.exports = router;
