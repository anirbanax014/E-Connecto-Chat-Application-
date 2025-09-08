const express = require('express');
const { body, validationResult } = require('express-validator');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const User = require('../models/User');
const { auth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/chat
// @desc    Get all chats for the authenticated user
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const chats = await Chat.find({
      'participants.user': req.user._id,
      'participants.leftAt': { $exists: false },
      isActive: true
    })
    .populate('participants.user', 'username email avatar status lastSeen')
    .populate('lastMessage')
    .populate({
      path: 'lastMessage',
      populate: {
        path: 'sender',
        select: 'username avatar'
      }
    })
    .sort({ lastActivity: -1 })
    .skip(skip)
    .limit(limit);

    // Get unread message counts for each chat
    const chatsWithUnreadCount = await Promise.all(
      chats.map(async (chat) => {
        const unreadCount = await Message.countDocuments({
          chat: chat._id,
          sender: { $ne: req.user._id },
          'status.read.user': { $ne: req.user._id }
        });

        return {
          ...chat.toObject(),
          unreadCount
        };
      })
    );

    res.json({
      chats: chatsWithUnreadCount,
      pagination: {
        page,
        limit,
        hasMore: chats.length === limit
      }
    });
  } catch (error) {
    console.error('Error fetching chats:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/chat
// @desc    Create a new chat (private or group)
// @access  Private
router.post('/', auth, [
  body('type')
    .isIn(['private', 'group'])
    .withMessage('Chat type must be either private or group'),
  body('participants')
    .isArray({ min: 1 })
    .withMessage('At least one participant is required'),
  body('name')
    .optional()
    .isLength({ min: 1, max: 100 })
    .withMessage('Chat name must be between 1 and 100 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const { type, participants, name, description } = req.body;

    // Validate participants exist
    const participantUsers = await User.find({
      _id: { $in: participants }
    });

    if (participantUsers.length !== participants.length) {
      return res.status(400).json({ message: 'Some participants do not exist' });
    }

    // For private chats, check if chat already exists
    if (type === 'private') {
      if (participants.length !== 1) {
        return res.status(400).json({ message: 'Private chat must have exactly one other participant' });
      }

      const existingChat = await Chat.findOne({
        type: 'private',
        'participants.user': { $all: [req.user._id, participants[0]] },
        'participants.leftAt': { $exists: false }
      });

      if (existingChat) {
        return res.status(400).json({ 
          message: 'Private chat already exists',
          chatId: existingChat._id
        });
      }
    }

    // Create chat participants array
    const chatParticipants = [
      {
        user: req.user._id,
        role: 'admin',
        joinedAt: new Date()
      },
      ...participants.map(participantId => ({
        user: participantId,
        role: type === 'group' ? 'member' : 'member',
        joinedAt: new Date()
      }))
    ];

    // Create new chat
    const chat = new Chat({
      name: type === 'group' ? name : undefined,
      description: type === 'group' ? description : undefined,
      type,
      participants: chatParticipants,
      createdBy: req.user._id,
      lastActivity: new Date()
    });

    await chat.save();

    // Populate the chat with participant details
    await chat.populate('participants.user', 'username email avatar status lastSeen');

    res.status(201).json({
      message: 'Chat created successfully',
      chat
    });
  } catch (error) {
    console.error('Error creating chat:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/chat/:chatId
// @desc    Get chat details
// @access  Private
router.get('/:chatId', auth, async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.chatId)
      .populate('participants.user', 'username email avatar status lastSeen bio')
      .populate('createdBy', 'username avatar');

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    // Check if user is a participant
    if (!chat.isParticipant(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json({ chat });
  } catch (error) {
    console.error('Error fetching chat:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/chat/:chatId
// @desc    Update chat details (group chats only)
// @access  Private
router.put('/:chatId', auth, [
  body('name')
    .optional()
    .isLength({ min: 1, max: 100 })
    .withMessage('Chat name must be between 1 and 100 characters'),
  body('description')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Description must be less than 500 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const chat = await Chat.findById(req.params.chatId);

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    if (chat.type !== 'group') {
      return res.status(400).json({ message: 'Only group chats can be updated' });
    }

    // Check if user is admin or has permission to edit
    if (!chat.isAdmin(req.user._id) && !chat.settings.allowMembersToEditInfo) {
      return res.status(403).json({ message: 'Permission denied' });
    }

    const { name, description, avatar } = req.body;

    if (name !== undefined) chat.name = name;
    if (description !== undefined) chat.description = description;
    if (avatar !== undefined) chat.avatar = avatar;

    chat.lastActivity = new Date();
    await chat.save();

    await chat.populate('participants.user', 'username email avatar status lastSeen');

    res.json({
      message: 'Chat updated successfully',
      chat
    });
  } catch (error) {
    console.error('Error updating chat:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/chat/:chatId/participants
// @desc    Add participants to group chat
// @access  Private
router.post('/:chatId/participants', auth, [
  body('participants')
    .isArray({ min: 1 })
    .withMessage('At least one participant is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const chat = await Chat.findById(req.params.chatId);

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    if (chat.type !== 'group') {
      return res.status(400).json({ message: 'Can only add participants to group chats' });
    }

    // Check permissions
    if (!chat.isAdmin(req.user._id) && !chat.settings.allowMembersToAddOthers) {
      return res.status(403).json({ message: 'Permission denied' });
    }

    const { participants } = req.body;

    // Validate participants exist
    const participantUsers = await User.find({
      _id: { $in: participants }
    });

    if (participantUsers.length !== participants.length) {
      return res.status(400).json({ message: 'Some participants do not exist' });
    }

    // Add participants
    for (const participantId of participants) {
      try {
        await chat.addParticipant(participantId);
      } catch (error) {
        // Participant might already be in the chat
        console.log(`Participant ${participantId} already in chat or error:`, error.message);
      }
    }

    await chat.populate('participants.user', 'username email avatar status lastSeen');

    res.json({
      message: 'Participants added successfully',
      chat
    });
  } catch (error) {
    console.error('Error adding participants:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/chat/:chatId/participants/:userId
// @desc    Remove participant from group chat
// @access  Private
router.delete('/:chatId/participants/:userId', auth, async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.chatId);

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    if (chat.type !== 'group') {
      return res.status(400).json({ message: 'Can only remove participants from group chats' });
    }

    const { userId } = req.params;

    // Check if user is admin or removing themselves
    if (!chat.isAdmin(req.user._id) && req.user._id.toString() !== userId) {
      return res.status(403).json({ message: 'Permission denied' });
    }

    await chat.removeParticipant(userId);
    await chat.populate('participants.user', 'username email avatar status lastSeen');

    res.json({
      message: 'Participant removed successfully',
      chat
    });
  } catch (error) {
    console.error('Error removing participant:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/chat/:chatId
// @desc    Delete chat or leave group
// @access  Private
router.delete('/:chatId', auth, async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.chatId);

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    if (!chat.isParticipant(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (chat.type === 'private') {
      // For private chats, mark as inactive
      chat.isActive = false;
      await chat.save();
    } else {
      // For group chats, remove the user
      await chat.removeParticipant(req.user._id);
      
      // If no active participants left, mark chat as inactive
      const activeParticipants = chat.participants.filter(p => !p.leftAt);
      if (activeParticipants.length === 0) {
        chat.isActive = false;
        await chat.save();
      }
    }

    res.json({ message: 'Chat deleted/left successfully' });
  } catch (error) {
    console.error('Error deleting chat:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;