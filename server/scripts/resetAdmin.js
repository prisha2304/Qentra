import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User, { USER_ROLES } from '../models/User.js';

const resetAdminPassword = async () => {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error(
      'Missing required environment variables: ADMIN_EMAIL and ADMIN_PASSWORD must be set.'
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
    const admin = await User.findOne({ email });
    if (!admin) {
      console.error(`No user found with ADMIN_EMAIL (${email}).`);
      process.exitCode = 1;
      return;
    }

    if (admin.role !== USER_ROLES.PLATFORM_ADMIN) {
      console.error(
        `User ${admin.email} does not have PLATFORM_ADMIN role (found ${admin.role}). Aborting.`
      );
      process.exitCode = 1;
      return;
    }

    admin.password = password;
    await admin.save();

    console.log(`Platform admin password updated successfully for ${admin.email}.`);
  } finally {
    await mongoose.disconnect();
  }
};

resetAdminPassword().catch((err) => {
  console.error(`Admin password reset failed: ${err.message}`);
  process.exit(1);
});
