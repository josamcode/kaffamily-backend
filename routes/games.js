const express = require('express');
const router = express.Router();
const Game = require('../models/Game');
const NumberGuessGame = require('../models/NumberGuessGame');
const { protect, admin } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

// Get all active games
router.get('/', protect, async (req, res) => {
  try {
    const { search, type } = req.query;
    const query = { isActive: true };

    if (type) {
      query.type = type;
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } }
      ];
    }

    const games = await Game.find(query)
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 });

    res.json({ games });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الألعاب' });
  }
});

// Get all games (admin)
router.get('/all', protect, admin, apiLimiter, async (req, res) => {
  try {
    const games = await Game.find()
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 });

    res.json({ games });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب الألعاب' });
  }
});

// Get single game
router.get('/:id', protect, async (req, res) => {
  try {
    const game = await Game.findById(req.params.id)
      .populate('createdBy', 'name')
      .populate('participants', 'name mobile')
      .populate('numberGuessGameId');

    if (!game) {
      return res.status(404).json({ message: 'اللعبة غير موجودة' });
    }

    // Convert populated numberGuessGameId to numberGuessGame for consistency
    if (game.type === 'number_guess' && game.numberGuessGameId) {
      // If numberGuessGameId is populated (object), use it directly
      if (typeof game.numberGuessGameId === 'object' && game.numberGuessGameId._id) {
        game.numberGuessGame = game.numberGuessGameId;
      } else {
        // If it's just an ID, fetch the full document
        const numberGuessGame = await NumberGuessGame.findById(game.numberGuessGameId);
        if (numberGuessGame) {
          game.numberGuessGame = numberGuessGame;
        }
      }
    }

    res.json({ game });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في جلب اللعبة' });
  }
});

// Create game
router.post('/', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { title, description, type, content, coverImage, tags, teamInvitationCode, steps, correctNumber, numberHints } = req.body;

    if (!title) {
      return res.status(400).json({ message: 'عنوان اللعبة مطلوب' });
    }

    const game = await Game.create({
      title,
      description: description || '',
      type: type || 'static',
      content: content || {},
      coverImage: coverImage || '',
      tags: tags || [],
      teamInvitationCode: teamInvitationCode || '',
      steps: steps || [],
      createdBy: req.user._id
    });

    // If it's a number guess game, create the NumberGuessGame
    if (type === 'number_guess' && correctNumber && numberHints) {
      const numberGuessGame = await NumberGuessGame.create({
        game: game._id,
        correctNumber,
        numberHints: numberHints || []
      });
      game.numberGuessGameId = numberGuessGame._id;
      await game.save();
    }

    res.status(201).json({ message: 'تم إنشاء اللعبة بنجاح', game });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في إنشاء اللعبة', error: error.message });
  }
});

// Update game
router.put('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const { title, description, type, content, coverImage, tags, isActive, teamInvitationCode, steps, correctNumber, numberHints } = req.body;
    const game = await Game.findById(req.params.id);

    if (!game) {
      return res.status(404).json({ message: 'اللعبة غير موجودة' });
    }

    if (title) game.title = title;
    if (description !== undefined) game.description = description;
    if (type) game.type = type;
    if (content) game.content = content;
    if (coverImage !== undefined) game.coverImage = coverImage;
    if (tags) game.tags = tags;
    if (isActive !== undefined) game.isActive = isActive;
    if (teamInvitationCode !== undefined) game.teamInvitationCode = teamInvitationCode;
    if (steps !== undefined) game.steps = steps;

    await game.save();

    // Handle number guess game
    if (type === 'number_guess' && correctNumber !== undefined && numberHints !== undefined) {
      let numberGuessGame;
      if (game.numberGuessGameId) {
        numberGuessGame = await NumberGuessGame.findById(game.numberGuessGameId);
        if (numberGuessGame) {
          numberGuessGame.correctNumber = correctNumber;
          numberGuessGame.numberHints = numberHints || [];
          await numberGuessGame.save();
        } else {
          // Create new if not found
          numberGuessGame = await NumberGuessGame.create({
            game: game._id,
            correctNumber,
            numberHints: numberHints || []
          });
          game.numberGuessGameId = numberGuessGame._id;
          await game.save();
        }
      } else {
        // Create new NumberGuessGame
        numberGuessGame = await NumberGuessGame.create({
          game: game._id,
          correctNumber,
          numberHints: numberHints || []
        });
        game.numberGuessGameId = numberGuessGame._id;
        await game.save();
      }
    }

    res.json({ message: 'تم تحديث اللعبة بنجاح', game });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في تحديث اللعبة', error: error.message });
  }
});

// Delete game
router.delete('/:id', protect, admin, apiLimiter, async (req, res) => {
  try {
    const game = await Game.findById(req.params.id);
    if (!game) {
      return res.status(404).json({ message: 'اللعبة غير موجودة' });
    }

    // Delete associated NumberGuessGame if exists
    if (game.numberGuessGameId) {
      await NumberGuessGame.findByIdAndDelete(game.numberGuessGameId);
    }

    await Game.findByIdAndDelete(req.params.id);

    res.json({ message: 'تم حذف اللعبة بنجاح' });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في حذف اللعبة' });
  }
});

// Register for game (team invitation)
router.post('/:id/register', protect, apiLimiter, async (req, res) => {
  try {
    const { invitationCode } = req.body;
    const game = await Game.findById(req.params.id);

    if (!game) {
      return res.status(404).json({ message: 'اللعبة غير موجودة' });
    }

    if (game.type === 'registration') {
      if (!game.teamInvitationCode || game.teamInvitationCode !== invitationCode) {
        return res.status(400).json({ message: 'رمز الدعوة غير صحيح' });
      }

      if (game.participants.includes(req.user._id)) {
        return res.status(400).json({ message: 'أنت مسجل بالفعل في هذه اللعبة' });
      }

      game.participants.push(req.user._id);
      await game.save();

      res.json({ message: 'تم التسجيل في اللعبة بنجاح', game });
    } else {
      res.status(400).json({ message: 'هذه اللعبة لا تدعم التسجيل' });
    }
  } catch (error) {
    res.status(500).json({ message: 'خطأ في التسجيل', error: error.message });
  }
});

// Submit guess for number guess game
router.post('/:id/guess', protect, apiLimiter, async (req, res) => {
  try {
    const { guess } = req.body;
    const game = await Game.findById(req.params.id);

    if (!game) {
      return res.status(404).json({ message: 'اللعبة غير موجودة' });
    }

    if (game.type !== 'number_guess') {
      return res.status(400).json({ message: 'هذه اللعبة ليست لعبة تخمين أرقام' });
    }

    if (!game.numberGuessGameId) {
      return res.status(400).json({ message: 'اللعبة غير مكتملة الإعداد' });
    }

    const numberGuessGame = await NumberGuessGame.findById(game.numberGuessGameId);
    if (!numberGuessGame) {
      return res.status(404).json({ message: 'بيانات اللعبة غير موجودة' });
    }

    const isCorrect = guess === numberGuessGame.correctNumber;

    // Record the attempt
    numberGuessGame.attempts.push({
      user: req.user._id,
      guess,
      isCorrect,
      timestamp: new Date()
    });
    await numberGuessGame.save();

    res.json({
      message: isCorrect ? 'مبروك! الرقم صحيح!' : 'الرقم غير صحيح. حاول مرة أخرى!',
      isCorrect
    });
  } catch (error) {
    res.status(500).json({ message: 'خطأ في التحقق من الرقم', error: error.message });
  }
});

module.exports = router;

