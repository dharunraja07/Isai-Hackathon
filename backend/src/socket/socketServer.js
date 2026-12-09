
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

let io;

const allowedOrigins = [
  'http://localhost:5173',
  'https://isai-hackathon.vercel.app',
];

function isAllowedOrigin(origin) {
  if (!origin) return true;

  return (
    allowedOrigins.includes(origin) ||
    /^https:\/\/isai-hackathon-[a-z0-9-]+-dharunrajas-projects\.vercel\.app$/.test(origin)
  );
}

export function initializeSocketServer(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
          return callback(null, true);
        }

        return callback(new Error('Not allowed by Socket.IO CORS'));
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);

      if (!user) {
        return next(new Error('User not found'));
      }

      if (user.approvalStatus !== 'Approved' || !user.isActive) {
        return next(new Error('Account is not active or approved'));
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid or expired authentication token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`role:${socket.user.role}`);
    socket.join(`user:${socket.user._id}`);

    console.log(`Socket connected: ${socket.user.role}`);
    
    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.user.role}`);
    });
  });

  return io;
}

export function getIO() {
  return io;
}

export function emitInventoryUpdated() {
  if (!io) return;

  io.to('role:Admin')
    .to('role:Manager')
    .emit('inventory:updated', {
      type: 'inventory:updated',
      timestamp: new Date().toISOString(),
    });
}
