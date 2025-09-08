import { create } from 'zustand';
import { io } from 'socket.io-client';
import { useAuthStore } from './authStore';
import { useChatStore } from './chatStore';
import toast from 'react-hot-toast';

const useSocketStore = create((set, get) => ({
  socket: null,
  isConnected: false,
  onlineUsers: new Map(),
  typingUsers: new Map(),

  // Actions
  connect: () => {
    const { token } = useAuthStore.getState();
    const { socket } = get();
    
    if (!token) {
      console.log('❌ No token available for socket connection');
      return;
    }

    if (socket && socket.connected) {
      console.log('🔗 Socket already connected');
      return;
    }

    // Disconnect existing socket if any
    if (socket) {
      socket.disconnect();
    }

    console.log('🔌 Creating new socket connection...');
    const newSocket = io(process.env.REACT_APP_SERVER_URL || 'http://localhost:5000', {
      auth: {
        token,
      },
      transports: ['websocket', 'polling'],
      forceNew: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      timeout: 20000,
    });

    // Connection events
    newSocket.on('connect', () => {
      console.log('🔗 Connected to server');
      set({ isConnected: true });
    });

    newSocket.on('disconnect', (reason) => {
      console.log('🔌 Disconnected from server:', reason);
      set({ isConnected: false });
      
      // Don't auto-reconnect on certain reasons to prevent loops
      if (reason === 'io server disconnect' || reason === 'transport close') {
        console.log('🔄 Server initiated disconnect, will auto-reconnect');
      }
    });

    newSocket.on('connect_error', (error) => {
      console.error('❌ Connection error:', error);
      set({ isConnected: false });
      
      if (error.message === 'Authentication error') {
        // Invalid token, logout user
        useAuthStore.getState().clearAuth();
        toast.error('Session expired. Please login again.');
      }
    });

    // Message events
    newSocket.on('new_message', (data) => {
      const { addMessage } = useChatStore.getState();
      addMessage(data.message);
      
      // Show notification if chat is not active
      const { activeChat } = useChatStore.getState();
      if (!activeChat || activeChat._id !== data.message.chat) {
        // Show browser notification
        if (Notification.permission === 'granted') {
          new Notification(`New message from ${data.message.sender.username}`, {
            body: data.message.content.text || 'Media message',
            icon: data.message.sender.avatar || '/default-avatar.png',
          });
        }
      }
    });

    newSocket.on('messages_read', (data) => {
      const { markMessagesAsRead } = useChatStore.getState();
      markMessagesAsRead(data.chatId, data.messageIds, data.readBy);
    });

    newSocket.on('message_reaction', (data) => {
      const { updateMessageReaction } = useChatStore.getState();
      updateMessageReaction(data.messageId, data.userId, data.emoji, data.action);
    });

    // User status events
    newSocket.on('user_status_change', (data) => {
      const { updateUserStatus } = get();
      updateUserStatus(data.userId, data.status, data.lastSeen);
      
      // Update auth store if it's the current user
      const { user, updateUserStatus: updateAuthUserStatus } = useAuthStore.getState();
      if (user && user.id === data.userId) {
        updateAuthUserStatus(data.status);
      }
    });

    // Typing events
    newSocket.on('user_typing', (data) => {
      const { setUserTyping } = get();
      setUserTyping(data.chatId, data.userId, data.username, true);
    });

    newSocket.on('user_stop_typing', (data) => {
      const { setUserTyping } = get();
      setUserTyping(data.chatId, data.userId, null, false);
    });

    // Error handling
    newSocket.on('error', (error) => {
      console.error('Socket error:', error);
      toast.error(error.message || 'Something went wrong');
    });

    set({ socket: newSocket });
  },

  disconnect: () => {
    const { socket } = get();
    
    if (socket) {
      socket.disconnect();
      set({ 
        socket: null, 
        isConnected: false,
        onlineUsers: new Map(),
        typingUsers: new Map(),
      });
    }
  },

  // Socket actions
  joinChat: (chatId) => {
    const { socket } = get();
    if (socket && chatId) {
      socket.emit('join_chat', chatId);
    }
  },

  leaveChat: (chatId) => {
    const { socket } = get();
    if (socket && chatId) {
      socket.emit('leave_chat', chatId);
    }
  },

  sendMessage: (messageData) => {
    const { socket } = get();
    if (socket) {
      socket.emit('send_message', messageData);
    }
  },

  markMessagesRead: (chatId, messageIds) => {
    const { socket } = get();
    if (socket) {
      socket.emit('mark_messages_read', { chatId, messageIds });
    }
  },

  startTyping: (chatId) => {
    const { socket } = get();
    if (socket) {
      socket.emit('typing_start', { chatId });
    }
  },

  stopTyping: (chatId) => {
    const { socket } = get();
    if (socket) {
      socket.emit('typing_stop', { chatId });
    }
  },

  addReaction: (messageId, emoji) => {
    const { socket } = get();
    if (socket) {
      socket.emit('add_reaction', { messageId, emoji });
    }
  },

  removeReaction: (messageId) => {
    const { socket } = get();
    if (socket) {
      socket.emit('remove_reaction', { messageId });
    }
  },

  updateStatus: (status) => {
    const { socket } = get();
    if (socket) {
      socket.emit('update_status', status);
    }
  },

  // Helper methods
  updateUserStatus: (userId, status, lastSeen) => {
    const { onlineUsers } = get();
    const updatedUsers = new Map(onlineUsers);
    
    if (status === 'offline') {
      updatedUsers.delete(userId);
    } else {
      updatedUsers.set(userId, { status, lastSeen });
    }
    
    set({ onlineUsers: updatedUsers });
  },

  setUserTyping: (chatId, userId, username, isTyping) => {
    const { typingUsers } = get();
    const updatedTyping = new Map(typingUsers);
    const chatTyping = updatedTyping.get(chatId) || new Map();
    
    if (isTyping) {
      chatTyping.set(userId, username);
    } else {
      chatTyping.delete(userId);
    }
    
    if (chatTyping.size === 0) {
      updatedTyping.delete(chatId);
    } else {
      updatedTyping.set(chatId, chatTyping);
    }
    
    set({ typingUsers: updatedTyping });
  },

  getTypingUsers: (chatId) => {
    const { typingUsers } = get();
    return typingUsers.get(chatId) || new Map();
  },

  isUserOnline: (userId) => {
    const { onlineUsers } = get();
    return onlineUsers.has(userId);
  },

  getUserStatus: (userId) => {
    const { onlineUsers } = get();
    return onlineUsers.get(userId) || { status: 'offline', lastSeen: null };
  },
}));

export { useSocketStore };