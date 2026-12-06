import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';

const DEMO_USERS = [
  {
    name: 'Cluster Admin',
    email: 'admin@artisanerp.com',
    password: 'Password@123',
    role: 'Admin',
    phone: '9876543210',
  },
  {
    name: 'Meenakshi Sundaram',
    email: 'manager@artisanerp.com',
    password: 'Password@123',
    role: 'Manager',
    phone: '9876543211',
  },
  {
    name: 'Karthik Weaver',
    email: 'artisan@artisanerp.com',
    password: 'Password@123',
    role: 'Artisan',
    phone: '9876543212',
  },
];

export async function seedDemoUsers() {
  for (const demoUser of DEMO_USERS) {
    const existing = await User.findOne({ email: demoUser.email });
    if (!existing) {
      await User.create(demoUser);
      console.log(`Seeded ${demoUser.role}: ${demoUser.email}`);
    } else {
      console.log(`Already exists (${demoUser.role}): ${demoUser.email}`);
    }
  }
}

async function runSeed() {
  try {
    const connected = await connectDB();
    if (!connected) {
      process.exit(1);
    }
    await seedDemoUsers();
    await mongoose.connection.close();
    console.log('User seeding completed.');
  } catch (error) {
    console.error('Failed to seed users:', error.message);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSeed();
}
