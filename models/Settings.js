const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true
  },
  value: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  category: {
    type: String,
    default: 'general'
  }
}, {
  timestamps: true
});

// Default settings structure
settingsSchema.statics.getDefaultSettings = function () {
  return {
    header: {
      logoImage: '',
      logoText: 'KAF',
      links: []
    },
    hero: {
      headline: 'KAF',
      subtitle: '',
      images: ['', '', '', ''], // 4 images for hero section
      enabled: true,
      overlayOpacity: 0.6
    },
    quickActions: {
      title: 'إجراءات سريعة',
      subtitle: 'استكشف خدماتنا ومواردنا',
      enabled: true
    },
    about: {
      title: 'من نحن',
      content: '',
      enabled: true,
      features: [
        { icon: 'FaCheckCircle', text: 'فعاليات متنوعة' },
        { icon: 'FaStar', text: 'كلمة ربنا' },
        { icon: 'FaAward', text: 'روح واحدة' }
      ]
    },
    announcements: {
      title: 'الإعلانات',
      subtitle: 'تابع آخر الأخبار والفعاليات',
      enabled: true
    },
    colors: {
      primary: '#3B82F6',
      secondary: '#8B5CF6',
      accent: '#10B981',
      background: '#FFFFFF',
      text: '#1F2937'
    },
    sections: {
      images: true,
      announcements: true,
      quickActions: true,
      analytics: true,
      contact: true,
      games: true,
      social: true,
      location: true
    },
    social: {
      title: 'تابعنا على',
      links: []
    },
    location: {
      name: '',
      address: '',
      mapUrl: '',
      enabled: true
    },
    metrics: {
      servedPeople: 0,
      servedPeopleLabel: 'عدد افراد العيلة',
      staffCount: 0,
      staffCountLabel: 'عدد خدام الاجتماع'
    }
  };
};

module.exports = mongoose.model('Settings', settingsSchema);

