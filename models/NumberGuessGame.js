const mongoose = require('mongoose');

const numberGuessGameSchema = new mongoose.Schema({
  game: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Game',
    required: true
  },
  correctNumber: {
    type: String,
    required: true,
    trim: true
  },
  numberHints: [{
    number: {
      type: String,
      required: true,
      trim: true
    },
    hint: {
      type: String,
      required: true,
      trim: true
    },
    order: {
      type: Number,
      default: 0
    }
  }],
  attempts: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    guess: {
      type: String
    },
    isCorrect: {
      type: Boolean,
      default: false
    },
    timestamp: {
      type: Date,
      default: Date.now
    }
  }]
}, {
  timestamps: true
});

// Index for faster queries
numberGuessGameSchema.index({ game: 1 });

module.exports = mongoose.model('NumberGuessGame', numberGuessGameSchema);

