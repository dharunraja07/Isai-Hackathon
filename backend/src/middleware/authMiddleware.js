import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const seenAssertionJtis = new Map();

function pruneSeenAssertions(nowSec) {
  if (seenAssertionJtis.size < 200) return;
  for (const [jti, exp] of seenAssertionJtis.entries()) {
    if (exp <= nowSec) {
      seenAssertionJtis.delete(jti);
    }
  }
}

async function resolveUserFromAssertion(assertionToken) {
  const assertionSecret = process.env.MCP_INTERNAL_ASSERTION_SECRET;
  if (!assertionSecret || assertionSecret.length < 16) {
    const err = new Error('MCP internal assertion authentication is not configured.');
    err.statusCode = 503;
    throw err;
  }

  const decoded = jwt.verify(assertionToken, assertionSecret, {
    algorithms: ['HS256'],
    issuer: 'artisanerp-mcp',
    audience: 'artisanerp-backend',
  });

  if (!decoded.jti || typeof decoded.jti !== 'string') {
    const err = new Error('MCP assertion token is missing a unique jti claim.');
    err.statusCode = 401;
    throw err;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  pruneSeenAssertions(nowSec);
  if (seenAssertionJtis.has(decoded.jti)) {
    const err = new Error('MCP assertion token replay detected.');
    err.statusCode = 401;
    throw err;
  }
  seenAssertionJtis.set(decoded.jti, typeof decoded.exp === 'number' ? decoded.exp : nowSec + 120);

  let user = null;
  if (decoded.userId) {
    user = await User.findById(decoded.userId);
  }
  if (!user && decoded.email && typeof decoded.email === 'string') {
    user = await User.findOne({ email: decoded.email.trim().toLowerCase() });
  }

  if (user && decoded.role && decoded.role !== user.role) {
    const err = new Error('MCP assertion role does not match authoritative user role.');
    err.statusCode = 403;
    throw err;
  }

  return user;
}

export async function protect(req, res, next) {
  try {
    const mcpAssertion = req.headers['x-mcp-assertion'];
    const authHeader = req.headers.authorization;

    let user = null;

    if (typeof mcpAssertion === 'string' && mcpAssertion.trim()) {
      user = await resolveUserFromAssertion(mcpAssertion.trim());
    } else if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      user = await User.findById(decoded.id);
    } else {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please provide a valid Bearer token.',
        data: null,
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User belonging to this token no longer exists.',
        data: null,
      });
    }

    if (user.approvalStatus === 'Pending') {
      return res.status(403).json({
        success: false,
        message: 'Your account is pending administrator approval.',
        data: null,
      });
    }

    if (user.approvalStatus === 'Rejected') {
      return res.status(403).json({
        success: false,
        message: 'Your account registration was rejected. Contact an administrator.',
        data: null,
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Contact an administrator.',
        data: null,
      });
    }

    req.user = user;
    next();
  } catch (error) {
    const statusCode = error.statusCode || 401;
    const isExpired = error.name === 'TokenExpiredError';
    return res.status(statusCode).json({
      success: false,
      message:
        error.statusCode === 503 || error.statusCode === 403 || error.statusCode === 401
          ? error.message
          : isExpired
            ? 'Session expired. Please log in again.'
            : 'Invalid authentication token.',
      data: null,
    });
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
        data: null,
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        data: null,
      });
    }

    next();
  };
}
