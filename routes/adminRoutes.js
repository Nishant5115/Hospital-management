const express = require("express");
const passport = require("passport");
const { ensureAuth, ensureRole } = require("../middleware/authMiddleware");
const User = require("../models/User");
const Doctor = require("../models/Doctor");
const Appointment = require("../models/Appointment");

const router = express.Router();
const ADMIN_ROLE = "admin";

const ensureAdmin = [ensureAuth, ensureRole(ADMIN_ROLE)];

router.get("/login", (req, res) => {
  if (req.user && req.user.role === ADMIN_ROLE) {
    return res.redirect("/admin/dashboard");
  }
  res.render("adminLogin");
});

router.post("/login", (req, res, next) => {
  passport.authenticate("local", (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      req.session.error_msg = info?.message || "❌ Invalid credentials";
      return res.redirect("/admin/login");
    }

    if (user.role !== ADMIN_ROLE) {
      req.session.error_msg = "⚠️ You are not authorized for the admin panel.";
      return res.redirect("/admin/login");
    }

    req.logIn(user, (loginErr) => {
      if (loginErr) return next(loginErr);
      req.session.success_msg = "✅ Welcome back, admin!";
      return res.redirect("/admin/dashboard");
    });
  })(req, res, next);
});

router.get("/dashboard", ensureAdmin, async (req, res) => {
  try {
    const [doctorCount, patientCount, totalAppointments, pendingAppointments, recentAppointments] = await Promise.all([
      User.countDocuments({ role: "doctor" }),
      User.countDocuments({ role: "patient" }),
      Appointment.countDocuments(),
      Appointment.countDocuments({ status: "pending" }),
      Appointment.find()
        .populate("patient", "name email")
        .populate({ path: "doctor", select: "name specialization" })
        .sort({ createdAt: -1 })
        .limit(5)
    ]);

    res.render("adminDashboard", {
      user: req.user,
      stats: { doctorCount, patientCount, totalAppointments, pendingAppointments },
      recentAppointments
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to load admin dashboard.";
    res.redirect("/admin/login");
  }
});

router.get("/appointments", ensureAdmin, async (req, res) => {
  try {
    const appointments = await Appointment.find()
      .populate("patient", "name email")
      .populate({ path: "doctor", select: "name specialization" })
      .sort({ date: 1, time: 1 });

    res.render("adminAppointments", {
      user: req.user,
      appointments,
      statuses: ["pending", "approved", "rejected", "completed", "cancelled"]
    });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to load appointments.";
    res.redirect("/admin/dashboard");
  }
});

router.post("/appointments/:id/status", ensureAdmin, async (req, res) => {
  const { status, notes } = req.body;
  const allowedStatuses = ["pending", "approved", "rejected", "completed", "cancelled"];

  if (!allowedStatuses.includes(status)) {
    req.session.error_msg = "Invalid status provided.";
    return res.redirect("/admin/appointments");
  }

  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate("patient", "name")
      .populate({ path: "doctor", select: "name" });

    if (!appointment) {
      req.session.error_msg = "Appointment not found.";
      return res.redirect("/admin/appointments");
    }

    appointment.status = status;
    if (notes?.trim()) {
      appointment.notes = notes.trim();
    }

    await appointment.save();
    req.session.success_msg = `Appointment updated to ${status}.`;
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to update appointment.";
  }

  res.redirect("/admin/appointments");
});

router.get("/doctors", ensureAdmin, async (req, res) => {
  try {
    const [doctors, doctorAppointmentCounts] = await Promise.all([
      Doctor.find().populate("user", "email role").lean(),
      Appointment.aggregate([{ $group: { _id: "$doctor", count: { $sum: 1 } } }])
    ]);

    const countMap = doctorAppointmentCounts.reduce((acc, item) => {
      if (item._id) acc[item._id.toString()] = item.count;
      return acc;
    }, {});

    const doctorList = doctors.map((doctor) => ({
      ...doctor,
      appointmentCount: countMap[doctor._id.toString()] || 0
    }));

    res.render("adminDoctors", { user: req.user, doctors: doctorList });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to load doctors.";
    res.redirect("/admin/dashboard");
  }
});

router.get("/patients", ensureAdmin, async (req, res) => {
  try {
    const [patients, patientAppointmentCounts] = await Promise.all([
      User.find({ role: "patient" }).lean(),
      Appointment.aggregate([{ $group: { _id: "$patient", count: { $sum: 1 } } }])
    ]);

    const countMap = patientAppointmentCounts.reduce((acc, item) => {
      if (item._id) acc[item._id.toString()] = item.count;
      return acc;
    }, {});

    const patientList = patients.map((patient) => ({
      ...patient,
      appointmentCount: countMap[patient._id.toString()] || 0
    }));

    res.render("adminPatients", { user: req.user, patients: patientList });
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to load patients.";
    res.redirect("/admin/dashboard");
  }
});

router.post("/users", ensureAdmin, async (req, res) => {
  const { role, name, email, password, specialization, experience, image } = req.body;

  if (!["doctor", "patient"].includes(role)) {
    req.session.error_msg = "Invalid role selected.";
    return res.redirect(req.body.returnTo || "/admin/dashboard");
  }

  if (!name || !email || !password) {
    req.session.error_msg = "Name, email and password are required.";
    return res.redirect(req.body.returnTo || (role === "doctor" ? "/admin/doctors" : "/admin/patients"));
  }

  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      req.session.error_msg = "Email already in use.";
      return res.redirect(req.body.returnTo || (role === "doctor" ? "/admin/doctors" : "/admin/patients"));
    }

    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
      role
    });

    if (role === "doctor") {
      await Doctor.create({
        user: user._id,
        name: name.trim(),
        specialization: specialization || "General",
        experience: experience || "1 year",
        image
      });
    }

    req.session.success_msg = `${role === "doctor" ? "Doctor" : "Patient"} account created successfully.`;
    return res.redirect(req.body.returnTo || (role === "doctor" ? "/admin/doctors" : "/admin/patients"));
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to create user.";
    return res.redirect(req.body.returnTo || (role === "doctor" ? "/admin/doctors" : "/admin/patients"));
  }
});

router.post("/users/:id/delete", ensureAdmin, async (req, res) => {
  const redirectTo = req.body.returnTo || "/admin/dashboard";

  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      req.session.error_msg = "User not found.";
      return res.redirect(redirectTo);
    }

    if (user.role === "admin") {
      req.session.error_msg = "Cannot delete admin accounts.";
      return res.redirect(redirectTo);
    }

    if (user.role === "doctor") {
      const doctorProfile = await Doctor.findOne({ user: user._id });
      if (doctorProfile) {
        await Appointment.deleteMany({ doctor: doctorProfile._id });
        await doctorProfile.deleteOne();
      }
    } else if (user.role === "patient") {
      await Appointment.deleteMany({ patient: user._id });
    }

    await user.deleteOne();
    req.session.success_msg = "User deleted successfully.";
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to delete user.";
  }

  return res.redirect(redirectTo);
});

module.exports = router;

