const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Image = require('../models/Image');
const { protect } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/rateLimiter');
const { processImage, generateThumbnail } = require('../utils/imageProcessor');
const { safeUnlink } = require('../utils/fileUtils');

// Configure multer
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
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024 // 10MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp|heic|heif/;
    const ext = path.extname(file.originalname).toLowerCase();
    const extname = allowedTypes.test(ext);

    // Check mimetype or extension for HEIC/HEIF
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

// Upload image
router.post('/upload', protect, uploadLimiter, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'لم يتم رفع أي ملف' });
    }

    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    const imagesDir = path.join(uploadPath, 'images');
    if (!fs.existsSync(imagesDir)) {
      fs.mkdirSync(imagesDir, { recursive: true });
    }

    const processed = await processImage(req.file.path, imagesDir, req.file.originalname);
    const filename = path.basename(processed.path);

    // Generate thumbnail (optional)
    const thumbnailPath = await generateThumbnail(processed.path, imagesDir, filename);

    // Delete temp file safely
    await safeUnlink(req.file.path);

    // Save to database
    const image = await Image.create({
      filename: filename,
      originalName: req.file.originalname,
      path: processed.path,
      webpPath: '', // No longer used, kept for backward compatibility
      size: processed.size,
      mimeType: req.file.mimetype,
      width: processed.width,
      height: processed.height,
      uploadedBy: req.user._id
    });

    res.status(201).json({
      message: 'تم رفع الصورة بنجاح',
      image: {
        id: image._id,
        filename: image.filename,
        path: processed.path.replace(/\\/g, '/'), // Normalize path
        thumbnail: thumbnailPath ? `/uploads/images/${path.basename(thumbnailPath)}` : null,
        size: image.size,
        width: image.width,
        height: image.height
      }
    });
  } catch (error) {
    // Clean up temp file if exists
    if (req.file) {
      await safeUnlink(req.file.path);
    }
    console.error('Upload error:', error);
    res.status(500).json({ message: 'خطأ في رفع الصورة', error: error.message });
  }
});

// Get all images
router.get('/', protect, async (req, res) => {
  try {
    const { collection } = req.query;
    const query = {};
    if (collection) {
      query.collectionRef = collection;
    }

    const images = await Image.find(query)
      .populate('uploadedBy', 'name')
      .populate('collectionRef', 'name')
      .sort({ createdAt: -1 });

    res.json({ images });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الصور' });
  }
});

// Get single image
router.get('/:id', protect, async (req, res) => {
  try {
    const image = await Image.findById(req.params.id)
      .populate('uploadedBy', 'name')
      .populate('collectionRef', 'name');

    if (!image) {
      return res.status(404).json({ message: 'الصورة غير موجودة' });
    }

    res.json({ image });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الصورة' });
  }
});

// Delete image
router.delete('/:id', protect, async (req, res) => {
  try {
    const image = await Image.findById(req.params.id);
    if (!image) {
      return res.status(404).json({ message: 'الصورة غير موجودة' });
    }

    // Check permissions (admin or owner)
    if (req.user.role !== 'admin' && image.uploadedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'غير مصرح لك بحذف هذه الصورة' });
    }

    // Remove image from collection if it belongs to one
    if (image.collectionRef) {
      const Collection = require('../models/Collection');
      const collection = await Collection.findById(image.collectionRef);
      if (collection) {
        collection.images = collection.images.filter(
          imgId => imgId.toString() !== image._id.toString()
        );
        // If this was the cover image, clear it
        if (collection.coverImage === image.path) {
          collection.coverImage = collection.images.length > 0 ? null : collection.coverImage;
        }
        await collection.save();
      }
    }

    // Delete files safely
    await safeUnlink(image.path);
    if (image.webpPath) {
      await safeUnlink(image.webpPath);
    }
    // Delete thumbnail if exists
    const thumbnailPath = path.join(path.dirname(image.path), `thumb_${image.filename}`);
    await safeUnlink(thumbnailPath);

    await Image.findByIdAndDelete(req.params.id);

    res.json({ message: 'تم حذف الصورة بنجاح' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في حذف الصورة' });
  }
});

module.exports = router;

