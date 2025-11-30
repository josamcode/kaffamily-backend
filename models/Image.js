const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema({
  filename: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    required: true
  },
  path: {
    type: String,
    required: true
  },
  webpPath: {
    type: String,
    default: ''
  },
  size: {
    type: Number,
    required: true
  },
  mimeType: {
    type: String,
    required: true
  },
  width: {
    type: Number
  },
  height: {
    type: Number
  },
  collectionRef: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Collection'
  },
  storageMode: {
    type: String,
    enum: ['local', 'google_drive'],
    default: 'local'
  },
  googleDriveFileId: {
    type: String,
    default: ''
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Image', imageSchema);

