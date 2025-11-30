const express = require('express');
const router = express.Router();
const Settings = require('../models/Settings');
const { protect, admin } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

// Get all settings
router.get('/', protect, async (req, res) => {
  try {
    const settings = await Settings.find();
    const settingsObj = {};

    settings.forEach(setting => {
      settingsObj[setting.key] = setting.value;
    });

    // Merge with defaults
    const defaults = Settings.schema.statics.getDefaultSettings();
    const merged = { ...defaults, ...settingsObj };

    res.json({ settings: merged });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الإعدادات' });
  }
});

// Get single setting
router.get('/:key', protect, async (req, res) => {
  try {
    const setting = await Settings.findOne({ key: req.params.key });

    if (!setting) {
      const defaults = Settings.schema.statics.getDefaultSettings();
      return res.json({ setting: defaults[req.params.key] || null });
    }

    res.json({ setting: setting.value });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الإعداد' });
  }
});

// Update setting (admin only)
router.put('/:key', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { value, category } = req.body;

    if (value === undefined) {
      return res.status(400).json({ message: 'القيمة مطلوبة' });
    }

    const setting = await Settings.findOneAndUpdate(
      { key: req.params.key },
      { value, category: category || 'general' },
      { upsert: true, new: true }
    );

    res.json({ message: 'تم تحديث الإعداد بنجاح', setting });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في تحديث الإعداد', error: error.message });
  }
});

// Update multiple settings
router.put('/', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { settings } = req.body;

    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ message: 'الإعدادات مطلوبة' });
    }

    console.log('Received settings to save:', JSON.stringify(settings, null, 2));
    console.log('Hero images:', settings.hero?.images);

    const updates = Object.keys(settings).map(key => {
      console.log(`Saving setting key: ${key}, value:`, settings[key]);
      return {
        updateOne: {
          filter: { key },
          update: { $set: { value: settings[key] } },
          upsert: true
        }
      };
    });

    const result = await Settings.bulkWrite(updates);
    console.log('Bulk write result:', result);

    // Verify the saved data
    const savedHero = await Settings.findOne({ key: 'hero' });
    console.log('Saved hero setting:', savedHero?.value);

    res.json({ message: 'تم تحديث الإعدادات بنجاح' });
  } catch (error) {
    console.error('Error saving settings:', error);
    res.status(500).json({ message: 'خطأ في تحديث الإعدادات', error: error.message });
  }
});

// Reset to defaults
router.post('/reset', protect, admin, apiLimiter, async (req, res) => {
  try {
    await Settings.deleteMany({});
    res.json({ message: 'تم إعادة تعيين الإعدادات إلى القيم الافتراضية' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في إعادة التعيين' });
  }
});

module.exports = router;

