const fs = require('fs');
const path = require('path');

/**
 * Safely delete a file with retry logic and better error handling
 */
function safeUnlink(filePath, retries = 5, initialDelay = 200) {
  return new Promise((resolve) => {
    if (!filePath) {
      return resolve();
    }

    // Normalize path
    const normalizedPath = path.resolve(filePath);

    // Check if file exists
    if (!fs.existsSync(normalizedPath)) {
      return resolve();
    }

    const attemptDelete = (attempt) => {
      // Try to close any open file handles first (on Windows)
      try {
        // Force garbage collection hint (doesn't actually force GC, but helps)
        if (global.gc) {
          global.gc();
        }
      } catch (e) {
        // Ignore GC errors
      }

      // Wait a bit longer for file handles to be released
      const delay = initialDelay * Math.pow(2, attempt - 1); // Exponential backoff

      setTimeout(() => {
        try {
          // Try to change file permissions first (Windows)
          try {
            fs.chmodSync(normalizedPath, 0o666);
          } catch (chmodError) {
            // Ignore chmod errors, continue with deletion
          }

          // Attempt deletion
          fs.unlinkSync(normalizedPath);
          // Verify deletion
          if (!fs.existsSync(normalizedPath)) {
            resolve();
          } else {
            // File still exists, throw error to trigger retry
            throw new Error('File still exists after deletion attempt');
          }
        } catch (error) {
          if (error.code === 'EPERM' || error.code === 'EBUSY' || error.code === 'ENOENT') {
            // File is locked or doesn't exist, wait and retry
            if (attempt < retries) {
              attemptDelete(attempt + 1);
            } else {
              // After all retries, try async deletion (non-blocking)
              // This will be handled by the OS when the file handle is released
              fs.unlink(normalizedPath, (err) => {
                if (err && err.code !== 'ENOENT') {
                  // Only log if file still exists (ENOENT means already deleted)
                  // Use a more silent approach - schedule for later deletion
                  setTimeout(() => {
                    fs.unlink(normalizedPath, () => {
                      // Silently ignore - file will be cleaned up eventually
                    });
                  }, 5000); // Try again after 5 seconds
                }
              });
              resolve(); // Don't block, resolve immediately
            }
          } else if (error.code === 'ENOENT') {
            // File doesn't exist, that's fine
            resolve();
          } else {
            // Other error, log but don't block
            // Schedule for later deletion attempt
            setTimeout(() => {
              fs.unlink(normalizedPath, () => {
                // Silently ignore
              });
            }, 10000); // Try again after 10 seconds
            resolve();
          }
        }
      }, delay);
    };

    attemptDelete(1);
  });
}

/**
 * Safely delete multiple files
 */
async function safeUnlinkMultiple(filePaths) {
  const promises = filePaths.map(path => safeUnlink(path));
  await Promise.all(promises);
}

module.exports = {
  safeUnlink,
  safeUnlinkMultiple
};

