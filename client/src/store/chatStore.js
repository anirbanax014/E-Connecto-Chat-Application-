import { create } from 'zustand';
import api from '../services/api';
import toast from 'react-hot-toast';

const useChatStore = create((set, get) => ({
  chats: [],
  activeChat: null,
  messages: new Map(), // chatId -> messages array
  isLoading: false,
  isLoadingMessages: false,
  hasMoreMessages: new Map(), // chatId -> boolean
  searchResults: [],
  isSearching: false,

  // Actions
  fetchChats: async () => {
    set({ isLoading: true });
    try {
      const response = await api.get('/chat');
      const { chats } = response.data;
      
      set({ 
        chats: chats || [],
        isLoading: false,
      });
    } catch (error) {
      console.error('Error fetching chats:', error);
      set({ isLoading: false });
      toast.error('Failed to load chats');
    }
  },

  fetchMessages: async (chatId, page = 1) => {
    const { messages, hasMoreMessages } = get();
    
    // Don't fetch if we know there are no more messages
    if (page > 1 && !hasMoreMessages.get(chatId)) {
      return;
    }

    set({ isLoadingMessages: true });
    
    try {
      const response = await api.get(`/message/${chatId}?page=${page}&limit=50`);
      const { messages: newMessages, pagination } = response.data;
      
      const currentMessages = messages.get(chatId) || [];
      const updatedMessages = page === 1 
        ? newMessages 
        : [...currentMessages, ...newMessages];
      
      const updatedMessagesMap = new Map(messages);
      updatedMessagesMap.set(chatId, updatedMessages);
      
      const updatedHasMore = new Map(hasMoreMessages);
      updatedHasMore.set(chatId, pagination.hasMore);
      
      set({ 
        messages: updatedMessagesMap,
        hasMoreMessages: updatedHasMore,
        isLoadingMessages: false,
      });
    } catch (error) {
      console.error('Error fetching messages:', error);
      set({ isLoadingMessages: false });
      toast.error('Failed to load messages');
    }
  },

  createChat: async (chatData) => {
    set({ isLoading: true });
    try {
      const response = await api.post('/chat', chatData);
      const { chat } = response.data;
      
      const { chats } = get();
      set({ 
        chats: [chat, ...chats],
        isLoading: false,
      });
      
      toast.success('Chat created successfully');
      return { success: true, chat };
    } catch (error) {
      console.error('Error creating chat:', error);
      set({ isLoading: false });
      const message = error.response?.data?.message || 'Failed to create chat';
      toast.error(message);
      return { success: false, error: message };
    }
  },

  sendMessage: async (chatId, messageData) => {
    try {
      const response = await api.post('/message', {
        chatId,
        ...messageData,
      });
      
      // Message will be added via socket event
      return { success: true, message: response.data.data };
    } catch (error) {
      console.error('Error sending message:', error);
      const message = error.response?.data?.message || 'Failed to send message';
      toast.error(message);
      return { success: false, error: message };
    }
  },

  addMessage: (message) => {
    const { messages, chats } = get();
    const chatId = message.chat;
    
    // Check for duplicate messages
    const currentMessages = messages.get(chatId) || [];
    const isDuplicate = currentMessages.some(existingMessage => 
      existingMessage._id === message._id
    );
    
    if (isDuplicate) {
      console.log('Duplicate message detected, skipping:', message._id);
      return;
    }
    
    // Add message to messages map
    const updatedMessages = [...currentMessages, message];
    const updatedMessagesMap = new Map(messages);
    updatedMessagesMap.set(chatId, updatedMessages);
    
    // Update chat's last message and move to top
    const updatedChats = chats.map(chat => {
      if (chat._id === chatId) {
        return {
          ...chat,
          lastMessage: message,
          lastActivity: message.createdAt,
          unreadCount: chat.unreadCount ? chat.unreadCount + 1 : 1,
        };
      }
      return chat;
    }).sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));
    
    set({ 
      messages: updatedMessagesMap,
      chats: updatedChats,
    });
  },

  markMessagesAsRead: (chatId, messageIds, readBy) => {
    const { messages } = get();
    const chatMessages = messages.get(chatId);
    
    if (!chatMessages) return;
    
    const updatedMessages = chatMessages.map(message => {
      if (messageIds.includes(message._id)) {
        const readStatus = message.status.read || [];
        const alreadyRead = readStatus.some(r => r.user === readBy);
        
        if (!alreadyRead) {
          return {
            ...message,
            status: {
              ...message.status,
              read: [...readStatus, { user: readBy, readAt: new Date() }],
            },
          };
        }
      }
      return message;
    });
    
    const updatedMessagesMap = new Map(messages);
    updatedMessagesMap.set(chatId, updatedMessages);
    
    set({ messages: updatedMessagesMap });
  },

  updateMessageReaction: (messageId, userId, emoji, action) => {
    const { messages } = get();
    
    // Find the message across all chats
    for (const [chatId, chatMessages] of messages.entries()) {
      const messageIndex = chatMessages.findIndex(m => m._id === messageId);
      
      if (messageIndex !== -1) {
        const updatedMessages = [...chatMessages];
        const message = { ...updatedMessages[messageIndex] };
        const reactions = [...(message.reactions || [])];
        
        if (action === 'add') {
          const existingReactionIndex = reactions.findIndex(r => r.user === userId);
          
          if (existingReactionIndex !== -1) {
            reactions[existingReactionIndex] = {
              ...reactions[existingReactionIndex],
              emoji,
              reactedAt: new Date(),
            };
          } else {
            reactions.push({
              user: userId,
              emoji,
              reactedAt: new Date(),
            });
          }
        } else if (action === 'remove') {
          const filteredReactions = reactions.filter(r => r.user !== userId);
          reactions.splice(0, reactions.length, ...filteredReactions);
        }
        
        message.reactions = reactions;
        updatedMessages[messageIndex] = message;
        
        const updatedMessagesMap = new Map(messages);
        updatedMessagesMap.set(chatId, updatedMessages);
        
        set({ messages: updatedMessagesMap });
        break;
      }
    }
  },

  editMessage: async (messageId, newContent) => {
    try {
      const response = await api.put(`/message/${messageId}`, {
        content: newContent,
      });
      
      const updatedMessage = response.data.data;
      const { messages } = get();
      
      // Find and update the message
      for (const [chatId, chatMessages] of messages.entries()) {
        const messageIndex = chatMessages.findIndex(m => m._id === messageId);
        
        if (messageIndex !== -1) {
          const updatedMessages = [...chatMessages];
          updatedMessages[messageIndex] = updatedMessage;
          
          const updatedMessagesMap = new Map(messages);
          updatedMessagesMap.set(chatId, updatedMessages);
          
          set({ messages: updatedMessagesMap });
          break;
        }
      }
      
      toast.success('Message edited');
      return { success: true };
    } catch (error) {
      console.error('Error editing message:', error);
      const message = error.response?.data?.message || 'Failed to edit message';
      toast.error(message);
      return { success: false, error: message };
    }
  },

  deleteMessage: async (messageId, deleteFor = 'me') => {
    try {
      await api.delete(`/message/${messageId}?deleteFor=${deleteFor}`);
      
      // Remove or update message in local state
      const { messages } = get();
      
      for (const [chatId, chatMessages] of messages.entries()) {
        const messageIndex = chatMessages.findIndex(m => m._id === messageId);
        
        if (messageIndex !== -1) {
          const updatedMessages = [...chatMessages];
          
          if (deleteFor === 'everyone') {
            updatedMessages[messageIndex] = {
              ...updatedMessages[messageIndex],
              isDeleted: true,
              content: { text: 'This message was deleted' },
            };
          } else {
            updatedMessages.splice(messageIndex, 1);
          }
          
          const updatedMessagesMap = new Map(messages);
          updatedMessagesMap.set(chatId, updatedMessages);
          
          set({ messages: updatedMessagesMap });
          break;
        }
      }
      
      toast.success(`Message deleted ${deleteFor === 'everyone' ? 'for everyone' : 'for you'}`);
      return { success: true };
    } catch (error) {
      console.error('Error deleting message:', error);
      const message = error.response?.data?.message || 'Failed to delete message';
      toast.error(message);
      return { success: false, error: message };
    }
  },

  searchUsers: async (query) => {
    if (!query || query.trim().length < 2) {
      set({ searchResults: [], isSearching: false });
      return;
    }

    set({ isSearching: true });
    
    try {
      const response = await api.get(`/user/search?q=${encodeURIComponent(query)}`);
      const { users } = response.data;
      
      set({ 
        searchResults: users || [],
        isSearching: false,
      });
    } catch (error) {
      console.error('Error searching users:', error);
      set({ 
        searchResults: [],
        isSearching: false,
      });
    }
  },

  setActiveChat: (chat) => {
    set({ activeChat: chat });
    
    if (chat) {
      // Fetch messages if not already loaded
      const { messages } = get();
      if (!messages.has(chat._id)) {
        get().fetchMessages(chat._id);
      }
    }
  },

  updateChat: (updatedChat) => {
    const { chats } = get();
    const updatedChats = chats.map(chat => 
      chat._id === updatedChat._id ? updatedChat : chat
    );
    
    set({ chats: updatedChats });
    
    // Update active chat if it's the same
    const { activeChat } = get();
    if (activeChat && activeChat._id === updatedChat._id) {
      set({ activeChat: updatedChat });
    }
  },

  removeChat: (chatId) => {
    const { chats, activeChat, messages } = get();
    
    // Remove from chats list
    const updatedChats = chats.filter(chat => chat._id !== chatId);
    
    // Clear active chat if it's the removed one
    const updatedActiveChat = activeChat && activeChat._id === chatId ? null : activeChat;
    
    // Remove messages
    const updatedMessages = new Map(messages);
    updatedMessages.delete(chatId);
    
    set({ 
      chats: updatedChats,
      activeChat: updatedActiveChat,
      messages: updatedMessages,
    });
  },

  clearMessages: (chatId) => {
    const { messages } = get();
    const updatedMessages = new Map(messages);
    updatedMessages.delete(chatId);
    
    set({ messages: updatedMessages });
  },

  // Getters
  getChatMessages: (chatId) => {
    const { messages } = get();
    return messages.get(chatId) || [];
  },

  getUnreadCount: (chatId) => {
    const { chats } = get();
    const chat = chats.find(c => c._id === chatId);
    return chat?.unreadCount || 0;
  },

  markChatAsRead: (chatId) => {
    const { chats } = get();
    const updatedChats = chats.map(chat =>
      chat._id === chatId ? { ...chat, unreadCount: 0 } : chat
    );
    set({ chats: updatedChats });
  },

  getTotalUnreadCount: () => {
    const { chats } = get();
    return chats.reduce((total, chat) => total + (chat.unreadCount || 0), 0);
  },
}));

export { useChatStore };