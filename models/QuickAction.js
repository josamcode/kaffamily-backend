const mongoose = require('mongoose');

const quickActionSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  icon: {
    type: String,
    default: ''
  },
  link: {
    type: String,
    required: true
  },
  linkType: {
    type: String,
    enum: ['internal', 'external'],
    default: 'internal'
  },
  order: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('QuickAction', quickActionSchema);

