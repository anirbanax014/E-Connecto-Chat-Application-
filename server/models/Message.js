const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  chat: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Chat',
    required: true
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    text: {
      type: String,
      maxlength: 4096
    },
    media: [{
      type: {
        type: String,
        enum: ['image', 'video', 'audio', 'document']
      },
      url: String,
      filename: String,
      size: Number,
      duration: Number // for audio/video
    }]
  },
  type: {
    type: String,
    enum: ['text', 'media', 'system', 'call'],
    default: 'text'
  },
  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  forwarded: {
    type: Boolean,
    default: false
  },
  edited: {
    isEdited: {
      type: Boolean,
      default: false
    },
    editedAt: Date,
    originalContent: String
  },
  status: {
    sent: {
      type: Boolean,
      default: true
    },
    delivered: [{
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      deliveredAt: {
        type: Date,
        default: Date.now
      }
    }],
    read: [{
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      readAt: {
        type: Date,
        default: Date.now
      }
    }]
  },
  reactions: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    emoji: {
      type: String,
      required: true
    },
    reactedAt: {
      type: Date,
      default: Date.now
    }
  }],
  mentions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  isDeleted: {
    type: Boolean,
    default: false
  },
  deletedAt: Date,
  deletedFor: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  expiresAt: Date // for disappearing messages
}, {
  timestamps: true
});

// Indexes for better query performance
messageSchema.index({ chat: 1, createdAt: -1 });
messageSchema.index({ sender: 1 });
messageSchema.index({ 'status.delivered.user': 1 });
messageSchema.index({ 'status.read.user': 1 });
messageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Method to mark message as delivered
messageSchema.methods.markAsDelivered = function(userId) {
  const alreadyDelivered = this.status.delivered.some(
    d => d.user.toString() === userId.toString()
  );
  
  if (!alreadyDelivered) {
    this.status.delivered.push({
      user: userId,
      deliveredAt: new Date()
    });
  }
  
  return this.save();
};

// Method to mark message as read
messageSchema.methods.markAsRead = function(userId) {
  const alreadyRead = this.status.read.some(
    r => r.user.toString() === userId.toString()
  );
  
  if (!alreadyRead) {
    this.status.read.push({
      user: userId,
      readAt: new Date()
    });
  }
  
  return this.save();
};

// Method to add reaction
messageSchema.methods.addReaction = function(userId, emoji) {
  const existingReaction = this.reactions.find(
    r => r.user.toString() === userId.toString()
  );
  
  if (existingReaction) {
    existingReaction.emoji = emoji;
    existingReaction.reactedAt = new Date();
  } else {
    this.reactions.push({
      user: userId,
      emoji: emoji,
      reactedAt: new Date()
    });
  }
  
  return this.save();
};

// Method to remove reaction
messageSchema.methods.removeReaction = function(userId) {
  this.reactions = this.reactions.filter(
    r => r.user.toString() !== userId.toString()
  );
  
  return this.save();
};

// Method to edit message
messageSchema.methods.editMessage = function(newContent) {
  this.edited.originalContent = this.content.text;
  this.content.text = newContent;
  this.edited.isEdited = true;
  this.edited.editedAt = new Date();
  
  return this.save();
};

// Method to delete message for specific users
messageSchema.methods.deleteForUsers = function(userIds) {
  this.deletedFor = [...new Set([...this.deletedFor, ...userIds])];
  return this.save();
};

// Method to delete message for everyone
messageSchema.methods.deleteForEveryone = function() {
  this.isDeleted = true;
  this.deletedAt = new Date();
  this.content.text = 'This message was deleted';
  this.content.media = [];
  
  return this.save();
};

module.exports = mongoose.model('Message', messageSchema);