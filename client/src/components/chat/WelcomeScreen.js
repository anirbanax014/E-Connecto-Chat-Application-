import React from 'react';
import { MessageCircle, Users, Shield, Zap } from 'lucide-react';

const WelcomeScreen = () => {
  const features = [
    {
      icon: MessageCircle,
      title: 'Real-time Messaging',
      description: 'Send and receive messages instantly with delivery and read receipts',
    },
    {
      icon: Users,
      title: 'Group Chats',
      description: 'Create group conversations and collaborate with multiple people',
    },
    {
      icon: Shield,
      title: 'Secure & Private',
      description: 'Your conversations are protected with end-to-end encryption',
    },
    {
      icon: Zap,
      title: 'Fast & Reliable',
      description: 'Lightning-fast message delivery with offline support',
    },
  ];

  return (
    <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="max-w-2xl mx-auto text-center px-6">
        {/* Logo */}
        <div className="mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-primary-600 rounded-full mb-4">
            <MessageCircle className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
            Welcome to Econnecto Chat
          </h1>
          <p className="text-lg text-gray-600 dark:text-gray-400">
            Connect with friends and colleagues through seamless conversations
          </p>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <div
                key={index}
                className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
              >
                <div className="flex items-center justify-center w-12 h-12 bg-primary-100 dark:bg-primary-900 rounded-lg mb-4 mx-auto">
                  <Icon className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                  {feature.title}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Call to Action */}
        <div className="bg-gradient-to-r from-primary-50 to-primary-100 dark:from-primary-900/20 dark:to-primary-800/20 rounded-lg p-6 border border-primary-200 dark:border-primary-800">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
            Ready to start chatting?
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
            Select a chat from the sidebar or search for users to start a new conversation
          </p>
          <div className="flex items-center justify-center space-x-4 text-xs text-gray-500 dark:text-gray-400">
            <span className="flex items-center">
              <div className="w-2 h-2 bg-success-500 rounded-full mr-2"></div>
              Online
            </span>
            <span className="flex items-center">
              <div className="w-2 h-2 bg-warning-500 rounded-full mr-2"></div>
              Away
            </span>
            <span className="flex items-center">
              <div className="w-2 h-2 bg-gray-400 rounded-full mr-2"></div>
              Offline
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WelcomeScreen;