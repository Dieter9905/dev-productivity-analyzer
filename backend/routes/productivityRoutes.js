const express = require("express");
const router = express.Router();
const { calculateScore, saveHistory, getHistory } = require("../controllers/productivityController");

router.post("/", calculateScore);
router.post("/save", saveHistory);
router.get("/history/:userId", getHistory);

module.exports = router;