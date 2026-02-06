const express = require("express");
const session = require("express-session");
const passport = require("passport");
const LocalStrategy = require("passport-local").Strategy;
const MongoStore = require("connect-mongo");
const User = require("./models/User");
const connectDB = require("./config/db");
const ensureDefaultAdmin = require("./config/bootstrapAdmin");
require("dotenv").config();

const app = express();

// Middleware
app.set("view engine", "ejs");
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));

// Sessions
app.use(
  session({
    secret: process.env.SESSION_SECRET || "secretkey",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGO_URI }),
  })
);

// Passport
app.use(passport.initialize());
app.use(passport.session());

passport.use(
  new LocalStrategy({ usernameField: "email" }, async (email, password, done) => {
    try {
      const user = await User.findOne({ email });
      if (!user) return done(null, false, { message: "No user found" });

      const isMatch = await user.matchPassword(password);
      if (!isMatch) return done(null, false, { message: "Invalid password" });

      return done(null, user);
    } catch (err) {
      return done(err);
    }
  })
);

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) =>
  User.findById(id).then((user) => done(null, user))
);

// Make `user` + messages available in all templates
app.use((req, res, next) => {
  res.locals.user = req.user || null;
  res.locals.success_msg = req.session.success_msg || null;
  res.locals.error_msg = req.session.error_msg || null;

  // clear after showing once
  delete req.session.success_msg;
  delete req.session.error_msg;

  next();
});

// Routes
app.use("/admin", require("./routes/adminRoutes"));
app.use("/", require("./routes/authRoutes"));
app.use("/doctor", require("./routes/doctorRoutes"));
app.use("/doctors", require("./routes/patientDoctorRoutes"));
app.use("/appointments", require("./routes/appointmentRoutes"));
app.use("/medical-history", require("./routes/medicalHistoryRoutes"));
app.use("/prescriptions", require("./routes/prescriptionRoutes"));
app.use("/ratings", require("./routes/ratingRoutes"));

// Home
app.get("/", (req, res) => {
  if (req.user) {
    if (req.user.role === "admin") return res.redirect("/admin/dashboard");
    if (req.user.role === "doctor") return res.redirect("/doctor/dashboard");
    return res.render("index", { user: req.user });
  }
  res.render("index", { user: null });
});

const startServer = async () => {
  try {
    await connectDB();
    await ensureDefaultAdmin();

    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => console.log(`🚀 Server running on ${PORT}`));
  } catch (err) {
    console.error("❌ Failed to start server:", err.message);
    process.exit(1);
  }
};

startServer();
