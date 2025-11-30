const express = require('express');
const router = express.Router();
const QuickAction = require('../models/QuickAction');
const { protect, admin } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

// Get all active quick actions
router.get('/', protect, async (req, res) => {
  try {
    const actions = await QuickAction.find({ isActive: true })
      .sort({ order: 1, createdAt: 1 });

    res.json({ actions });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الإجراءات السريعة' });
  }
});

// Get all quick actions (admin)
router.get('/all', protect, admin, apiLimiter, async (req, res) => {
  try {
    const actions = await QuickAction.find()
      .sort({ order: 1, createdAt: 1 });

    res.json({ actions });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الإجراءات السريعة' });
  }
});

// Create quick action
router.post('/', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { title, description, icon, link, linkType, order } = req.body;

    if (!title || !link) {
      return res.status(400).json({ message: 'العنوان والرابط مطلوبان' });
    }

    const action = await QuickAction.create({
      title,
      description: description || '',
      icon: icon || '',
      link,
      linkType: linkType || 'internal',
      order: order || 0
    });

    res.status(201).json({ message: 'تم إنشاء الإجراء السريع بنجاح', action });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في إنشاء الإجراء السريع', error: error.message });
  }
});

// Update quick action
router.put('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { title, description, icon, link, linkType, order, isActive } = req.body;
    const action = await QuickAction.findById(req.params.id);

    if (!action) {
      return res.status(404).json({ message: 'الإجراء السريع غير موجود' });
    }

    if (title) action.title = title;
    if (description !== undefined) action.description = description;
    if (icon !== undefined) action.icon = icon;
    if (link) action.link = link;
    if (linkType) action.linkType = linkType;
    if (order !== undefined) action.order = order;
    if (isActive !== undefined) action.isActive = isActive;

    await action.save();

    res.json({ message: 'تم تحديث الإجراء السريع بنجاح', action });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في تحديث الإجراء السريع' });
  }
});

// Delete quick action
router.delete('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const action = await QuickAction.findById(req.params.id);
    if (!action) {
      return res.status(404).json({ message: 'الإجراء السريع غير موجود' });
    }

    await QuickAction.findByIdAndDelete(req.params.id);

    res.json({ message: 'تم حذف الإجراء السريع بنجاح' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في حذف الإجراء السريع' });
  }
});

module.exports = router;

