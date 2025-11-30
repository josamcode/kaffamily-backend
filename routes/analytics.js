const express = require('express');
const router = express.Router();
const Analytics = require('../models/Analytics');
const { protect, admin } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

// Log visit - Smart tracking: one visit per session per day
router.post('/visit', async (req, res) => {
  try {
    const { page, sessionId } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('user-agent');
    const userId = req.user ? req.user._id : null;

    // Get today's date range
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Check if visit already exists for this session today
    let existingVisit = null;

    if (sessionId) {
      existingVisit = await Analytics.findOne({
        sessionId: sessionId,
        visitType: 'page_entry',
        createdAt: {
          $gte: today,
          $lt: tomorrow
        }
      });
    }

    // If no session-based visit found, check by IP and user for today
    if (!existingVisit) {
      const query = {
        visitType: 'page_entry',
        createdAt: {
          $gte: today,
          $lt: tomorrow
        }
      };

      // If user is logged in, check by user ID
      if (userId) {
        query.user = userId;
      } else {
        // If not logged in, check by IP address
        query.ipAddress = ipAddress;
      }

      existingVisit = await Analytics.findOne(query);
    }

    // Only create new visit if it doesn't exist
    if (!existingVisit) {
      await Analytics.create({
        visitType: 'page_entry',
        page: page || 'unknown',
        user: userId,
        ipAddress: ipAddress,
        userAgent: userAgent,
        sessionId: sessionId || null,
        metadata: {
          firstVisit: true
        }
      });
    } else {
      // Update the existing visit with latest page (optional)
      existingVisit.page = page || existingVisit.page;
      await existingVisit.save();
    }

    res.json({ message: 'تم تسجيل الزيارة', isNewVisit: !existingVisit });
  } catch (error) {
    // Don't fail the request if analytics fails
    console.error('Analytics error:', error);
    res.json({ message: 'تم تسجيل الزيارة' });
  }
});

// Get analytics (admin only)
router.get('/', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { startDate, endDate, visitType } = req.query;
    const query = {};

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    if (visitType) {
      query.visitType = visitType;
    }

    const analytics = await Analytics.find(query)
      .populate('user', 'name mobile')
      .sort({ createdAt: -1 })
      .limit(1000);

    // Calculate statistics
    const totalVisits = await Analytics.countDocuments({ visitType: 'page_entry' });
    const totalDownloads = await Analytics.countDocuments({ visitType: 'collection_download' });
    const uniqueUsers = await Analytics.distinct('user', { user: { $ne: null } });

    // Count unique sessions (for better accuracy)
    const uniqueSessions = await Analytics.distinct('sessionId', {
      visitType: 'page_entry',
      sessionId: { $ne: null }
    });

    // Page visits breakdown
    const pageVisits = await Analytics.aggregate([
      { $match: { visitType: 'page_entry' } },
      { $group: { _id: '$page', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    res.json({
      analytics,
      statistics: {
        totalVisits,
        totalDownloads,
        uniqueUsers: uniqueUsers.length,
        uniqueSessions: uniqueSessions.length,
        pageVisits
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب التحليلات' });
  }
});

// Get dashboard stats - Count unique visits per day
router.get('/dashboard', protect, admin, apiLimiter, async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Count unique sessions/visits for today
    const todayVisits = await Analytics.distinct('sessionId', {
      visitType: 'page_entry',
      createdAt: { $gte: today, $lt: tomorrow },
      sessionId: { $ne: null }
    }).then(sessions => sessions.length);

    // For users without sessionId, count unique IPs
    const todayVisitsNoSession = await Analytics.distinct('ipAddress', {
      visitType: 'page_entry',
      createdAt: { $gte: today, $lt: tomorrow },
      $or: [{ sessionId: null }, { sessionId: { $exists: false } }]
    }).then(ips => ips.length);

    const todayTotal = todayVisits + todayVisitsNoSession;

    // This week - count unique sessions
    const weekStart = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thisWeekVisits = await Analytics.distinct('sessionId', {
      visitType: 'page_entry',
      createdAt: { $gte: weekStart },
      sessionId: { $ne: null }
    }).then(sessions => sessions.length);

    const thisWeekVisitsNoSession = await Analytics.distinct('ipAddress', {
      visitType: 'page_entry',
      createdAt: { $gte: weekStart },
      $or: [{ sessionId: null }, { sessionId: { $exists: false } }]
    }).then(ips => ips.length);

    const weekTotal = thisWeekVisits + thisWeekVisitsNoSession;

    // This month - count unique sessions
    const monthStart = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
    const thisMonthVisits = await Analytics.distinct('sessionId', {
      visitType: 'page_entry',
      createdAt: { $gte: monthStart },
      sessionId: { $ne: null }
    }).then(sessions => sessions.length);

    const thisMonthVisitsNoSession = await Analytics.distinct('ipAddress', {
      visitType: 'page_entry',
      createdAt: { $gte: monthStart },
      $or: [{ sessionId: null }, { sessionId: { $exists: false } }]
    }).then(ips => ips.length);

    const monthTotal = thisMonthVisits + thisMonthVisitsNoSession;

    // Total unique sessions
    const totalUniqueSessions = await Analytics.distinct('sessionId', {
      visitType: 'page_entry',
      sessionId: { $ne: null }
    }).then(sessions => sessions.length);

    const totalUniqueIPs = await Analytics.distinct('ipAddress', {
      visitType: 'page_entry',
      $or: [{ sessionId: null }, { sessionId: { $exists: false } }]
    }).then(ips => ips.length);

    const totalVisits = totalUniqueSessions + totalUniqueIPs;

    res.json({
      todayVisits: todayTotal,
      thisWeekVisits: weekTotal,
      thisMonthVisits: monthTotal,
      totalVisits: totalVisits
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ message: 'خطأ في جلب إحصائيات لوحة التحكم' });
  }
});

module.exports = router;

