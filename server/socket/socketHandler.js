const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Chat = require('../models/Chat');
const Message = require('../models/Message');

// Store active connections
const activeUsers = new Map();

const socketHandler = (io) => {
  // Authentication middleware for socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret');
      const user = await User.findById(decoded.userId);
      
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.userId = user._id.toString();
      socket.user = user;
      next();
    } catch (error) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', async (socket) => {
    console.log(`🔗 User ${socket.user.username} connected (${socket.id})`);

    // Add user to active users
    activeUsers.set(socket.userId, {
      socketId: socket.id,
      user: socket.user,
      lastSeen: new Date()
    });

    // Update user status to online
    await User.findByIdAndUpdate(socket.userId, {
      status: 'online',
      lastSeen: new Date()
    });

    // Join user to their chat rooms
    const userChats = await Chat.find({
      'participants.user': socket.userId,
      'participants.leftAt': { $exists: false }
    });

    userChats.forEach(chat => {
      socket.join(chat._id.toString());
    });

    // Broadcast user online status to contacts
    socket.broadcast.emit('user_status_change', {
      userId: socket.userId,
      status: 'online',
      lastSeen: new Date()
    });

    // Handle joining a chat room
    socket.on('join_chat', async (chatId) => {
      try {
        const chat = await Chat.findById(chatId);
        if (chat && chat.isParticipant(socket.userId)) {
          socket.join(chatId);
          console.log(`📱 User ${socket.user.username} joined chat ${chatId}`);
        }
      } catch (error) {
        console.error('Error joining chat:', error);
      }
    });

    // Handle leaving a chat room
    socket.on('leave_chat', (chatId) => {
      socket.leave(chatId);
      console.log(`📱 User ${socket.user.username} left chat ${chatId}`);
    });

    // Handle sending messages
    socket.on('send_message', async (data) => {
      try {
        const { chatId, content, type = 'text', replyTo } = data;

        // Verify user is participant of the chat
        const chat = await Chat.findById(chatId);
        if (!chat || !chat.isParticipant(socket.userId)) {
          socket.emit('error', { message: 'Unauthorized to send message to this chat' });
          return;
        }

        // Create new message
        const message = new Message({
          chat: chatId,
          sender: socket.userId,
          content,
          type,
          replyTo: replyTo || undefined
        });

        await message.save();

        // Populate message with sender info
        await message.populate('sender', 'username avatar');
        if (replyTo) {
          await message.populate('replyTo', 'content sender');
        }

        // Update chat's last message and activity
        chat.lastMessage = message._id;
        chat.lastActivity = new Date();
        await chat.save();

        // Mark message as delivered for online participants
        const onlineParticipants = chat.participants
          .filter(p => !p.leftAt && activeUsers.has(p.user.toString()) && p.user.toString() !== socket.userId)
          .map(p => p.user);

        for (const participantId of onlineParticipants) {
          await message.markAsDelivered(participantId);
        }

        // Emit message to all participants in the chat
        io.to(chatId).emit('new_message', {
          message: {
            _id: message._id,
            chat: message.chat,
            sender: message.sender,
            content: message.content,
            type: message.type,
            replyTo: message.replyTo,
            status: message.status,
            createdAt: message.createdAt,
            updatedAt: message.updatedAt
          }
        });

        // Send push notification to offline users (implement later)
        const offlineParticipants = chat.participants
          .filter(p => !p.leftAt && !activeUsers.has(p.user.toString()) && p.user.toString() !== socket.userId);

        // TODO: Implement push notifications for offline users

        console.log(`💬 Message sent in chat ${chatId} by ${socket.user.username}`);
      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle message read receipts
    socket.on('mark_messages_read', async (data) => {
      try {
        const { chatId, messageIds } = data;

        // Verify user is participant of the chat
        const chat = await Chat.findById(chatId);
        if (!chat || !chat.isParticipant(socket.userId)) {
          return;
        }

        // Mark messages as read
        await Message.updateMany(
          {
            _id: { $in: messageIds },
            chat: chatId,
            sender: { $ne: socket.userId }
          },
          {
            $addToSet: {
              'status.read': {
                user: socket.userId,
                readAt: new Date()
              }
            }
          }
        );

        // Notify other participants about read receipts
        socket.to(chatId).emit('messages_read', {
          chatId,
          messageIds,
          readBy: socket.userId,
          readAt: new Date()
        });

        console.log(`✅ Messages marked as read in chat ${chatId} by ${socket.user.username}`);
      } catch (error) {
        console.error('Error marking messages as read:', error);
      }
    });

    // Handle typing indicators
    socket.on('typing_start', (data) => {
      const { chatId } = data;
      socket.to(chatId).emit('user_typing', {
        userId: socket.userId,
        username: socket.user.username,
        chatId
      });
    });

    socket.on('typing_stop', (data) => {
      const { chatId } = data;
      socket.to(chatId).emit('user_stop_typing', {
        userId: socket.userId,
        chatId
      });
    });

    // Handle message reactions
    socket.on('add_reaction', async (data) => {
      try {
        const { messageId, emoji } = data;

        const message = await Message.findById(messageId);
        if (!message) {
          socket.emit('error', { message: 'Message not found' });
          return;
        }

        // Verify user is participant of the chat
        const chat = await Chat.findById(message.chat);
        if (!chat || !chat.isParticipant(socket.userId)) {
          socket.emit('error', { message: 'Unauthorized' });
          return;
        }

        await message.addReaction(socket.userId, emoji);

        // Emit reaction to all participants
        io.to(message.chat.toString()).emit('message_reaction', {
          messageId,
          userId: socket.userId,
          emoji,
          action: 'add'
        });
      } catch (error) {
        console.error('Error adding reaction:', error);
        socket.emit('error', { message: 'Failed to add reaction' });
      }
    });

    socket.on('remove_reaction', async (data) => {
      try {
        const { messageId } = data;

        const message = await Message.findById(messageId);
        if (!message) {
          socket.emit('error', { message: 'Message not found' });
          return;
        }

        // Verify user is participant of the chat
        const chat = await Chat.findById(message.chat);
        if (!chat || !chat.isParticipant(socket.userId)) {
          socket.emit('error', { message: 'Unauthorized' });
          return;
        }

        await message.removeReaction(socket.userId);

        // Emit reaction removal to all participants
        io.to(message.chat.toString()).emit('message_reaction', {
          messageId,
          userId: socket.userId,
          action: 'remove'
        });
      } catch (error) {
        console.error('Error removing reaction:', error);
        socket.emit('error', { message: 'Failed to remove reaction' });
      }
    });

    // Handle user status updates
    socket.on('update_status', async (status) => {
      try {
        if (['online', 'away', 'offline'].includes(status)) {
          await User.findByIdAndUpdate(socket.userId, {
            status,
            lastSeen: new Date()
          });

          // Update active users map
          if (activeUsers.has(socket.userId)) {
            activeUsers.get(socket.userId).lastSeen = new Date();
          }

          // Broadcast status change
          socket.broadcast.emit('user_status_change', {
            userId: socket.userId,
            status,
            lastSeen: new Date()
          });
        }
      } catch (error) {
        console.error('Error updating status:', error);
      }
    });

    // Handle disconnect
    socket.on('disconnect', async () => {
      console.log(`🔌 User ${socket.user.username} disconnected`);

      // Remove from active users
      activeUsers.delete(socket.userId);

      // Update user status to offline
      await User.findByIdAndUpdate(socket.userId, {
        status: 'offline',
        lastSeen: new Date()
      });

      // Broadcast user offline status
      socket.broadcast.emit('user_status_change', {
        userId: socket.userId,
        status: 'offline',
        lastSeen: new Date()
      });
    });

    // Handle errors
    socket.on('error', (error) => {
      console.error('Socket error:', error);
    });
  });

  // Periodic cleanup of inactive users
  setInterval(() => {
    const now = new Date();
    const inactiveThreshold = 5 * 60 * 1000; // 5 minutes

    for (const [userId, userData] of activeUsers.entries()) {
      if (now - userData.lastSeen > inactiveThreshold) {
        activeUsers.delete(userId);
        // Update user status to away
        User.findByIdAndUpdate(userId, {
          status: 'away',
          lastSeen: userData.lastSeen
        }).catch(console.error);
      }
    }
  }, 60000); // Check every minute
};

module.exports = socketHandler;