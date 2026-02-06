const express = require("express");
const { ensureAuth, ensureRole } = require("../middleware/authMiddleware");
const Rating = require("../models/Rating");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");

const router = express.Router();

// GET /ratings - View all ratings for a doctor
router.get("/doctor/:doctorId", async (req, res) => {
  try {
    const doctor = await Doctor.findById(req.params.doctorId)
      .populate("user", "name");

    if (!doctor) {
      req.session.error_msg = "Doctor not found.";
      return res.redirect("/doctors");
    }

    const ratings = await Rating.find({ doctor: doctor._id })
      .populate("patient", "name")
      .populate("appointment")
      .sort({ createdAt: -1 });

    // Calculate average rating
    const avgRating = ratings.length > 0
      ? (ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length).toFixed(1)
      : 0;

    res.render("doctorRatings", {
      user: req.user || null,
      doctor,
      ratings,
      avgRating
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to load ratings.";
    res.redirect("/doctors");
  }
});

// GET /ratings/create/:appointmentId - Create rating form
router.get("/create/:appointmentId", ensureAuth, ensureRole("patient"), async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.appointmentId)
      .populate("patient", "name")
      .populate("doctor", "name specialization");

    if (!appointment) {
      req.session.error_msg = "Appointment not found.";
      return res.redirect("/appointments/my");
    }

    if (appointment.patient._id.toString() !== req.user._id.toString()) {
      req.session.error_msg = "Unauthorized access.";
      return res.redirect("/appointments/my");
    }

    // Only allow rating completed appointments
    if (appointment.status !== "completed") {
      req.session.error_msg = "You can only rate completed appointments.";
      return res.redirect("/appointments/my");
    }

    // Check if rating already exists
    const existingRating = await Rating.findOne({
      appointment: appointment._id,
      patient: req.user._id
    });

    if (existingRating) {
      req.session.error_msg = "You have already rated this appointment.";
      return res.redirect("/appointments/my");
    }

    res.render("createRating", {
      user: req.user,
      appointment
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to load rating form.";
    res.redirect("/appointments/my");
  }
});

// POST /ratings/create/:appointmentId - Create rating
router.post("/create/:appointmentId", ensureAuth, ensureRole("patient"), async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.appointmentId)
      .populate("patient", "name")
      .populate("doctor");

    if (!appointment) {
      req.session.error_msg = "Appointment not found.";
      return res.redirect("/appointments/my");
    }

    if (appointment.patient._id.toString() !== req.user._id.toString()) {
      req.session.error_msg = "Unauthorized access.";
      return res.redirect("/appointments/my");
    }

    // Only allow rating completed appointments
    if (appointment.status !== "completed") {
      req.session.error_msg = "You can only rate completed appointments.";
      return res.redirect("/appointments/my");
    }

    // Check if rating already exists
    const existingRating = await Rating.findOne({
      appointment: appointment._id,
      patient: req.user._id
    });

    if (existingRating) {
      req.session.error_msg = "You have already rated this appointment.";
      return res.redirect("/appointments/my");
    }

    const { rating, review } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      req.session.error_msg = "Please provide a valid rating (1-5).";
      return res.redirect(`/ratings/create/${req.params.appointmentId}`);
    }

    await Rating.create({
      patient: req.user._id,
      doctor: appointment.doctor._id,
      appointment: appointment._id,
      rating: parseInt(rating),
      review: review || ""
    });

    req.session.success_msg = "Thank you for your rating!";
    res.redirect("/appointments/my");
  } catch (err) {
    console.error(err);
    if (err.code === 11000) {
      req.session.error_msg = "You have already rated this appointment.";
    } else {
      req.session.error_msg = "Failed to submit rating.";
    }
    res.redirect(`/ratings/create/${req.params.appointmentId}`);
  }
});

// GET /ratings/my - View patient's ratings
router.get("/my", ensureAuth, ensureRole("patient"), async (req, res) => {
  try {
    const ratings = await Rating.find({ patient: req.user._id })
      .populate("doctor", "name specialization")
      .populate("appointment")
      .sort({ createdAt: -1 });

    res.render("myRatings", {
      user: req.user,
      ratings
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to load ratings.";
    res.redirect("/patient");
  }
});

module.exports = router;

