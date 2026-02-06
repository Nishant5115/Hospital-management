const User = require("../models/User");

const DEFAULT_ADMIN_EMAIL = "admin@hospital.com";
const DEFAULT_ADMIN_PASSWORD = "Admin@12345";
const DEFAULT_ADMIN_NAME = "System Admin";


const ensureDefaultAdmin = async () => {
  const adminEmail = process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME || DEFAULT_ADMIN_NAME;

  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    console.warn("⚠️  Using fallback admin credentials. Please set ADMIN_EMAIL and ADMIN_PASSWORD in your .env.");
  }

  let admin = await User.findOne({ email: adminEmail });

  if (!admin) {
    await User.create({
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      role: "admin"
    });
    console.log(`✅ Default admin created for ${adminEmail}`);
    return;
  }

  if (admin.role !== "admin") {
    admin.role = "admin";
    await admin.save();
    console.log(`ℹ️  Existing user ${adminEmail} promoted to admin.`);
  } else {
    console.log(`ℹ️  Admin ${adminEmail} already exists.`);
  }
};

module.exports = ensureDefaultAdmin;

