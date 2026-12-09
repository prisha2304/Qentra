import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User, { USER_ROLES } from '../models/User.js';

const seedAdmin = async () => {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    console.error(
      'Missing required environment variables: ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must be set.'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('ADMIN_PASSWORD must be at least 8 characters.');
    process.exit(1);
  }

  await connectDB();
  if (mongoose.connection.readyState !== 1) {
    console.error('Database connection is not active. Check MONGODB_URI.');
    process.exit(1);
  }

  try {
    const existingAdmin = await User.findOne({ role: USER_ROLES.PLATFORM_ADMIN });
    if (existingAdmin) {
      console.log(`Platform admin already exists (${existingAdmin.email}). Skipping seed.`);
      return;
    }

    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      console.error(`A user with ADMIN_EMAIL (${email}) already exists with role ${existingEmail.role}.`);
      process.exitCode = 1;
      return;
    }

    const admin = await User.create({
      name,
      email,
      password,
      role: USER_ROLES.PLATFORM_ADMIN,
      isActive: true,
    });

    console.log(`Platform admin created: ${admin.email} (${admin._id})`);
  } finally {
    await mongoose.disconnect();
  }
};

seedAdmin().catch((err) => {
  console.error(`Admin seed failed: ${err.message}`);
  process.exit(1);
});
