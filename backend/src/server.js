import 'dotenv/config';
import app from './app.js';
import { connectDB } from './config/db.js';

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
  } catch (error) {
    console.error('Failed to connect to MongoDB on startup:', error.message);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`ArtisanERP backend server running on http://localhost:${PORT}`);
  });
}

startServer();
