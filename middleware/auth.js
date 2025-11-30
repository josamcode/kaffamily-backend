const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Protect routes - require authentication
exports.protect = async (req, res, next) => {
  try {
    let token;

    // Check for token in headers
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.session && req.session.token) {
      token = req.session.token;
    }

    if (!token) {
      return res.status(401).json({ message: 'غير مصرح، يرجى تسجيل الدخول' });
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production');
      req.user = await User.findById(decoded.id).select('-password');
      
      if (!req.user) {
        return res.status(401).json({ message: 'المستخدم غير موجود' });
      }

      if (req.user.status !== 'approved') {
        return res.status(403).json({ 
          message: 'حسابك في انتظار الموافقة',
          status: req.user.status,
          rejectionReason: req.user.rejectionReason
        });
      }

      next();
    } catch (error) {
      return res.status(401).json({ message: 'رمز الدخول غير صالح' });
    }
  } catch (error) {
    res.status(500).json({ message: 'خطأ في الخادم' });
  }
};

// Admin only
exports.admin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'غير مصرح - يجب أن تكون مسؤولاً' });
  }
  next();
};

// Generate JWT token
exports.generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production', {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });
};

