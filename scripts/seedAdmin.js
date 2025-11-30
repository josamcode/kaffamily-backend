const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('../models/User');

dotenv.config();

async function seedAdmin() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/kaf');

    console.log('Connected to MongoDB');

    // Check if admin exists
    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin) {
      console.log('Admin user already exists:', existingAdmin.mobile);
      process.exit(0);
    }

    // Create admin user
    const admin = await User.create({
      name: 'المسؤول',
      mobile: '01204770940',
      country: 'مصر',
      year: '2024',
      password: 'kaf.2000.JO',
      role: 'admin',
      status: 'approved',
      approvedAt: new Date()
    });

    console.log('Admin user created successfully!');
    console.log('Mobile: 01204770940');
    console.log('Password: kaf.2000.JO');
    console.log('Please change the password after first login!');

    process.exit(0);
  } catch (error) {
    console.error('Error seeding admin:', error);
    process.exit(1);
  }
}

seedAdmin();

