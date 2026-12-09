import 'dotenv/config';
import { createServer } from 'node:http';
import app from './app.js';
import { connectDB } from './config/db.js';
import { initializeSocketServer } from './socket/socketServer.js';

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    const connected = await connectDB();

    if (!connected) {
      console.error(
        'MongoDB is not configured. Set MONGO_URI in backend/.env before starting.'
      );
      process.exit(1);
    }
  } catch (error) {
    console.error('Failed to connect to MongoDB on startup:', error.message);
    process.exit(1);
  }

  const httpServer = createServer(app);

  initializeSocketServer(httpServer);

  httpServer.listen(PORT, () => {
    console.log(`ArtisanERP backend server running on http://localhost:${PORT}`);
    console.log('Socket.IO server initialized successfully');
  });
}

startServer();
