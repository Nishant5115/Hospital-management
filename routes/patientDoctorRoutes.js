const express = require("express");
const Doctor = require("../models/Doctor");

const router = express.Router();

// GET / - List doctors for patients
router.get("/", async (req, res) => {
  try {
    const searchQuery = req.query.search || "";

    let query = {};
    if (searchQuery) {
      query = {
        $or: [
          { "user.name": new RegExp(searchQuery, "i") },
          { specialization: new RegExp(searchQuery, "i") }
        ]
      };
    }

    const doctors = await Doctor.find(query).populate("user", "name email").lean();

    res.render("doctors", { doctors, searchQuery, user: req.user });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to load doctors.";
    res.redirect("/");
  }
});

module.exports = router;
