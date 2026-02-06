const mongoose = require("mongoose");

const ratingSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: "Appointment" },
    rating: { 
      type: Number, 
      required: true, 
      min: 1, 
      max: 5 
    },
    review: { type: String, trim: true },
  },
  { timestamps: true }
);

// Ensure one rating per patient per doctor per appointment
ratingSchema.index({ patient: 1, doctor: 1, appointment: 1 }, { unique: true });

module.exports = mongoose.model("Rating", ratingSchema);

