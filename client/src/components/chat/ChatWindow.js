import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Send, Paperclip, Smile, Phone, Video, MoreVertical } from 'lucide-react';
import { useChatStore } from '../../store/chatStore';
import { useSocketStore } from '../../store/socketStore';
import { useAuthStore } from '../../store/authStore';
import { formatDistanceToNow } from 'date-fns';
import LoadingSpinner from '../ui/LoadingSpinner';

const ChatWindow = () => {
  const { chatId } = useParams();
  const { user } = useAuthStore();
  const {
    chats,
    activeChat,
    setActiveChat,
    getChatMessages,
    sendMessage,
    fetchMessages,
    isLoadingMessages,
    markChatAsRead
  } = useChatStore();
  const { 
    joinChat, 
    leaveChat, 
    sendMessage: socketSendMessage,
    startTyping,
    stopTyping,
    getTypingUsers,
    isUserOnline 
  } = useSocketStore();

  const [message, setMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const messages = getChatMessages(chatId);
  const typingUsers = getTypingUsers(chatId);

  useEffect(() => {
    if (chatId) {
      // Find the chat in the store and set it as active
      const chat = chats.find(c => c._id === chatId);
      if (chat) {
        setActiveChat(chat);
        markChatAsRead(chatId);
      }
      
      // Join chat room and fetch messages
      joinChat(chatId);
      fetchMessages(chatId);
      
      return () => {
        leaveChat(chatId);
        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
          stopTyping(chatId);
        }
      };
    }
  }, [chatId, setActiveChat, joinChat, leaveChat, fetchMessages, stopTyping, markChatAsRead]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    
    if (!message.trim() || !chatId) return;

    const messageData = {
      chatId,
      content: { text: message.trim() },
      type: 'text',
    };

    // Send via socket only - the server will handle persistence and broadcasting
    socketSendMessage(messageData);
    
    setMessage('');
    
    // Stop typing
    if (isTyping) {
      setIsTyping(false);
      stopTyping(chatId);
    }
  };

  const handleTyping = (e) => {
    setMessage(e.target.value);
    
    if (!isTyping && e.target.value.trim()) {
      setIsTyping(true);
      startTyping(chatId);
    }
    
    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    
    // Set new timeout to stop typing
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      stopTyping(chatId);
    }, 1000);
  };

  const getChatName = () => {
    if (!activeChat) return 'Loading...';
    
    if (activeChat.type === 'group') {
      return activeChat.name;
    }
    
    const otherParticipant = activeChat.participants.find(
      p => p.user._id !== user.id
    );
    
    return otherParticipant?.user.username || 'Unknown User';
  };

  const getChatAvatar = () => {
    if (!activeChat) return null;
    
    if (activeChat.type === 'group') {
      return activeChat.avatar;
    }
    
    const otherParticipant = activeChat.participants.find(
      p => p.user._id !== user.id
    );
    
    return otherParticipant?.user.avatar;
  };

  const getOtherParticipantStatus = () => {
    if (!activeChat || activeChat.type === 'group') return null;
    
    const otherParticipant = activeChat.participants.find(
      p => p.user._id !== user.id
    );
    
    if (!otherParticipant) return null;
    
    const isOnline = isUserOnline(otherParticipant.user._id);
    
    if (isOnline) {
      return 'Online';
    }
    
    if (otherParticipant.user.lastSeen) {
      return `Last seen ${formatDistanceToNow(new Date(otherParticipant.user.lastSeen), { addSuffix: true })}`;
    }
    
    return 'Offline';
  };

  const renderMessage = (msg, index) => {
    const isOwn = msg.sender._id === user.id;
    const showAvatar = !isOwn && (index === 0 || messages[index - 1]?.sender._id !== msg.sender._id);
    
    return (
      <div
        key={msg._id}
        className={`flex ${isOwn ? 'justify-end' : 'justify-start'} mb-4`}
      >
        {!isOwn && showAvatar && (
          <div className="w-8 h-8 bg-primary-100 dark:bg-primary-900 rounded-full flex items-center justify-center mr-2 flex-shrink-0">
            {msg.sender.avatar ? (
              <img
                src={msg.sender.avatar}
                alt={msg.sender.username}
                className="w-8 h-8 rounded-full object-cover"
              />
            ) : (
              <span className="text-xs font-medium text-primary-600 dark:text-primary-400">
                {msg.sender.username.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
        )}
        
        {!isOwn && !showAvatar && <div className="w-8 mr-2" />}
        
        <div className={`max-w-xs lg:max-w-md ${isOwn ? 'order-1' : 'order-2'}`}>
          {!isOwn && showAvatar && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-1 ml-1">
              {msg.sender.username}
            </p>
          )}
          
          <div
            className={`px-4 py-2 rounded-lg ${
              isOwn
                ? 'bg-primary-600 text-white'
                : 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600'
            }`}
          >
            <p className="text-sm">{msg.content.text}</p>
            
            <div className={`flex items-center justify-end mt-1 space-x-1 ${
              isOwn ? 'text-primary-100' : 'text-gray-500 dark:text-gray-400'
            }`}>
              <span className="text-xs">
                {new Date(msg.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              
              {isOwn && (
                <div className="flex">
                  {msg.status.delivered.length > 0 && (
                    <div className="w-4 h-4 text-xs">✓✓</div>
                  )}
                  {msg.status.read.length > 0 && (
                    <div className="w-4 h-4 text-xs text-blue-300">✓✓</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (!activeChat) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-10 h-10 bg-primary-100 dark:bg-primary-900 rounded-full flex items-center justify-center mr-3">
              {getChatAvatar() ? (
                <img
                  src={getChatAvatar()}
                  alt={getChatName()}
                  className="w-10 h-10 rounded-full object-cover"
                />
              ) : (
                <span className="text-sm font-medium text-primary-600 dark:text-primary-400">
                  {getChatName().charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                {getChatName()}
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {getOtherParticipantStatus()}
              </p>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <button className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
              <Phone className="w-5 h-5" />
            </button>
            <button className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
              <Video className="w-5 h-5" />
            </button>
            <button className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 bg-gray-50 dark:bg-gray-900">
        {isLoadingMessages && messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <LoadingSpinner size="lg" />
          </div>
        ) : messages.length > 0 ? (
          <>
            {messages.map((msg, index) => renderMessage(msg, index))}
            
            {/* Typing Indicator */}
            {typingUsers.size > 0 && (
              <div className="flex justify-start mb-4">
                <div className="w-8 mr-2" />
                <div className="bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 px-4 py-2 rounded-lg">
                  <div className="typing-indicator">
                    <div className="typing-dot"></div>
                    <div className="typing-dot"></div>
                    <div className="typing-dot"></div>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </>
        ) : (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <p className="text-gray-500 dark:text-gray-400 mb-2">
                No messages yet
              </p>
              <p className="text-sm text-gray-400 dark:text-gray-500">
                Start the conversation by sending a message below
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Message Input */}
      <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 p-4">
        <form onSubmit={handleSendMessage} className="flex items-center space-x-2">
          <button
            type="button"
            className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            <Paperclip className="w-5 h-5" />
          </button>
          
          <div className="flex-1 relative">
            <input
              type="text"
              value={message}
              onChange={handleTyping}
              placeholder="Type a message..."
              className="w-full px-4 py-2 bg-gray-100 dark:bg-gray-700 border-0 rounded-lg focus:ring-2 focus:ring-primary-500 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
            />
          </div>
          
          <button
            type="button"
            className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            <Smile className="w-5 h-5" />
          </button>
          
          <button
            type="submit"
            disabled={!message.trim()}
            className="p-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatWindow;