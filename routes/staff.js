const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Staff = require('../models/Staff');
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

// Get all active staff
router.get('/', protect, async (req, res) => {
  try {
    const staff = await Staff.find({ isActive: true })
      .sort({ order: 1, createdAt: 1 });

    res.json({ staff });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب أعضاء الفريق' });
  }
});

// Get all staff (admin)
router.get('/all', protect, admin, apiLimiter, async (req, res) => {
  try {
    const staff = await Staff.find()
      .sort({ order: 1, createdAt: 1 });

    res.json({ staff });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب أعضاء الفريق' });
  }
});

// Upload staff image
router.post('/:id/image', protect, admin, uploadLimiter, upload.single('image'), async (req, res) => {
  try {
    const staff = await Staff.findById(req.params.id);
    if (!staff) {
      return res.status(404).json({ message: 'عضو الفريق غير موجود' });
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
    if (staff.image) {
      const oldImagePath = path.join(uploadPath, staff.image);
      await safeUnlink(oldImagePath);
    }

    // Process and save image
    const processed = await processImage(req.file.path, imagesDir, req.file.originalname);
    const imagePath = processed.path.replace(/\\/g, '/');

    // Delete temp file
    await safeUnlink(req.file.path);

    // Update staff with new image
    staff.image = imagePath;
    await staff.save();

    res.json({ 
      message: 'تم رفع الصورة بنجاح', 
      image: imagePath 
    });
  } catch (error) {
    if (req.file) {
      await safeUnlink(req.file.path);
    }
    res.status(500).json({ message: 'خطأ في رفع الصورة', error: error.message });
  }
});

// Create staff member
router.post('/', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { name, role, contactNumber, email, order, image } = req.body;

    if (!name || !role || !contactNumber) {
      return res.status(400).json({ message: 'الاسم والمنصب ورقم الاتصال مطلوبة' });
    }

    if (!/^01\d{9}$/.test(contactNumber)) {
      return res.status(400).json({ message: 'رقم الاتصال يجب أن يكون بصيغة 01xxxxxxxxx' });
    }

    const staff = await Staff.create({
      name,
      role,
      contactNumber,
      email: email || '',
      image: image || '',
      order: order || 0
    });

    res.status(201).json({ message: 'تم إضافة عضو الفريق بنجاح', staff });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في إضافة عضو الفريق', error: error.message });
  }
});

// Update staff member
router.put('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { name, role, contactNumber, email, order, isActive, image } = req.body;
    const staff = await Staff.findById(req.params.id);

    if (!staff) {
      return res.status(404).json({ message: 'عضو الفريق غير موجود' });
    }

    if (name) staff.name = name;
    if (role) staff.role = role;
    if (contactNumber) {
      if (!/^01\d{9}$/.test(contactNumber)) {
        return res.status(400).json({ message: 'رقم الاتصال يجب أن يكون بصيغة 01xxxxxxxxx' });
      }
      staff.contactNumber = contactNumber;
    }
    if (email !== undefined) staff.email = email;
    if (image !== undefined) staff.image = image;
    if (order !== undefined) staff.order = order;
    if (isActive !== undefined) staff.isActive = isActive;

    await staff.save();

    res.json({ message: 'تم تحديث عضو الفريق بنجاح', staff });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في تحديث عضو الفريق' });
  }
});

// Delete staff member
router.delete('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const staff = await Staff.findById(req.params.id);
    if (!staff) {
      return res.status(404).json({ message: 'عضو الفريق غير موجود' });
    }

    // Delete associated image if exists
    if (staff.image) {
      const uploadPath = process.env.UPLOAD_PATH || './uploads';
      const imagePath = path.join(uploadPath, staff.image);
      await safeUnlink(imagePath);
    }

    await Staff.findByIdAndDelete(req.params.id);

    res.json({ message: 'تم حذف عضو الفريق بنجاح' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في حذف عضو الفريق' });
  }
});

module.exports = router;

