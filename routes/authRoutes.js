const express = require("express");
const passport = require("passport");
const User = require("../models/User");
const { ensureAuth, ensureRole } = require("../middleware/authMiddleware");

const router = express.Router();

// REGISTER :::: GET + POST
router.get("/register", (req, res) => res.render("register"));

router.post("/register", async (req, res) => {
  const {
    name,
    email,
    password,
    confirmPassword
  } = req.body;

  try {
    if (password !== confirmPassword) {
      req.session.error_msg = "⚠️ Passwords do not match.";
      return res.redirect("/register");
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      req.session.error_msg = "⚠️ Email already registered";
      return res.redirect("/register");
    }

    const user = await User.create({ name, email, password, role: "patient" });

    req.session.success_msg = "✅ Registration successful! Please log in.";
    res.redirect("/login");
  } catch (err) {
    console.error(err);
    req.session.error_msg = "❌ Something went wrong, please try again.";
    res.redirect("/register");
  }
});

// LOGIN (GET + POST)
router.get("/login", (req, res) => res.render("login"));

router.post("/login", (req, res, next) => {
  passport.authenticate("local", (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      req.session.error_msg = info?.message || "❌ Invalid credentials";
      return res.redirect("/login");
    }

    req.logIn(user, (err) => {
      if (err) return next(err);

      req.session.success_msg = "🎉 Login successful!";
      if (user.role === "admin") return res.redirect("/admin/dashboard");
      if (user.role === "doctor") return res.redirect("/doctor/dashboard");
      return res.redirect("/patient");
    });
  })(req, res, next);
});

// LOGOUT
router.get("/logout", (req, res) => {
  req.logout(() => {
    req.session.success_msg = "✅ You are logged out";
    res.redirect("/login");
  });
});

// DASHBOARDS
router.get("/patient", ensureAuth, ensureRole("patient"), (req, res) => {
  res.render("patientHome", { user: req.user });
});

router.get("/doctor", ensureAuth, ensureRole("doctor"), (req, res) => {
  res.redirect("/doctor/dashboard");
});

module.exports = router;
