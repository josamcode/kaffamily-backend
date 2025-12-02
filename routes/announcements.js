const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Announcement = require('../models/Announcement');
const { protect, admin } = require('../middleware/auth');
const { apiLimiter, uploadLimiter } = require('../middleware/rateLimiter');
const { processImage } = require('../utils/imageProcessor');
const { safeUnlink } = require('../utils/fileUtils');

// Configure multer for image upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    const tempDir = path.join(uploadPath, 'temp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    cb(null, tempDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp|heic|heif/;
    const ext = path.extname(file.originalname).toLowerCase();
    const extname = allowedTypes.test(ext);
    const mimetype = allowedTypes.test(file.mimetype) ||
      /^image\/(heic|heif|heic-sequence|heif-sequence)$/i.test(file.mimetype) ||
      /\.(heic|heif)$/i.test(ext);
    if (extname || mimetype) {
      cb(null, true);
    } else {
      cb(new Error('نوع الملف غير مدعوم. يرجى رفع صورة فقط'));
    }
  }
});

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

// Upload announcement image
router.post('/:id/image', protect, admin, uploadLimiter, upload.single('image'), async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) {
      return res.status(404).json({ message: 'الإعلان غير موجود' });
    }

    if (!req.file) {
      return res.status(400).json({ message: 'لم يتم رفع أي ملف' });
    }

    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    const imagesDir = path.join(uploadPath, 'images');
    if (!fs.existsSync(imagesDir)) {
      fs.mkdirSync(imagesDir, { recursive: true });
    }

    // Delete old image if exists
    if (announcement.image) {
      const oldImagePath = path.join(uploadPath, announcement.image);
      await safeUnlink(oldImagePath);
    }

    // Process and save image
    const processed = await processImage(req.file.path, imagesDir, req.file.originalname);
    const imagePath = processed.path.replace(/\\/g, '/');

    // Delete temp file
    await safeUnlink(req.file.path);

    // Update announcement with image path
    announcement.image = imagePath.replace(uploadPath + '/', '');
    await announcement.save();

    res.json({
      message: 'تم رفع الصورة بنجاح',
      image: imagePath.replace(uploadPath + '/', '')
    });
  } catch (error) {
    // Clean up temp file if exists
    if (req.file) {
      await safeUnlink(req.file.path);
    }
    res.status(500).json({ message: 'خطأ في رفع الصورة', error: error.message });
  }
});

// Delete announcement
router.delete('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) {
      return res.status(404).json({ message: 'الإعلان غير موجود' });
    }

    // Delete image if exists
    if (announcement.image) {
      const uploadPath = process.env.UPLOAD_PATH || './uploads';
      const oldImagePath = path.join(uploadPath, announcement.image);
      await safeUnlink(oldImagePath);
    }

    await Announcement.findByIdAndDelete(req.params.id);

    res.json({ message: 'تم حذف الإعلان بنجاح' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في حذف الإعلان' });
  }
});

module.exports = router;

