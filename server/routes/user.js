const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Chat = require('../models/Chat');
const { auth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/user/search
// @desc    Search for users
// @access  Private
router.get('/search', auth, async (req, res) => {
  try {
    const { q, page = 1, limit = 20 } = req.query;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ message: 'Search query must be at least 2 characters' });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const users = await User.find({
      $and: [
        { _id: { $ne: req.user._id } }, // Exclude current user
        { _id: { $nin: req.user.blockedUsers } }, // Exclude blocked users
        {
          $or: [
            { username: { $regex: q, $options: 'i' } },
            { email: { $regex: q, $options: 'i' } }
          ]
        }
      ]
    })
    .select('username email avatar status lastSeen bio')
    .skip(skip)
    .limit(parseInt(limit));

    res.json({
      users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        hasMore: users.length === parseInt(limit)
      }
    });
  } catch (error) {
    console.error('Error searching users:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/user/contacts
// @desc    Get user's contacts
// @access  Private
router.get('/contacts', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('contacts.user', 'username email avatar status lastSeen bio')
      .select('contacts');

    const contacts = user.contacts
      .filter(contact => !req.user.blockedUsers.includes(contact.user._id))
      .sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));

    res.json({ contacts });
  } catch (error) {
    console.error('Error fetching contacts:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/user/blocked
// @desc    Get blocked users
// @access  Private
router.get('/blocked', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('blockedUsers', 'username email avatar')
      .select('blockedUsers');

    res.json({ blockedUsers: user.blockedUsers });
  } catch (error) {
    console.error('Error fetching blocked users:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/user/online
// @desc    Get online users from contacts
// @access  Private
router.get('/online', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate({
        path: 'contacts.user',
        match: { 
          status: { $in: ['online', 'away'] },
          _id: { $nin: req.user.blockedUsers }
        },
        select: 'username avatar status lastSeen'
      })
      .select('contacts');

    const onlineContacts = user.contacts
      .filter(contact => contact.user) // Filter out null matches
      .map(contact => contact.user);

    res.json({ onlineUsers: onlineContacts });
  } catch (error) {
    console.error('Error fetching online users:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/user/status
// @desc    Update user status
// @access  Private
router.put('/status', auth, [
  body('status')
    .isIn(['online', 'away', 'offline'])
    .withMessage('Invalid status')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const { status } = req.body;

    req.user.status = status;
    req.user.lastSeen = new Date();
    await req.user.save();

    res.json({
      message: 'Status updated successfully',
      status,
      lastSeen: req.user.lastSeen
    });
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/user/:userId
// @desc    Get user profile
// @access  Private
router.get('/:userId', auth, async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId)
      .select('username email avatar status lastSeen bio phoneNumber isVerified');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if user is blocked
    if (req.user.blockedUsers.includes(userId)) {
      return res.status(403).json({ message: 'User is blocked' });
    }

    // Check if current user is blocked by the target user
    const targetUser = await User.findById(userId);
    if (targetUser.blockedUsers.includes(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check if users have a common chat
    const commonChat = await Chat.findOne({
      type: 'private',
      'participants.user': { $all: [req.user._id, userId] },
      'participants.leftAt': { $exists: false }
    });

    res.json({
      user: {
        ...user.toObject(),
        hasCommonChat: !!commonChat,
        chatId: commonChat?._id
      }
    });
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/user/:userId/contact
// @desc    Add user to contacts
// @access  Private
router.post('/:userId/contact', auth, async (req, res) => {
  try {
    const { userId } = req.params;

    if (userId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot add yourself to contacts' });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if already in contacts
    const existingContact = req.user.contacts.find(
      contact => contact.user.toString() === userId
    );

    if (existingContact) {
      return res.status(400).json({ message: 'User is already in contacts' });
    }

    // Add to contacts
    req.user.contacts.push({
      user: userId,
      addedAt: new Date()
    });

    await req.user.save();

    res.json({ message: 'User added to contacts successfully' });
  } catch (error) {
    console.error('Error adding contact:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/user/:userId/contact
// @desc    Remove user from contacts
// @access  Private
router.delete('/:userId/contact', auth, async (req, res) => {
  try {
    const { userId } = req.params;

    req.user.contacts = req.user.contacts.filter(
      contact => contact.user.toString() !== userId
    );

    await req.user.save();

    res.json({ message: 'User removed from contacts successfully' });
  } catch (error) {
    console.error('Error removing contact:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/user/:userId/block
// @desc    Block a user
// @access  Private
router.post('/:userId/block', auth, async (req, res) => {
  try {
    const { userId } = req.params;

    if (userId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot block yourself' });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if already blocked
    if (req.user.blockedUsers.includes(userId)) {
      return res.status(400).json({ message: 'User is already blocked' });
    }

    // Add to blocked users
    req.user.blockedUsers.push(userId);

    // Remove from contacts if exists
    req.user.contacts = req.user.contacts.filter(
      contact => contact.user.toString() !== userId
    );

    await req.user.save();

    res.json({ message: 'User blocked successfully' });
  } catch (error) {
    console.error('Error blocking user:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/user/:userId/block
// @desc    Unblock a user
// @access  Private
router.delete('/:userId/block', auth, async (req, res) => {
  try {
    const { userId } = req.params;

    req.user.blockedUsers = req.user.blockedUsers.filter(
      blockedId => blockedId.toString() !== userId
    );

    await req.user.save();

    res.json({ message: 'User unblocked successfully' });
  } catch (error) {
    console.error('Error unblocking user:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;