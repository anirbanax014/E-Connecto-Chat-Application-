const express = require('express');
const { body, validationResult } = require('express-validator');
const Message = require('../models/Message');
const Chat = require('../models/Chat');
const { auth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/message/:chatId
// @desc    Get messages for a chat
// @access  Private
router.get('/:chatId', auth, async (req, res) => {
  try {
    const { chatId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    // Verify user is participant of the chat
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isParticipant(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Get messages
    const messages = await Message.find({
      chat: chatId,
      $or: [
        { isDeleted: false },
        { isDeleted: true, deletedFor: { $ne: req.user._id } }
      ]
    })
    .populate('sender', 'username avatar')
    .populate('replyTo', 'content sender')
    .populate({
      path: 'replyTo',
      populate: {
        path: 'sender',
        select: 'username avatar'
      }
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

    // Mark messages as delivered for the requesting user
    const undeliveredMessages = messages.filter(msg => 
      msg.sender._id.toString() !== req.user._id.toString() &&
      !msg.status.delivered.some(d => d.user.toString() === req.user._id.toString())
    );

    for (const message of undeliveredMessages) {
      await message.markAsDelivered(req.user._id);
    }

    res.json({
      messages: messages.reverse(), // Return in chronological order
      pagination: {
        page,
        limit,
        hasMore: messages.length === limit
      }
    });
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/message
// @desc    Send a new message
// @access  Private
router.post('/', auth, [
  body('chatId')
    .notEmpty()
    .withMessage('Chat ID is required'),
  body('content.text')
    .optional()
    .isLength({ max: 4096 })
    .withMessage('Message text cannot exceed 4096 characters'),
  body('type')
    .optional()
    .isIn(['text', 'media', 'system'])
    .withMessage('Invalid message type')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const { chatId, content, type = 'text', replyTo } = req.body;

    // Verify user is participant of the chat
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isParticipant(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Validate content
    if (type === 'text' && (!content.text || content.text.trim() === '')) {
      return res.status(400).json({ message: 'Text message cannot be empty' });
    }

    // Create new message
    const message = new Message({
      chat: chatId,
      sender: req.user._id,
      content,
      type,
      replyTo: replyTo || undefined
    });

    await message.save();

    // Update chat's last message and activity
    chat.lastMessage = message._id;
    chat.lastActivity = new Date();
    await chat.save();

    // Populate message with sender info
    await message.populate('sender', 'username avatar');
    if (replyTo) {
      await message.populate('replyTo', 'content sender');
      await message.populate({
        path: 'replyTo',
        populate: {
          path: 'sender',
          select: 'username avatar'
        }
      });
    }

    res.status(201).json({
      message: 'Message sent successfully',
      data: message
    });
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/message/:messageId
// @desc    Edit a message
// @access  Private
router.put('/:messageId', auth, [
  body('content')
    .notEmpty()
    .withMessage('Message content is required')
    .isLength({ max: 4096 })
    .withMessage('Message cannot exceed 4096 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const { messageId } = req.params;
    const { content } = req.body;

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Check if user is the sender
    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Can only edit your own messages' });
    }

    // Check if message is too old to edit (24 hours)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (message.createdAt < twentyFourHoursAgo) {
      return res.status(400).json({ message: 'Cannot edit messages older than 24 hours' });
    }

    await message.editMessage(content);
    await message.populate('sender', 'username avatar');

    res.json({
      message: 'Message edited successfully',
      data: message
    });
  } catch (error) {
    console.error('Error editing message:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/message/:messageId
// @desc    Delete a message
// @access  Private
router.delete('/:messageId', auth, async (req, res) => {
  try {
    const { messageId } = req.params;
    const { deleteFor = 'me' } = req.query; // 'me' or 'everyone'

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Check if user is the sender
    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Can only delete your own messages' });
    }

    if (deleteFor === 'everyone') {
      // Check if message is too old to delete for everyone (1 hour)
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      if (message.createdAt < oneHourAgo) {
        return res.status(400).json({ 
          message: 'Cannot delete for everyone after 1 hour' 
        });
      }

      await message.deleteForEveryone();
    } else {
      await message.deleteForUsers([req.user._id]);
    }

    res.json({
      message: `Message deleted ${deleteFor === 'everyone' ? 'for everyone' : 'for you'}`,
      messageId,
      deleteFor
    });
  } catch (error) {
    console.error('Error deleting message:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/message/:messageId/reaction
// @desc    Add reaction to a message
// @access  Private
router.post('/:messageId/reaction', auth, [
  body('emoji')
    .notEmpty()
    .withMessage('Emoji is required')
    .isLength({ min: 1, max: 10 })
    .withMessage('Invalid emoji')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const { messageId } = req.params;
    const { emoji } = req.body;

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Verify user is participant of the chat
    const chat = await Chat.findById(message.chat);
    if (!chat || !chat.isParticipant(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await message.addReaction(req.user._id, emoji);

    res.json({
      message: 'Reaction added successfully',
      messageId,
      emoji
    });
  } catch (error) {
    console.error('Error adding reaction:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/message/:messageId/reaction
// @desc    Remove reaction from a message
// @access  Private
router.delete('/:messageId/reaction', auth, async (req, res) => {
  try {
    const { messageId } = req.params;

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Verify user is participant of the chat
    const chat = await Chat.findById(message.chat);
    if (!chat || !chat.isParticipant(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await message.removeReaction(req.user._id);

    res.json({
      message: 'Reaction removed successfully',
      messageId
    });
  } catch (error) {
    console.error('Error removing reaction:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/message/:messageId/read
// @desc    Mark message as read
// @access  Private
router.post('/:messageId/read', auth, async (req, res) => {
  try {
    const { messageId } = req.params;

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Don't mark own messages as read
    if (message.sender.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot mark own message as read' });
    }

    // Verify user is participant of the chat
    const chat = await Chat.findById(message.chat);
    if (!chat || !chat.isParticipant(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await message.markAsRead(req.user._id);

    res.json({
      message: 'Message marked as read',
      messageId
    });
  } catch (error) {
    console.error('Error marking message as read:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;