const express = require("express");
const { ensureAuth, ensureRole } = require("../middleware/authMiddleware");
const Doctor = require("../models/Doctor");
const Appointment = require("../models/Appointment");
const MedicalHistory = require("../models/MedicalHistory");

const router = express.Router();
const ALL_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

// Doctor dashboard
router.get("/dashboard", ensureAuth, ensureRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      req.session.error_msg = "Doctor profile not found.";
      return res.redirect("/doctor/profile");
    }

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const [upcomingCount, pendingCount, completedCount, uniquePatients, recentAppointments] = await Promise.all([
      Appointment.countDocuments({
        doctor: doctor._id,
        date: { $gte: now },
        status: { $in: ["pending", "approved"] }
      }),
      Appointment.countDocuments({
        doctor: doctor._id,
        status: "pending"
      }),
      Appointment.countDocuments({
        doctor: doctor._id,
        status: "completed",
        updatedAt: { $gte: startOfDay }
      }),
      Appointment.distinct("patient", { doctor: doctor._id }).then((patients) => patients.length),
      Appointment.find({ doctor: doctor._id })
        .populate("patient", "name")
        .sort({ date: 1, time: 1 })
        .limit(5)
    ]);

    res.render("doctorHome", {
      user: req.user,
      doctor,
      stats: {
        upcomingCount,
        pendingCount,
        completedCount,
        uniquePatients
      },
      recentAppointments
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to load dashboard.";
    res.redirect("/doctor/profile");
  }
});

// Doctor profile
router.get("/profile", ensureAuth, ensureRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      req.session.error_msg = "Doctor profile not found.";
      return res.redirect("/doctor/dashboard");
    }

    const upcomingAppointments = await Appointment.find({
      doctor: doctor._id,
      status: { $in: ["pending", "approved"] },
      date: { $gte: new Date() }
    })
      .populate("patient")
      .sort({ date: 1, time: 1 });

    const recentHistory = await Appointment.find({
      doctor: doctor._id,
      status: { $in: ["completed", "cancelled", "rejected"] }
    })
      .populate("patient")
      .sort({ date: -1, time: -1 })
      .limit(10);

    res.render("doctorProfile", {
      user: req.user,
      doctor,
      upcomingAppointments,
      recentHistory
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to load profile.";
    res.redirect("/doctor/dashboard");
  }
});

// Edit doctor profile
router.get("/profile/edit", ensureAuth, ensureRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      req.session.error_msg = "Doctor profile not found.";
      return res.redirect("/doctor/dashboard");
    }

    const selectedDays = doctor.availability?.days || [];

    res.render("doctorProfileEdit", {
      user: req.user,
      doctor,
      allDays: ALL_DAYS,
      selectedDays
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to load profile.";
    res.redirect("/doctor/dashboard");
  }
});

router.post("/profile", ensureAuth, ensureRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      req.session.error_msg = "Doctor profile not found.";
      return res.redirect("/doctor/dashboard");
    }

    const {
      specialization,
      experience,
      bio,
      image,
      availabilityDays,
      availabilityTimeSlots
    } = req.body;

    doctor.specialization = specialization || doctor.specialization;
    doctor.experience = experience || doctor.experience;
    doctor.bio = bio;
    doctor.image = image;

    const normalizeDays = (value) => {
      if (!value) return [];
      if (Array.isArray(value)) return value.filter(Boolean).map((day) => day.toLowerCase());
      return [value.toLowerCase()];
    };

    const normalizeSlots = (value) => {
      if (!value) return [];
      return value
        .split(",")
        .map((slot) => slot.trim())
        .filter(Boolean);
    };

    doctor.availability = {
      days: normalizeDays(availabilityDays),
      timeSlots: normalizeSlots(availabilityTimeSlots)
    };

    await doctor.save();

    req.session.success_msg = "Profile updated successfully.";
    res.redirect("/doctor/profile");
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to update profile.";
    res.redirect("/doctor/profile");
  }
});

// Doctor appointments
router.get("/appointments", ensureAuth, ensureRole("doctor"), async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) {
    req.session.error_msg = "Doctor profile not found.";
    return res.redirect("/doctor/dashboard");
  }

  const appointments = await Appointment.find({ doctor: doctor._id })
    .populate("patient")
    .sort({ date: 1, time: 1 });
  res.render("doctorAppointments", { user: req.user, appointments });
});

router.post("/appointments/:id/status", ensureAuth, ensureRole("doctor"), async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) {
    req.session.error_msg = "Doctor profile not found.";
    return res.redirect("/doctor/dashboard");
  }

  const { status, notes } = req.body;
  const allowedStatuses = ["pending", "approved", "rejected", "completed"];

  if (!allowedStatuses.includes(status)) {
    req.session.error_msg = "Invalid status update.";
    return res.redirect("/doctor/appointments");
  }

  try {
    const appointment = await Appointment.findOne({ _id: req.params.id, doctor: doctor._id }).populate("patient");
    if (!appointment) {
      req.session.error_msg = "Appointment not found.";
      return res.redirect("/doctor/appointments");
    }

    appointment.status = status;
    if (status === "completed") {
      appointment.notes = notes?.trim() || appointment.notes;
    } else if (notes?.trim()) {
      appointment.notes = notes.trim();
    }

    await appointment.save();

    req.session.success_msg = `Appointment with ${appointment.patient.name} updated to ${status}.`;
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to update appointment.";
  }

  res.redirect("/doctor/appointments");
});

// GET /doctor/medical-history/create/:appointmentId - Create medical history form
router.get("/medical-history/create/:appointmentId", ensureAuth, ensureRole("doctor"), async (req, res) => {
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

    res.render("createMedicalHistory", {
      user: req.user,
      doctor,
      appointment
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to load medical history form.";
    res.redirect("/doctor/appointments");
  }
});

// POST /doctor/medical-history/create/:appointmentId - Create medical history
router.post("/medical-history/create/:appointmentId", ensureAuth, ensureRole("doctor"), async (req, res) => {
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

    const { diagnosis, symptoms, treatment, notes } = req.body;

    if (!diagnosis) {
      req.session.error_msg = "Diagnosis is required.";
      return res.redirect(`/doctor/medical-history/create/${req.params.appointmentId}`);
    }

    // Parse symptoms array
    const symptomsArray = [];
    if (typeof symptoms === "string") {
      symptomsArray.push(...symptoms.split(",").map(s => s.trim()).filter(Boolean));
    } else if (Array.isArray(symptoms)) {
      symptomsArray.push(...symptoms.filter(Boolean));
    }

    await MedicalHistory.create({
      patient: appointment.patient,
      doctor: doctor._id,
      appointment: appointment._id,
      diagnosis,
      symptoms: symptomsArray,
      treatment: treatment || "",
      notes: notes || ""
    });

    req.session.success_msg = "Medical history created successfully.";
    res.redirect("/doctor/appointments");
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Failed to create medical history.";
    res.redirect(`/doctor/medical-history/create/${req.params.appointmentId}`);
  }
});

module.exports = router;
