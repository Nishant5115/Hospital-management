const express = require("express");
const { ensureAuth, ensureRole } = require("../middleware/authMiddleware");
const Prescription = require("../models/Prescription");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");

const router = express.Router();

// GET /prescriptions - View all prescriptions (doctor)
router.get("/", ensureAuth, ensureRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      req.session.error_msg = "Doctor profile not found.";
      return res.redirect("/doctor/dashboard");
    }

    const prescriptions = await Prescription.find({ doctor: doctor._id })
      .populate("patient", "name email")
      .populate("appointment")
      .sort({ date: -1 });

    res.render("prescriptions", {
      user: req.user,
      doctor,
      prescriptions
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to load prescriptions.";
    res.redirect("/doctor/dashboard");
  }
});

// GET /prescriptions/create/:appointmentId - Create prescription form
router.get("/create/:appointmentId", ensureAuth, ensureRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      req.session.error_msg = "Doctor profile not found.";
      return res.redirect("/doctor/dashboard");
    }

    const appointment = await Appointment.findById(req.params.appointmentId)
      .populate("patient", "name email")
      .populate("doctor");

    if (!appointment || appointment.doctor._id.toString() !== doctor._id.toString()) {
      req.session.error_msg = "Appointment not found or unauthorized.";
      return res.redirect("/doctor/appointments");
    }

    res.render("createPrescription", {
      user: req.user,
      doctor,
      appointment
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to load prescription form.";
    res.redirect("/doctor/appointments");
  }
});

// POST /prescriptions/create/:appointmentId - Create prescription
router.post("/create/:appointmentId", ensureAuth, ensureRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      req.session.error_msg = "Doctor profile not found.";
      return res.redirect("/doctor/dashboard");
    }

    const appointment = await Appointment.findById(req.params.appointmentId)
      .populate("doctor");

    if (!appointment || appointment.doctor._id.toString() !== doctor._id.toString()) {
      req.session.error_msg = "Appointment not found or unauthorized.";
      return res.redirect("/doctor/appointments");
    }

    const { medications, notes } = req.body;

    // Parse medications array
    const medicationsArray = [];
    if (Array.isArray(medications)) {
      medications.forEach((med) => {
        if (med.name && med.dosage && med.frequency && med.duration) {
          medicationsArray.push({
            name: med.name,
            dosage: med.dosage,
            frequency: med.frequency,
            duration: med.duration,
            instructions: med.instructions || ""
          });
        }
      });
    } else if (medications && typeof medications === "object") {
      // Handle single medication
      if (medications.name && medications.dosage && medications.frequency && medications.duration) {
        medicationsArray.push({
          name: medications.name,
          dosage: medications.dosage,
          frequency: medications.frequency,
          duration: medications.duration,
          instructions: medications.instructions || ""
        });
      }
    }

    if (medicationsArray.length === 0) {
      req.session.error_msg = "At least one medication is required.";
      return res.redirect(`/prescriptions/create/${req.params.appointmentId}`);
    }

    await Prescription.create({
      patient: appointment.patient,
      doctor: doctor._id,
      appointment: appointment._id,
      medications: medicationsArray,
      notes: notes || ""
    });

    req.session.success_msg = "Prescription created successfully.";
    res.redirect("/prescriptions");
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to create prescription.";
    res.redirect(`/prescriptions/create/${req.params.appointmentId}`);
  }
});

// GET /prescriptions/:id - View single prescription
router.get("/:id", ensureAuth, ensureRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      req.session.error_msg = "Doctor profile not found.";
      return res.redirect("/doctor/dashboard");
    }

    const prescription = await Prescription.findById(req.params.id)
      .populate("patient", "name email")
      .populate("doctor", "name specialization")
      .populate("appointment");

    if (!prescription || prescription.doctor._id.toString() !== doctor._id.toString()) {
      req.session.error_msg = "Prescription not found or unauthorized.";
      return res.redirect("/prescriptions");
    }

    res.render("prescriptionDetails", {
      user: req.user,
      doctor,
      prescription
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to load prescription.";
    res.redirect("/prescriptions");
  }
});

module.exports = router;

