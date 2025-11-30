const rateLimit = require('express-rate-limit');

// General API rate limiter
exports.apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: { message: 'تم تجاوز الحد المسموح من الطلبات، يرجى المحاولة لاحقاً' },
  standardHeaders: true,
  legacyHeaders: false
});

// Strict rate limiter for downloads and ZIP generation
exports.downloadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // 10 downloads per hour
  message: { message: 'تم تجاوز الحد المسموح من التحميلات، يرجى المحاولة لاحقاً' },
  standardHeaders: true,
  legacyHeaders: false
});

// Upload rate limiter
exports.uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 50, // 50 uploads per hour
  message: { message: 'تم تجاوز الحد المسموح من الرفع، يرجى المحاولة لاحقاً' },
  standardHeaders: true,
  legacyHeaders: false
});

