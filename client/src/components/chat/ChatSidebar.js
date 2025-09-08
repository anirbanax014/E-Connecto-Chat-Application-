import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Plus, Settings, MessageCircle } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useSocketStore } from '../../store/socketStore';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';

const ChatSidebar = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { chats, isLoading, searchResults, searchUsers, isSearching, createChat } = useChatStore();
  const { isUserOnline } = useSocketStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [creatingChat, setCreatingChat] = useState(false);

  const handleSearch = (e) => {
    const query = e.target.value;
    setSearchQuery(query);
    
    if (query.trim()) {
      searchUsers(query);
      setShowNewChat(true);
    } else {
      setShowNewChat(false);
    }
  };

  const getLastMessageText = (message) => {
    if (!message) return 'No messages yet';
    
    if (message.type === 'media') {
      return '📎 Media';
    }
    
    return message.content?.text || 'Message';
  };

  const getChatName = (chat) => {
    if (chat.type === 'group') {
      return chat.name;
    }
    
    // For private chats, find the other participant
    const otherParticipant = chat.participants.find(
      p => p.user._id !== user.id
    );
    
    return otherParticipant?.user.username || 'Unknown User';
  };

  const getChatAvatar = (chat) => {
    if (chat.type === 'group') {
      return chat.avatar;
    }
    
    const otherParticipant = chat.participants.find(
      p => p.user._id !== user.id
    );
    
    return otherParticipant?.user.avatar;
  };

  const getOtherParticipantId = (chat) => {
    if (chat.type === 'group') return null;
    
    const otherParticipant = chat.participants.find(
      p => p.user._id !== user.id
    );
    
    return otherParticipant?.user._id;
  };

  const handleUserClick = async (selectedUser) => {
    if (creatingChat) return;
    
    setCreatingChat(true);
    
    try {
      // Check if a private chat already exists with this user
      const existingChat = chats.find(chat => {
        if (chat.type !== 'private') return false;
        
        const otherParticipant = chat.participants.find(
          p => p.user._id !== user.id
        );
        
        return otherParticipant?.user._id === selectedUser._id;
      });

      if (existingChat) {
        // Navigate to existing chat
        navigate(`/chat/${existingChat._id}`);
        setSearchQuery('');
        setShowNewChat(false);
      } else {
        // Create new private chat
        const result = await createChat({
          type: 'private',
          participants: [selectedUser._id]
        });

        if (result.success) {
          // Navigate to new chat
          navigate(`/chat/${result.chat._id}`);
          setSearchQuery('');
          setShowNewChat(false);
          toast.success(`Started chat with ${selectedUser.username}`);
        } else {
          toast.error(result.error || 'Failed to create chat');
        }
      }
    } catch (error) {
      console.error('Error handling user click:', error);
      toast.error('Failed to start chat');
    } finally {
      setCreatingChat(false);
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
            Chats
          </h1>
          <div className="flex items-center space-x-2">
            <button className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
              <Plus className="w-5 h-5" />
            </button>
            <Link
              to="/profile"
              className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            >
              <Settings className="w-5 h-5" />
            </Link>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search chats or users..."
            value={searchQuery}
            onChange={handleSearch}
            className="w-full pl-10 pr-4 py-2 bg-gray-100 dark:bg-gray-700 border-0 rounded-lg focus:ring-2 focus:ring-primary-500 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
          />
        </div>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto">
        {showNewChat && searchQuery && (
          <div className="p-4 border-b border-gray-200 dark:border-gray-700">
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">
              Search Results
            </h3>
            {isSearching ? (
              <div className="text-center py-4">
                <div className="animate-spin w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full mx-auto"></div>
              </div>
            ) : searchResults.length > 0 ? (
              <div className="space-y-2">
                {searchResults.map((user) => (
                  <button
                    key={user._id}
                    onClick={() => handleUserClick(user)}
                    disabled={creatingChat}
                    className="w-full flex items-center p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="relative">
                      <div className="w-10 h-10 bg-primary-100 dark:bg-primary-900 rounded-full flex items-center justify-center">
                        {user.avatar ? (
                          <img
                            src={user.avatar}
                            alt={user.username}
                            className="w-10 h-10 rounded-full object-cover"
                          />
                        ) : (
                          <span className="text-sm font-medium text-primary-600 dark:text-primary-400">
                            {user.username.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      {isUserOnline(user._id) && (
                        <div className="absolute bottom-0 right-0 w-3 h-3 bg-success-500 border-2 border-white dark:border-gray-800 rounded-full"></div>
                      )}
                    </div>
                    <div className="ml-3 flex-1 text-left">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">
                        {user.username}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {user.bio || 'No bio'}
                      </p>
                    </div>
                    {creatingChat && (
                      <div className="ml-2">
                        <div className="animate-spin w-4 h-4 border-2 border-primary-600 border-t-transparent rounded-full"></div>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                No users found
              </p>
            )}
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full"></div>
          </div>
        ) : chats.length > 0 ? (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {chats.map((chat) => {
              const otherParticipantId = getOtherParticipantId(chat);
              const isOnline = otherParticipantId ? isUserOnline(otherParticipantId) : false;
              
              return (
                <Link
                  key={chat._id}
                  to={`/chat/${chat._id}`}
                  className="block p-4 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  <div className="flex items-center">
                    <div className="relative">
                      <div className="w-12 h-12 bg-primary-100 dark:bg-primary-900 rounded-full flex items-center justify-center">
                        {getChatAvatar(chat) ? (
                          <img
                            src={getChatAvatar(chat)}
                            alt={getChatName(chat)}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        ) : chat.type === 'group' ? (
                          <MessageCircle className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                        ) : (
                          <span className="text-lg font-medium text-primary-600 dark:text-primary-400">
                            {getChatName(chat).charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      {chat.type === 'private' && isOnline && (
                        <div className="absolute bottom-0 right-0 w-3 h-3 bg-success-500 border-2 border-white dark:border-gray-800 rounded-full"></div>
                      )}
                    </div>
                    
                    <div className="ml-3 flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                          {getChatName(chat)}
                        </p>
                        {chat.lastMessage && (
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {formatDistanceToNow(new Date(chat.lastMessage.createdAt), {
                              addSuffix: false,
                            })}
                          </p>
                        )}
                      </div>
                      
                      <div className="flex items-center justify-between">
                        <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                          {getLastMessageText(chat.lastMessage)}
                        </p>
                        {chat.unreadCount > 0 && (
                          <span className="inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white bg-primary-600 rounded-full">
                            {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 px-4">
            <MessageCircle className="w-16 h-16 text-gray-300 dark:text-gray-600 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
              No chats yet
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 text-center">
              Start a conversation by searching for users above
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatSidebar;