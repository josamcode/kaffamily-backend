const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const session = require('express-session');
const path = require('path');
const fs = require('fs');
const { protect } = require('./middleware/auth');
const { verifySignedUrl } = require('./utils/zipGenerator');

// Load environment variables
dotenv.config();

const app = express();

// Ensure upload directory exists
const uploadPath = process.env.UPLOAD_PATH || './uploads';
if (!fs.existsSync(uploadPath)) {
  fs.mkdirSync(uploadPath, { recursive: true });
}

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  }
}));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, uploadPath)));

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/kaf')
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/collections', require('./routes/collections'));
app.use('/api/images', require('./routes/images'));
app.use('/api/announcements', require('./routes/announcements'));
app.use('/api/staff', require('./routes/staff'));
app.use('/api/games', require('./routes/games'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/quick-actions', require('./routes/quickActions'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// Download handler (signed URL)
app.get('/api/collections/download/:filePath', protect, async (req, res) => {
  let fullPath = null;
  try {
    const { filePath } = req.params;
    const { expires, signature } = req.query;

    if (!verifySignedUrl(decodeURIComponent(filePath), expires, signature)) {
      return res.status(403).json({ message: 'رابط التحميل غير صالح أو منتهي الصلاحية' });
    }

    // Normalize path separators (Windows uses \, convert to /)
    const normalizedPath = decodeURIComponent(filePath).replace(/\\/g, '/');
    fullPath = path.join(process.env.UPLOAD_PATH || './uploads', normalizedPath);

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'الملف غير موجود' });
    }

    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || 'http://localhost:3000');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');

    // Get filename for download
    const filename = path.basename(fullPath);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/zip');

    // Use stream instead of res.download() to have better control
    const fileStream = fs.createReadStream(fullPath);

    fileStream.on('error', (err) => {
      console.error('File stream error:', err);
      if (!res.headersSent) {
        res.status(500).json({ message: 'خطأ في التحميل' });
      }
    });

    fileStream.on('end', () => {
      // File stream ended, wait a bit then delete
      setTimeout(async () => {
        if (fullPath && fs.existsSync(fullPath)) {
          const { safeUnlink } = require('./utils/fileUtils');
          try {
            await safeUnlink(fullPath);
            // Verify deletion
            if (!fs.existsSync(fullPath)) {
              console.log('ZIP file deleted successfully:', fullPath);
            } else {
              console.warn('ZIP file still exists after deletion attempt:', fullPath);
              // Try direct deletion as fallback
              try {
                fs.unlinkSync(fullPath);
                if (!fs.existsSync(fullPath)) {
                  console.log('ZIP file deleted using direct method:', fullPath);
                } else {
                  console.error('ZIP file still exists after direct deletion attempt');
                }
              } catch (directErr) {
                console.error('Failed to delete ZIP file even with direct method:', directErr.message);
              }
            }
          } catch (unlinkErr) {
            console.error('Error deleting ZIP file:', unlinkErr);
            // Try direct deletion as fallback
            try {
              if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
                if (!fs.existsSync(fullPath)) {
                  console.log('ZIP file deleted using direct fallback:', fullPath);
                }
              }
            } catch (directErr) {
              console.error('Failed to delete ZIP file:', directErr.message);
            }
          }
        }
      }, 2000); // Wait 2 seconds after stream ends
    });

    // Pipe file to response
    fileStream.pipe(res);
  } catch (error) {
    console.error('Download route error:', error);
    res.status(500).json({ message: 'خطأ في التحميل' });
  }
});

// Delete ZIP file endpoint (optional - for explicit deletion)
app.delete('/api/collections/download/:filePath', protect, async (req, res) => {
  try {
    const { filePath } = req.params;
    const { expires, signature } = req.query;

    if (!verifySignedUrl(decodeURIComponent(filePath), expires, signature)) {
      return res.status(403).json({ message: 'رابط التحميل غير صالح أو منتهي الصلاحية' });
    }

    // Normalize path separators
    const normalizedPath = decodeURIComponent(filePath).replace(/\\/g, '/');
    const fullPath = path.join(process.env.UPLOAD_PATH || './uploads', normalizedPath);

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'الملف غير موجود' });
    }

    // Delete the file
    fs.unlink(fullPath, (err) => {
      if (err) {
        console.error('Error deleting ZIP file:', err);
        return res.status(500).json({ message: 'خطأ في حذف الملف' });
      }
      res.json({ message: 'تم حذف الملف بنجاح' });
    });
  } catch (error) {
    console.error('Delete ZIP route error:', error);
    res.status(500).json({ message: 'خطأ في حذف الملف' });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    message: err.message || 'Internal server error',
    error: process.env.NODE_ENV === 'development' ? err.stack : {}
  });
});

// Cleanup old ZIP files on startup and periodically
function cleanupOldZipFiles() {
  try {
    const zipDir = path.join(process.env.UPLOAD_PATH || './uploads', 'zips');
    if (!fs.existsSync(zipDir)) {
      return;
    }

    const files = fs.readdirSync(zipDir);
    const now = Date.now();
    const maxAge = 60 * 60 * 1000; // 1 hour in milliseconds

    files.forEach((file) => {
      if (file.endsWith('.zip')) {
        const filePath = path.join(zipDir, file);
        try {
          const stats = fs.statSync(filePath);
          const age = now - stats.mtime.getTime();

          if (age > maxAge) {
            fs.unlinkSync(filePath);
            console.log('Cleaned up old ZIP file:', filePath);
          }
        } catch (err) {
          console.error('Error cleaning up ZIP file:', file, err.message);
        }
      }
    });
  } catch (error) {
    console.error('Error in cleanup function:', error);
  }
}

// Run cleanup on startup
cleanupOldZipFiles();

// Run cleanup every 30 minutes
// setInterval(cleanupOldZipFiles, 120 * 60 * 1000);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = app;

