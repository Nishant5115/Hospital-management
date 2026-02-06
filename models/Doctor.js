const mongoose = require("mongoose"); // ❌ Must be present

const doctorSchema = new mongoose.Schema({
  name: { type: String, required: true },
  specialization: { type: String, default: "General" },
  experience: { type: String, default: "1 year" },
  image: { type: String },
  bio: { type: String },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, // links to User
  availability: {
    days: [{ type: String, lowercase: true }], // e.g., ['monday', 'wednesday']
    timeSlots: [{ type: String }] // e.g., ['09:00', '09:30']
  }
});

module.exports = mongoose.model("Doctor", doctorSchema); // ❌ Must export like this
