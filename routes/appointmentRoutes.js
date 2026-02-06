const express = require("express");
const { ensureAuth, ensureRole } = require("../middleware/authMiddleware");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const router = express.Router();

const weekdayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function isWithinAvailability(doctor, dateObj, time) {
  if (!doctor || !doctor.availability) return true;

  const { days = [], timeSlots = [] } = doctor.availability;
  const dayName = weekdayNames[dateObj.getDay()];

  if (Array.isArray(days) && days.length && !days.includes(dayName)) {
    return false;
  }

  if (Array.isArray(timeSlots) && timeSlots.length && !timeSlots.includes(time)) {
    return false;
  }

  return true;
}

// for Book Appointmentsssss
router.get("/book", ensureAuth, ensureRole("patient"), async (req, res) => {
  const doctors = await Doctor.find();
  res.render("bookAppointment", { doctors, user: req.user });
});

router.post("/book", ensureAuth, ensureRole("patient"), async (req, res) => {
  const { doctorId, date, time } = req.body;

  if (!date || !time) {
    req.session.error_msg = "Date and time are required.";
    return res.redirect("/appointments/book");
  }

  const appointmentDate = new Date(date);
  if (Number.isNaN(appointmentDate.getTime())) {
    req.session.error_msg = "Invalid date provided.";
    return res.redirect("/appointments/book");
  }

  const now = new Date();
  if (appointmentDate.setHours(0, 0, 0, 0) < now.setHours(0, 0, 0, 0)) {
    req.session.error_msg = "You cannot book appointments in the past.";
    return res.redirect("/appointments/book");
  }

  const doctor = await Doctor.findById(doctorId);
  if (!doctor) return res.redirect("/appointments/book");

  if (!isWithinAvailability(doctor, appointmentDate, time)) {
    req.session.error_msg = "Selected slot is outside of the doctor's availability.";
    return res.redirect("/appointments/book");
  }

  const conflictFilter = {
    doctor: doctor._id,
    date: appointmentDate,
    time,
    status: { $nin: ["cancelled", "rejected"] }
  };

  const existingDoctorConflict = await Appointment.exists(conflictFilter);
  if (existingDoctorConflict) {
    req.session.error_msg = "This time slot is already taken for the selected doctor.";
    return res.redirect("/appointments/book");
  }

  const patientConflict = await Appointment.exists({
    patient: req.user._id,
    date: appointmentDate,
    time,
    status: { $nin: ["cancelled", "rejected"] }
  });

  if (patientConflict) {
    req.session.error_msg = "You already have an appointment at this time.";
    return res.redirect("/appointments/book");
  }

  await Appointment.create({
    patient: req.user._id,
    doctor: doctor._id,
    date: appointmentDate,
    time
  });

  req.session.success_msg = "Appointment booked successfully!";

  res.redirect("/appointments/my");
});

// Patient's appointments
router.get("/my", ensureAuth, ensureRole("patient"), async (req, res) => {
  const appointments = await Appointment.find({ patient: req.user._id }).populate({
    path: "doctor",
    select: "name specialization"
  });
  res.render("appointments", { user: req.user, appointments });
});

router.post("/:id/cancel", ensureAuth, ensureRole("patient"), async (req, res) => {
  try {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      patient: req.user._id,
      status: { $nin: ["cancelled", "completed"] }
    }).populate("doctor");

    if (!appointment) {
      req.session.error_msg = "Unable to cancel this appointment.";
      return res.redirect("/appointments/my");
    }

    if (new Date(appointment.date) < new Date()) {
      req.session.error_msg = "Past appointments cannot be cancelled.";
      return res.redirect("/appointments/my");
    }

    appointment.status = "cancelled";
    await appointment.save();

    req.session.success_msg = `Appointment with Dr. ${appointment.doctor.name} cancelled.`;
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to cancel appointment.";
  }

  res.redirect("/appointments/my");
});

router.post("/:id/reschedule", ensureAuth, ensureRole("patient"), async (req, res) => {
  const { date, time } = req.body;

  if (!date || !time) {
    req.session.error_msg = "New date and time are required to reschedule.";
    return res.redirect("/appointments/my");
  }

  const appointmentDate = new Date(date);
  if (Number.isNaN(appointmentDate.getTime())) {
    req.session.error_msg = "Invalid date provided.";
    return res.redirect("/appointments/my");
  }

  try {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      patient: req.user._id,
      status: { $nin: ["cancelled", "completed"] }
    }).populate("doctor");

    if (!appointment) {
      req.session.error_msg = "Appointment not found.";
      return res.redirect("/appointments/my");
    }

    const now = new Date();
    if (appointmentDate.setHours(0, 0, 0, 0) < now.setHours(0, 0, 0, 0)) {
      req.session.error_msg = "You cannot reschedule to a past date.";
      return res.redirect("/appointments/my");
    }

    if (!isWithinAvailability(appointment.doctor, appointmentDate, time)) {
      req.session.error_msg = "Selected slot is outside of the doctor's availability.";
      return res.redirect("/appointments/my");
    }

    const conflictFilter = {
      doctor: appointment.doctor._id,
      date: appointmentDate,
      time,
      status: { $nin: ["cancelled", "rejected"] },
      _id: { $ne: appointment._id }
    };

    const doctorConflict = await Appointment.exists(conflictFilter);
    if (doctorConflict) {
      req.session.error_msg = "Selected time slot is no longer available.";
      return res.redirect("/appointments/my");
    }

    const patientConflict = await Appointment.exists({
      patient: req.user._id,
      date: appointmentDate,
      time,
      status: { $nin: ["cancelled", "rejected"] },
      _id: { $ne: appointment._id }
    });

    if (patientConflict) {
      req.session.error_msg = "You already have another appointment at this time.";
      return res.redirect("/appointments/my");
    }

    appointment.date = appointmentDate;
    appointment.time = time;
    appointment.status = "pending";

    await appointment.save();
    req.session.success_msg = `Appointment rescheduled with Dr. ${appointment.doctor.name}.`;
  } catch (err) {
    console.error(err);
    req.session.error_msg = "Unable to reschedule appointment.";
  }

  res.redirect("/appointments/my");
});

module.exports = router;
