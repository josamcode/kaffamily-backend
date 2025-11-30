const archiver = require('archiver');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Generate ZIP file from image URLs
 */
function generateZip(imagePaths, outputPath) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outputPath);
    const archive = archiver('zip', {
      zlib: { level: 9 }
    });

    output.on('close', () => {
      resolve({
        path: outputPath,
        size: archive.pointer()
      });
    });

    archive.on('error', (err) => {
      reject(err);
    });

    archive.pipe(output);

    // Add files to archive
    imagePaths.forEach((imagePath) => {
      if (fs.existsSync(imagePath)) {
        const fileName = path.basename(imagePath);
        archive.file(imagePath, { name: fileName });
      }
    });

    archive.finalize();
  });
}

/**
 * Generate signed download URL
 */
function generateSignedUrl(filePath, expiresIn = 3600) {
  const secret = process.env.JWT_SECRET || 'your-secret-key';
  const timestamp = Date.now() + (expiresIn * 1000);
  const data = `${filePath}:${timestamp}`;
  const signature = crypto.createHmac('sha256', secret).update(data).digest('hex');
  
  return {
    signature,
    expiresAt: new Date(timestamp),
    expires: timestamp
  };
}

/**
 * Verify signed URL
 */
function verifySignedUrl(filePath, expires, signature) {
  const secret = process.env.JWT_SECRET || 'your-secret-key';
  const data = `${filePath}:${expires}`;
  const expectedSignature = crypto.createHmac('sha256', secret).update(data).digest('hex');
  
  if (signature !== expectedSignature) {
    return false;
  }
  
  if (Date.now() > parseInt(expires)) {
    return false;
  }
  
  return true;
}

module.exports = {
  generateZip,
  generateSignedUrl,
  verifySignedUrl
};

