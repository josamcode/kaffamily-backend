const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { protect, admin } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

// Get all users (admin only)
router.get('/', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { status, role, search } = req.query;
    const query = {};

    if (status) query.status = status;
    if (role) query.role = role;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { mobile: { $regex: search, $options: 'i' } }
      ];
    }

    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .populate('approvedBy', 'name');

    res.json({ users });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب المستخدمين' });
  }
});

// Get pending users
router.get('/pending', protect, admin, apiLimiter, async (req, res) => {
  try {
    const users = await User.find({ status: 'pending' })
      .select('-password')
      .sort({ createdAt: -1 });

    res.json({ users });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الطلبات المعلقة' });
  }
});

// Approve user
router.post('/:id/approve', protect, admin, apiLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'المستخدم غير موجود' });
    }

    user.status = 'approved';
    user.approvedAt = new Date();
    user.approvedBy = req.user._id;
    user.rejectionReason = '';
    await user.save();

    res.json({ message: 'تم الموافقة على المستخدم بنجاح', user });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في الموافقة على المستخدم' });
  }
});

// Reject user
router.post('/:id/reject', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || reason.trim() === '') {
      return res.status(400).json({ message: 'يجب إدخال سبب الرفض' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'المستخدم غير موجود' });
    }

    user.status = 'rejected';
    user.rejectedAt = new Date();
    user.rejectionReason = reason;
    await user.save();

    res.json({ message: 'تم رفض المستخدم', user });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في رفض المستخدم' });
  }
});

// Update user role
router.put('/:id/role', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'دور غير صالح' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'المستخدم غير موجود' });
    }

    user.role = role;
    await user.save();

    res.json({ message: 'تم تحديث دور المستخدم', user });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في تحديث دور المستخدم' });
  }
});

// Delete user
router.delete('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'المستخدم غير موجود' });
    }

    await User.findByIdAndDelete(req.params.id);
    res.json({ message: 'تم حذف المستخدم بنجاح' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في حذف المستخدم' });
  }
});

// Get current user profile
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'المستخدم غير موجود' });
    }
    res.json({ user });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب بيانات المستخدم' });
  }
});

module.exports = router;

