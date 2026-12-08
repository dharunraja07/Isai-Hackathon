import cors from 'cors';
import express from 'express';
import { getDatabaseStatus } from './config/db.js';
import aiRoutes from './routes/aiRoutes.js';
import artisanRoutes from './routes/artisanRoutes.js';
import assignmentRoutes from './routes/assignmentRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import authRoutes from './routes/authRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import materialRoutes from './routes/materialRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import productRoutes from './routes/productRoutes.js';
import productionRoutes from './routes/productionRoutes.js';
import purchaseOrderRoutes from './routes/purchaseOrderRoutes.js';
import qualityRoutes from './routes/qualityRoutes.js';
import stockMovementRoutes from './routes/stockMovementRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';

const rateLimitBuckets = new Map();

function createRateLimiter({ windowMs, maxRequests, message }) {
  return (req, res, next) => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}`;
    const now = Date.now();
    const entry = rateLimitBuckets.get(key);

    if (!entry || now > entry.resetAt) {
      rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= maxRequests) {
      return res.status(429).json({
        success: false,
        message,
        data: null,
      });
    }

    entry.count += 1;
    return next();
  };
}

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
  message: 'Too many authentication requests. Please try again in a few minutes.',
});

const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  message: 'Too many AI requests. Please wait a moment before trying again.',
});

const app = express();
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});


const allowedOrigins = [
  "http://localhost:5173",
  "https://isai-hackathon.vercel.app"
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow production, localhost and Vercel preview deployments
      const isVercelPreview =
        origin &&
        /^https:\/\/isai-hackathon-[a-z0-9-]+-dharunrajas-projects\.vercel\.app$/.test(origin);

      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        isVercelPreview
      ) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'ArtisanERP API is running',
    data: {
      status: 'ok',
      environment: process.env.NODE_ENV || 'development',
      database: getDatabaseStatus(),
      timestamp: new Date().toISOString(),
    },
  });
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/purchase-orders', purchaseOrderRoutes);
app.use('/api/stock-movements', stockMovementRoutes);
app.use('/api/productions', productionRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/artisans', artisanRoutes);
app.use('/api/quality', qualityRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ai', aiLimiter, aiRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    data: null,
  });
});

app.use((err, req, res, next) => {
  console.error(err.stack || err.message);

  if (err.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5MB size limit.'
        : err.message || 'File upload error.';
    return res.status(400).json({ success: false, message, data: null });
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: messages.join(' ') || 'Validation failed.',
      data: null,
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid value for ${err.path || 'parameter'}.`,
      data: null,
    });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    return res.status(409).json({
      success: false,
      message: `A ${field} with this value already exists.`,
      data: null,
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal server error',
    data: null,
  });
});

export default app;
