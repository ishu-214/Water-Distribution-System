const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tokenVersion: user.tokenVersion,
    },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function extractCookieToken(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== 'string') return '';
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === 'wl_session') {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return '';
}

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const cookieToken = extractCookieToken(req.headers.cookie);
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : cookieToken;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Provide a Bearer token or valid session.' });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ error: 'Server JWT configuration is missing' });
    }

    const payload = jwt.verify(token, secret);
    const user = await User.findById(payload.sub).select('+activeTokenHash');

    if (!user || !user.isActive || user.isDeleted) {
      return res.status(401).json({ error: 'Invalid or deactivated user account' });
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }

    if (user.activeTokenHash && user.activeTokenHash !== hashToken(token)) {
      return res.status(401).json({ error: 'Token has been revoked. Please sign in again.' });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Invalid or expired authentication token' });
    }
    next(err);
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action' });
    }
    next();
  };
}

module.exports = { authenticate, authorize, signToken, hashToken };
