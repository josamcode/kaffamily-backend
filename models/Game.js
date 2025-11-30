const mongoose = require('mongoose');

const gameSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  type: {
    type: String,
    enum: ['static', 'registration', 'custom', 'number_guess'],
    default: 'static'
  },
  numberGuessGameId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'NumberGuessGame',
    default: null
  },
  content: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  steps: [{
    order: {
      type: Number,
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: ''
    },
    image: {
      type: String,
      default: ''
    },
    action: {
      type: String,
      enum: ['none', 'link', 'form', 'quiz'],
      default: 'none'
    },
    actionData: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  }],
  coverImage: {
    type: String,
    default: ''
  },
  tags: [{
    type: String,
    trim: true
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  teamInvitationCode: {
    type: String,
    default: ''
  },
  participants: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }]
}, {
  timestamps: true
});

module.exports = mongoose.model('Game', gameSchema);

