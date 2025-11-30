const express = require('express');
const router = express.Router();
const Announcement = require('../models/Announcement');
const { protect, admin } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

// Get all active announcements
router.get('/', protect, async (req, res) => {
  try {
    const { type } = req.query;
    const query = { isActive: true };
    
    if (type) {
      query.type = type;
    }

    const announcements = await Announcement.find(query)
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 });

    res.json({ announcements });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الإعلانات' });
  }
});

// Get all announcements (admin)
router.get('/all', protect, admin, apiLimiter, async (req, res) => {
  try {
    const announcements = await Announcement.find()
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 });

    res.json({ announcements });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الإعلانات' });
  }
});

// Get single announcement
router.get('/:id', protect, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id)
      .populate('createdBy', 'name');

    if (!announcement) {
      return res.status(404).json({ message: 'الإعلان غير موجود' });
    }

    res.json({ announcement });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الإعلان' });
  }
});

// Create announcement
router.post('/', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { title, content, type, image, expiresAt } = req.body;

    if (!title || !content) {
      return res.status(400).json({ message: 'العنوان والمحتوى مطلوبان' });
    }

    const announcement = await Announcement.create({
      title,
      content,
      type: type || 'general',
      image: image || '',
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      createdBy: req.user._id
    });

    res.status(201).json({ message: 'تم إنشاء الإعلان بنجاح', announcement });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في إنشاء الإعلان', error: error.message });
  }
});

// Update announcement
router.put('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { title, content, type, image, isActive, expiresAt } = req.body;
    const announcement = await Announcement.findById(req.params.id);

    if (!announcement) {
      return res.status(404).json({ message: 'الإعلان غير موجود' });
    }

    if (title) announcement.title = title;
    if (content) announcement.content = content;
    if (type) announcement.type = type;
    if (image !== undefined) announcement.image = image;
    if (isActive !== undefined) announcement.isActive = isActive;
    if (expiresAt) announcement.expiresAt = new Date(expiresAt);

    await announcement.save();

    res.json({ message: 'تم تحديث الإعلان بنجاح', announcement });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في تحديث الإعلان' });
  }
});

// Delete announcement
router.delete('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) {
      return res.status(404).json({ message: 'الإعلان غير موجود' });
    }

    await Announcement.findByIdAndDelete(req.params.id);

    res.json({ message: 'تم حذف الإعلان بنجاح' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في حذف الإعلان' });
  }
});

module.exports = router;

