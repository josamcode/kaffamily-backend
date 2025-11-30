const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

// Try to load heic-convert (optional, may not be available on all systems)
let convert = null;
try {
  convert = require('heic-convert');
} catch (error) {
  console.warn('heic-convert not available. HEIC conversion will be limited.');
}

/**
 * Process image: keep original format, resize only large images to 75%
 */
async function processImage(inputPath, outputDir, originalFilename) {
  try {
    // Get original file extension
    const ext = path.extname(originalFilename).toLowerCase();
    const baseName = path.basename(originalFilename, ext);

    // If HEIC/HEIF, convert to JPEG first
    let actualInputPath = inputPath;
    if (ext === '.heic' || ext === '.heif') {
      // Try to use heic-convert if available
      if (convert) {
        try {
          // Read HEIC file
          const inputBuffer = fs.readFileSync(inputPath);

          // Convert HEIC to JPEG using heic-convert
          const outputBuffer = await convert({
            buffer: inputBuffer,
            format: 'JPEG',
            quality: 0.95
          });

          // Save converted image to temp file
          const tempJpegPath = inputPath.replace(/\.(heic|heif)$/i, '.jpg');
          fs.writeFileSync(tempJpegPath, outputBuffer);

          // Use the converted JPEG file
          actualInputPath = tempJpegPath;

          // Clean up original HEIC file after conversion
          await fs.promises.unlink(inputPath).catch(() => { });
        } catch (heicError) {
          console.error('HEIC conversion error:', heicError);
          // Fall through to try Sharp directly
        }
      }

      // If heic-convert is not available or failed, try Sharp directly
      if (actualInputPath === inputPath) {
        try {
          // Try to process with Sharp directly (requires libheif support)
          const testMetadata = await sharp(inputPath).metadata();
          // If we get here, Sharp can handle it
          actualInputPath = inputPath;
        } catch (sharpError) {
          throw new Error('لا يمكن معالجة صورة HEIC. يرجى تحويل الصورة إلى JPEG أو PNG أولاً. لتثبيت دعم HEIC، قم بتثبيت: npm install heic-convert');
        }
      }
    }

    // Generate unique filename (use .jpg for HEIC conversions)
    const finalExt = (ext === '.heic' || ext === '.heif') ? '.jpg' : ext;
    const filename = `${Date.now()}-${Math.round(Math.random() * 1E9)}${finalExt}`;
    const outputPath = path.join(outputDir, filename);

    // Get image metadata
    const metadata = await sharp(actualInputPath).metadata();
    const originalWidth = metadata.width;
    const originalHeight = metadata.height;

    // Define threshold for "large" images (e.g., > 2000px in any dimension)
    const LARGE_IMAGE_THRESHOLD = 2000;
    const isLarge = originalWidth > LARGE_IMAGE_THRESHOLD || originalHeight > LARGE_IMAGE_THRESHOLD;

    let finalWidth = originalWidth;
    let finalHeight = originalHeight;
    let finalPath = outputPath;

    // Process image based on original format
    let sharpInstance = sharp(actualInputPath);

    // Resize large images to 75% of original size
    if (isLarge) {
      finalWidth = Math.round(originalWidth * 0.75);
      finalHeight = Math.round(originalHeight * 0.75);
      sharpInstance = sharpInstance.resize(finalWidth, finalHeight, {
        withoutEnlargement: true,
        fit: 'inside'
      });
    }

    // Preserve original format or convert HEIC/HEIF to JPEG
    switch (ext) {
      case '.jpg':
      case '.jpeg':
        if (isLarge) {
          await sharpInstance.jpeg({ quality: 90 }).toFile(outputPath);
        } else {
          // For small images, just copy with minimal processing
          await sharpInstance.jpeg({ quality: 95 }).toFile(outputPath);
        }
        break;
      case '.png':
        if (isLarge) {
          await sharpInstance.png({ quality: 90, compressionLevel: 9 }).toFile(outputPath);
        } else {
          // For small images, just copy with minimal processing
          await sharpInstance.png({ compressionLevel: 6 }).toFile(outputPath);
        }
        break;
      case '.webp':
        if (isLarge) {
          await sharpInstance.webp({ quality: 90 }).toFile(outputPath);
        } else {
          // For small images, just copy with minimal processing
          await sharpInstance.webp({ quality: 95 }).toFile(outputPath);
        }
        break;
      case '.heic':
      case '.heif':
        // HEIC/HEIF already converted to JPEG above, just process as JPEG
        if (isLarge) {
          await sharpInstance.jpeg({ quality: 90 }).toFile(outputPath);
        } else {
          await sharpInstance.jpeg({ quality: 95 }).toFile(outputPath);
        }
        finalPath = outputPath;
        break;
      case '.gif':
        // For GIF, we'll convert to PNG to preserve quality
        finalPath = outputPath.replace('.gif', '.png');
        await sharpInstance.png({ quality: 90 }).toFile(finalPath);
        break;
      default:
        // Default to JPEG for unknown formats
        await sharpInstance.jpeg({ quality: 90 }).toFile(outputPath);
    }

    const stats = fs.statSync(finalPath);

    // Clean up temp converted file if it exists
    if (actualInputPath !== inputPath && fs.existsSync(actualInputPath)) {
      await fs.promises.unlink(actualInputPath).catch(() => { });
    }

    return {
      path: finalPath,
      width: finalWidth,
      height: finalHeight,
      size: stats.size,
      originalFormat: (ext === '.heic' || ext === '.heif') ? 'jpg' : ext.substring(1) // Remove the dot
    };
  } catch (error) {
    console.error('Image processing error:', error);
    // Clean up temp converted file if it exists
    if (actualInputPath !== inputPath && fs.existsSync(actualInputPath)) {
      await fs.promises.unlink(actualInputPath).catch(() => { });
    }
    throw new Error('فشل في معالجة الصورة');
  }
}

/**
 * Generate thumbnail (optional, for preview purposes)
 */
async function generateThumbnail(inputPath, outputDir, filename, size = 300) {
  try {
    const ext = path.extname(filename);
    const thumbnailPath = path.join(outputDir, `thumb_${filename}`);

    await sharp(inputPath)
      .resize(size, size, {
        fit: 'cover',
        position: 'center'
      })
      .jpeg({ quality: 80 })
      .toFile(thumbnailPath);

    return thumbnailPath;
  } catch (error) {
    console.error('Thumbnail generation error:', error);
    throw new Error('فشل في إنشاء الصورة المصغرة');
  }
}

module.exports = {
  processImage,
  generateThumbnail
};

