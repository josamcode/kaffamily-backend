const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema({
  visitType: {
    type: String,
    enum: ['page_entry', 'collection_download', 'image_view'],
    default: 'page_entry'
  },
  page: {
    type: String,
    default: ''
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  ipAddress: {
    type: String
  },
  userAgent: {
    type: String
  },
  sessionId: {
    type: String,
    index: true
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
}, {
  timestamps: true
});

// Index for faster queries
analyticsSchema.index({ createdAt: -1 });
analyticsSchema.index({ visitType: 1 });
analyticsSchema.index({ sessionId: 1, createdAt: -1 });
analyticsSchema.index({ ipAddress: 1, createdAt: -1 });
analyticsSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Analytics', analyticsSchema);

