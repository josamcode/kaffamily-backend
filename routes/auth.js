const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Analytics = require('../models/Analytics');
const { generateToken, protect } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

// Register new user
router.post('/register', apiLimiter, [
  body('name').trim().notEmpty().withMessage('الاسم مطلوب'),
  body('mobile').matches(/^01\d{9}$/).withMessage('رقم الجوال يجب أن يكون بصيغة 01xxxxxxxxx'),
  body('country').trim().notEmpty().withMessage('البلد مطلوب'),
  body('dateOfBirth').notEmpty().withMessage('تاريخ الميلاد مطلوب'),
  body('password').isLength({ min: 6 }).withMessage('كلمة المرور يجب أن تكون 6 أحرف على الأقل')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, mobile, country, dateOfBirth, college, university, residence, password } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ mobile });
    if (existingUser) {
      return res.status(400).json({ message: 'رقم الجوال مسجل بالفعل' });
    }

    // Create user with pending status
    const user = await User.create({
      name,
      mobile,
      country,
      dateOfBirth: new Date(dateOfBirth),
      college: college || '',
      university: university || '',
      residence: residence || '',
      password,
      status: 'pending'
    });

    res.status(201).json({
      message: 'تم التسجيل بنجاح. حسابك في انتظار موافقة المسؤول',
      userId: user._id,
      status: user.status
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'خطأ في التسجيل', error: error.message });
  }
});

// Login
router.post('/login', apiLimiter, [
  body('mobile').matches(/^01\d{9}$/).withMessage('رقم الجوال يجب أن يكون بصيغة 01xxxxxxxxx'),
  body('password').notEmpty().withMessage('كلمة المرور مطلوبة')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { mobile, password } = req.body;

    const user = await User.findOne({ mobile });
    if (!user) {
      return res.status(401).json({ message: 'رقم الجوال أو كلمة المرور غير صحيحة' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'رقم الجوال أو كلمة المرور غير صحيحة' });
    }

    // Check account status
    if (user.status === 'pending') {
      return res.status(403).json({ 
        message: 'حسابك في انتظار الموافقة',
        status: 'pending'
      });
    }

    if (user.status === 'rejected') {
      return res.status(403).json({ 
        message: 'تم رفض حسابك',
        status: 'rejected',
        rejectionReason: user.rejectionReason
      });
    }

    // Generate token
    const token = generateToken(user._id);

    // Set session
    req.session.userId = user._id;
    req.session.token = token;

    // Log analytics
    await Analytics.create({
      visitType: 'page_entry',
      page: 'login',
      user: user._id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.json({
      message: 'تم تسجيل الدخول بنجاح',
      token,
      user: {
        id: user._id,
        name: user.name,
        mobile: user.mobile,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'خطأ في تسجيل الدخول', error: error.message });
  }
});

// Logout
router.post('/logout', protect, (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ message: 'خطأ في تسجيل الخروج' });
    }
    res.json({ message: 'تم تسجيل الخروج بنجاح' });
  });
});

// Get current user
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    res.json({ user });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب بيانات المستخدم' });
  }
});

// Check status
router.get('/status', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('status rejectionReason');
    res.json({ 
      status: user.status,
      rejectionReason: user.rejectionReason || ''
    });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب حالة الحساب' });
  }
});

module.exports = router;

