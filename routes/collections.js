const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Collection = require('../models/Collection');
const Image = require('../models/Image');
const { protect, admin } = require('../middleware/auth');
const { downloadLimiter, uploadLimiter } = require('../middleware/rateLimiter');
const { generateZip, generateSignedUrl, verifySignedUrl } = require('../utils/zipGenerator');
const { processImage } = require('../utils/imageProcessor');
const { safeUnlink, safeUnlinkMultiple } = require('../utils/fileUtils');

// Configure multer for multiple files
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
    // Note: Maximum number of files is set in upload.array() call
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
      cb(new Error('نوع الملف غير مدعوم'));
    }
  }
});

// Get all collections
router.get('/', protect, async (req, res) => {
  try {
    const collections = await Collection.find()
      .populate('images')
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 });

    res.json({ collections });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب المجموعات' });
  }
});

// Get single collection
router.get('/:id', protect, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id)
      .populate('images')
      .populate('createdBy', 'name');

    if (!collection) {
      return res.status(404).json({ message: 'المجموعة غير موجودة' });
    }

    res.json({ collection });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب المجموعة' });
  }
});

// Create collection
router.post('/', protect, [
  express.json(),
  express.urlencoded({ extended: true })
], async (req, res) => {
  try {
    const { name, description, tags, storageMode, googleDriveLink } = req.body;

    if (!name || name.trim() === '') {
      return res.status(400).json({ message: 'اسم المجموعة مطلوب' });
    }

    const collection = await Collection.create({
      name,
      description: description || '',
      tags: tags || [],
      storageMode: storageMode || 'local',
      googleDriveLink: googleDriveLink || '',
      createdBy: req.user._id
    });

    res.status(201).json({ message: 'تم إنشاء المجموعة بنجاح', collection });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في إنشاء المجموعة', error: error.message });
  }
});

// Upload images to collection
router.post('/:id/images', protect, uploadLimiter, upload.array('images', 200), async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) {
      return res.status(404).json({ message: 'المجموعة غير موجودة' });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'لم يتم رفع أي ملفات' });
    }

    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    const imagesDir = path.join(uploadPath, 'images');
    if (!fs.existsSync(imagesDir)) {
      fs.mkdirSync(imagesDir, { recursive: true });
    }

    const uploadedImages = [];
    const tempFilesToCleanup = [];

    for (const file of req.files) {
      try {
        const processed = await processImage(file.path, imagesDir, file.originalname);
        const filename = path.basename(processed.path);

        const image = await Image.create({
          filename: filename,
          originalName: file.originalname,
          path: processed.path,
          webpPath: '', // No longer used, kept for backward compatibility
          size: processed.size,
          mimeType: file.mimetype,
          width: processed.width,
          height: processed.height,
          collectionRef: collection._id,
          uploadedBy: req.user._id
        });

        collection.images.push(image._id);
        uploadedImages.push(image);

        // Add temp file to cleanup list (don't delete immediately)
        tempFilesToCleanup.push(file.path);

        // Set cover image if not set
        if (!collection.coverImage) {
          collection.coverImage = processed.path.replace(/\\/g, '/'); // Normalize path
        }
      } catch (error) {
        console.error('Error processing file:', file.originalname, error);
        // Add temp file to cleanup list
        tempFilesToCleanup.push(file.path);
      }
    }

    // Clean up all temp files after processing (with delay to ensure file handles are released)
    setTimeout(async () => {
      for (const tempFile of tempFilesToCleanup) {
        await safeUnlink(tempFile);
      }
    }, 1000); // Wait 1 second before cleanup

    await collection.save();

    res.status(201).json({
      message: `تم رفع ${uploadedImages.length} صورة بنجاح`,
      images: uploadedImages
    });
  } catch (error) {
    // Clean up temp files safely
    if (req.files && req.files.length > 0) {
      const tempFiles = req.files.map(file => file.path).filter(path => path);
      await safeUnlinkMultiple(tempFiles);
    }
    res.status(500).json({ message: 'خطأ في رفع الصور', error: error.message });
  }
});

// Update collection
router.put('/:id', protect, async (req, res) => {
  try {
    const { name, description, tags, coverImage } = req.body;
    const collection = await Collection.findById(req.params.id);

    if (!collection) {
      return res.status(404).json({ message: 'المجموعة غير موجودة' });
    }

    // Check permissions
    if (req.user.role !== 'admin' && collection.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'غير مصرح لك بتعديل هذه المجموعة' });
    }

    if (name) collection.name = name;
    if (description !== undefined) collection.description = description;
    if (tags) collection.tags = tags;
    if (coverImage) collection.coverImage = coverImage;

    await collection.save();

    res.json({ message: 'تم تحديث المجموعة بنجاح', collection });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في تحديث المجموعة' });
  }
});

// Delete collection
router.delete('/:id', protect, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) {
      return res.status(404).json({ message: 'المجموعة غير موجودة' });
    }

    // Check permissions
    if (req.user.role !== 'admin' && collection.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'غير مصرح لك بحذف هذه المجموعة' });
    }

    // Delete associated images
    const images = await Image.find({ collectionRef: collection._id });
    for (const image of images) {
      await safeUnlink(image.path);
      await safeUnlink(image.webpPath);
      await Image.findByIdAndDelete(image._id);
    }

    await Collection.findByIdAndDelete(req.params.id);

    res.json({ message: 'تم حذف المجموعة بنجاح' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في حذف المجموعة' });
  }
});

// Increment download count
router.post('/:id/download-count', protect, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) {
      return res.status(404).json({ message: 'المجموعة غير موجودة' });
    }

    collection.downloadCount += 1;
    await collection.save();

    res.json({ message: 'تم تحديث عداد التحميل', downloadCount: collection.downloadCount });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في تحديث عداد التحميل' });
  }
});

// Download collection as ZIP
router.get('/:id/download', protect, downloadLimiter, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id)
      .populate('images');

    if (!collection) {
      return res.status(404).json({ message: 'المجموعة غير موجودة' });
    }

    if (collection.storageMode === 'google_drive') {
      return res.json({
        message: 'المجموعة مخزنة على Google Drive',
        downloadLink: collection.googleDriveLink
      });
    }

    if (!collection.images || collection.images.length === 0) {
      return res.status(400).json({ message: 'لا توجد صور في هذه المجموعة' });
    }

    // Generate ZIP
    const zipDir = path.join(process.env.UPLOAD_PATH || './uploads', 'zips');
    if (!fs.existsSync(zipDir)) {
      fs.mkdirSync(zipDir, { recursive: true });
    }

    const zipFilename = `${collection.name.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}.zip`;
    const zipPath = path.join(zipDir, zipFilename);

    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    const imagesDir = path.join(uploadPath, 'images');

    // Helper function to get full path from image path
    const getFullImagePath = (imgPath) => {
      if (!imgPath) return null;

      // If path is already absolute, use it
      if (path.isAbsolute(imgPath)) {
        return path.normalize(imgPath);
      }

      // Remove leading slashes and normalize
      const cleanPath = imgPath.replace(/^\/+/, '').replace(/\\/g, '/');

      // If path starts with 'uploads/' or 'images/', remove that prefix
      let relativePath = cleanPath;
      if (cleanPath.startsWith('uploads/')) {
        relativePath = cleanPath.replace(/^uploads\//, '');
      } else if (cleanPath.startsWith('images/')) {
        relativePath = cleanPath.replace(/^images\//, '');
      }

      // Try images directory first (most common case)
      let fullPath = path.join(imagesDir, relativePath);
      if (fs.existsSync(fullPath)) {
        return path.normalize(fullPath);
      }

      // Try uploads root
      fullPath = path.join(uploadPath, relativePath);
      if (fs.existsSync(fullPath)) {
        return path.normalize(fullPath);
      }

      // Try as direct relative path
      fullPath = path.join(uploadPath, cleanPath);
      if (fs.existsSync(fullPath)) {
        return path.normalize(fullPath);
      }

      // Last resort: try with just the filename in images directory
      const filename = path.basename(cleanPath);
      fullPath = path.join(imagesDir, filename);
      if (fs.existsSync(fullPath)) {
        return path.normalize(fullPath);
      }

      return null;
    };

    // Filter and map images with proper path handling
    const imagePaths = collection.images
      .map(img => {
        if (!img || !img.path) return null;
        return getFullImagePath(img.path);
      })
      .filter(fullPath => fullPath !== null && fs.existsSync(fullPath));

    if (imagePaths.length === 0) {
      console.error('No valid images found for collection:', collection._id);
      console.error('Collection images count:', collection.images?.length || 0);
      if (collection.images && collection.images.length > 0) {
        console.error('Sample image paths:', collection.images.slice(0, 3).map(img => img?.path));
        console.error('Upload path:', uploadPath);
        console.error('Images dir:', imagesDir);
      }
      return res.status(400).json({ message: 'لا توجد صور صالحة للتحميل' });
    }

    console.log(`Found ${imagePaths.length} valid images out of ${collection.images?.length || 0} total images`);

    await generateZip(imagePaths, zipPath);

    // Generate signed URL
    const signedUrl = generateSignedUrl(zipPath, 3600); // 1 hour expiry

    // Update download count
    collection.downloadCount += 1;
    await collection.save();

    // Generate relative path for signed URL (normalize to forward slashes)
    const relativePath = path.relative(path.join(process.env.UPLOAD_PATH || './uploads'), zipPath).replace(/\\/g, '/');
    const signedUrlData = generateSignedUrl(relativePath, 3600);

    res.json({
      message: 'تم إنشاء ملف ZIP بنجاح',
      downloadUrl: `/api/collections/download/${encodeURIComponent(relativePath)}?expires=${signedUrlData.expires}&signature=${signedUrlData.signature}`,
      deleteUrl: `/api/collections/download/${encodeURIComponent(relativePath)}?expires=${signedUrlData.expires}&signature=${signedUrlData.signature}`,
      expiresAt: signedUrlData.expiresAt,
      fileSize: fs.statSync(zipPath).size,
      filePath: relativePath
    });
  } catch (error) {
    console.error('ZIP generation error:', error);
    res.status(500).json({ message: 'خطأ في إنشاء ملف ZIP', error: error.message });
  }
});

// Download handler (signed URL) - moved to server.js as separate route

module.exports = router;


