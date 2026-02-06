const express = require("express");
const { ensureAuth, ensureRole } = require("../middleware/authMiddleware");
const Appointment = require("../models/Appointment");
const MedicalHistory = require("../models/MedicalHistory");
const Prescription = require("../models/Prescription");

const router = express.Router();

// GET /medical-history - View patient's medical history
router.get("/", ensureAuth, ensureRole("patient"), async (req, res) => {
  try {
    const medicalHistory = await MedicalHistory.find({ patient: req.user._id })
      .populate("doctor", "name specialization")
      .populate("appointment")
      .sort({ date: -1 });

    const prescriptions = await Prescription.find({ patient: req.user._id })
      .populate("doctor", "name specialization")
      .populate("appointment")
      .sort({ date: -1 });

    // Initialize arrays
    let combinedRecords = [];
    let standalonePrescriptions = [];

    // Create a map of prescriptions by appointment ID
    const prescriptionsByAppointment = {};
    if (prescriptions && prescriptions.length > 0) {
      prescriptions.forEach(prescription => {
        const appointmentId = prescription.appointment?._id?.toString() || 'none';
        if (!prescriptionsByAppointment[appointmentId]) {
          prescriptionsByAppointment[appointmentId] = [];
        }
        prescriptionsByAppointment[appointmentId].push(prescription);
      });
    }

    // Combine medical history with prescriptions
    if (medicalHistory && medicalHistory.length > 0) {
      combinedRecords = medicalHistory.map(record => {
        if (!record) return null;
        const appointmentId = record.appointment?._id?.toString() || 'none';
        try {
          return {
            ...(record.toObject ? record.toObject() : record),
            prescriptions: prescriptionsByAppointment[appointmentId] || []
          };
        } catch (err) {
          console.error('Error processing medical history record:', err);
          return {
            ...record,
            prescriptions: prescriptionsByAppointment[appointmentId] || []
          };
        }
      }).filter(record => record !== null);
    }

    // Add standalone prescriptions (prescriptions without medical history)
    if (prescriptions && prescriptions.length > 0) {
      standalonePrescriptions = prescriptions.filter(prescription => {
        const appointmentId = prescription.appointment?._id?.toString() || 'none';
        if (!medicalHistory || medicalHistory.length === 0) {
          return true; // All prescriptions are standalone if no medical history
        }
        return !medicalHistory.some(record => 
          record.appointment?._id?.toString() === appointmentId
        );
      });
    }

    res.render("medicalHistory", {
      combinedRecords,
      standalonePrescriptions,
      user: req.user
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to load medical history.";
    res.redirect("/patient");
  }
});

module.exports = router;
