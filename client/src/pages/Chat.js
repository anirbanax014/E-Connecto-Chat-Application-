import React, { useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import { useChatStore } from '../store/chatStore';
import { useSocketStore } from '../store/socketStore';

// Components (we'll create these next)
import ChatSidebar from '../components/chat/ChatSidebar';
import ChatWindow from '../components/chat/ChatWindow';
import WelcomeScreen from '../components/chat/WelcomeScreen';

const Chat = () => {
  const { fetchChats } = useChatStore();
  const { isConnected } = useSocketStore();

  useEffect(() => {
    // Fetch chats when component mounts
    fetchChats();
  }, [fetchChats]);

  return (
    <div className="h-screen bg-gray-50 dark:bg-gray-900 flex">
      {/* Sidebar */}
      <div className="w-80 border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <ChatSidebar />
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        <Routes>
          <Route path="/" element={<WelcomeScreen />} />
          <Route path="/:chatId" element={<ChatWindow />} />
        </Routes>
      </div>

      {/* Connection Status */}
      {!isConnected && (
        <div className="fixed top-4 right-4 bg-warning-100 dark:bg-warning-900/20 border border-warning-200 dark:border-warning-800 text-warning-800 dark:text-warning-200 px-4 py-2 rounded-lg shadow-lg">
          <p className="text-sm font-medium">Reconnecting...</p>
        </div>
      )}
    </div>
  );
};

export default Chat;