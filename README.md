# 🚀 Econnecto Chat - Real-time WhatsApp Clone

A full-stack, real-time chat application built to simulate the core features of WhatsApp. The app allows users to send and receive messages instantly, create group chats, share multimedia, and track message delivery/read status — all with a clean and responsive UI.

![Econnecto Chat](https://img.shields.io/badge/Status-Active-success)
![Node.js](https://img.shields.io/badge/Node.js-18+-green)
![React](https://img.shields.io/badge/React-18+-blue)
![MongoDB](https://img.shields.io/badge/MongoDB-6+-green)
![Socket.io](https://img.shields.io/badge/Socket.io-4+-orange)

## ✨ Key Features

- 🔹 **Real-time messaging** with Socket.io (sent, delivered, seen)
- 🔹 **User authentication** with JWT & secure sessions
- 🔹 **Group & one-to-one chats** with online/offline status
- 🔹 **Media sharing** (images, docs, videos) - *Coming Soon*
- 🔹 **Push notifications** for new messages
- 🔹 **Responsive UI/UX** with dark/light theme
- 🔹 **Message reactions** and replies
- 🔹 **Typing indicators** and read receipts
- 🔹 **User search** and contact management
- 🔹 **Profile management** with customizable settings

## 🛠 Tech Stack

### Frontend
- **React 18** - Modern UI library
- **React Router** - Client-side routing
- **Tailwind CSS** - Utility-first CSS framework
- **Zustand** - Lightweight state management
- **Socket.io Client** - Real-time communication
- **React Hook Form** - Form handling
- **React Hot Toast** - Notifications
- **Lucide React** - Beautiful icons
- **Date-fns** - Date utilities

### Backend
- **Node.js** - JavaScript runtime
- **Express.js** - Web framework
- **Socket.io** - Real-time communication
- **MongoDB** - NoSQL database
- **Mongoose** - MongoDB ODM
- **JWT** - Authentication
- **bcryptjs** - Password hashing
- **Helmet** - Security middleware
- **CORS** - Cross-origin resource sharing

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ installed
- MongoDB installed and running
- Git installed

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd econnecto-chat
   ```

2. **Install dependencies for all packages**
   ```bash
   npm run install-all
   ```

3. **Set up environment variables**
   
   **Server (.env in /server directory):**
   ```bash
   cp server/.env.example server/.env
   ```
   
   Edit `server/.env` with your configuration:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb://localhost:27017/econnecto-chat
   JWT_SECRET=your-super-secret-jwt-key-here
   CLIENT_URL=http://localhost:3000
   ```

   **Client (.env in /client directory):**
   ```bash
   # Create client/.env
   REACT_APP_API_URL=http://localhost:5000/api
   REACT_APP_SERVER_URL=http://localhost:5000
   ```

4. **Start MongoDB**
   ```bash
   # If using MongoDB locally
   mongod
   
   # Or if using MongoDB as a service
   sudo systemctl start mongod
   ```

5. **Run the application**
   ```bash
   # Development mode (runs both client and server)
   npm run dev
   
   # Or run separately:
   # Terminal 1 - Server
   npm run server
   
   # Terminal 2 - Client
   npm run client
   ```

6. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:5000
   - API Health Check: http://localhost:5000/api/health

## 📱 Usage

### Getting Started

1. **Register a new account** or use demo credentials:
   - Email: `demo@example.com`
   - Password: `demo123`

2. **Search for users** using the search bar in the sidebar

3. **Start chatting** by clicking on a user or existing chat

4. **Customize your profile** by clicking the settings icon

### Features Guide

#### Real-time Messaging
- Messages are delivered instantly using WebSocket connections
- See delivery and read receipts for your messages
- Typing indicators show when someone is typing

#### User Management
- Search and add users to your contacts
- View online/offline status of contacts
- Block/unblock users for privacy

#### Chat Management
- Create group chats with multiple participants
- Add/remove participants from groups
- Customize group names and descriptions

#### Themes & Preferences
- Toggle between light and dark themes
- Customize notification settings
- Manage privacy preferences

## 🏗 Project Structure

```
econnecto-chat/
├── client/                 # React frontend
│   ├── public/            # Static files
│   ├── src/
│   │   ├── components/    # Reusable components
│   │   │   ├── auth/      # Authentication components
│   │   │   ├── chat/      # Chat-related components
│   │   │   └── ui/        # UI components
│   │   ├── pages/         # Page components
│   │   ├── services/      # API services
│   │   ├── store/         # Zustand stores
│   │   └── utils/         # Utility functions
│   └── package.json
├── server/                # Node.js backend
│   ├── middleware/        # Express middleware
│   ├── models/           # Mongoose models
│   ├── routes/           # API routes
│   ├── socket/           # Socket.io handlers
│   └── index.js          # Server entry point
├── package.json          # Root package.json
└── README.md
```

## 🔧 Development

### Available Scripts

```bash
# Install all dependencies
npm run install-all

# Run both client and server in development
npm run dev

# Run only server
npm run server

# Run only client
npm run client

# Build client for production
npm run build

# Start production server
npm start
```

### API Endpoints

#### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `POST /api/auth/logout` - Logout user
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/profile` - Update profile

#### Chats
- `GET /api/chat` - Get user's chats
- `POST /api/chat` - Create new chat
- `GET /api/chat/:id` - Get chat details
- `PUT /api/chat/:id` - Update chat
- `DELETE /api/chat/:id` - Delete/leave chat

#### Messages
- `GET /api/message/:chatId` - Get chat messages
- `POST /api/message` - Send message
- `PUT /api/message/:id` - Edit message
- `DELETE /api/message/:id` - Delete message

#### Users
- `GET /api/user/search` - Search users
- `GET /api/user/:id` - Get user profile
- `POST /api/user/:id/contact` - Add contact
- `DELETE /api/user/:id/contact` - Remove contact

### Socket Events

#### Client → Server
- `join_chat` - Join chat room
- `leave_chat` - Leave chat room
- `send_message` - Send message
- `typing_start` - Start typing
- `typing_stop` - Stop typing
- `mark_messages_read` - Mark messages as read

#### Server → Client
- `new_message` - New message received
- `user_typing` - User started typing
- `user_stop_typing` - User stopped typing
- `user_status_change` - User status changed
- `messages_read` - Messages marked as read

## 🚀 Deployment

### Production Build

1. **Build the client**
   ```bash
   cd client
   npm run build
   ```

2. **Set production environment variables**
   ```bash
   NODE_ENV=production
   MONGODB_URI=your-production-mongodb-uri
   JWT_SECRET=your-production-jwt-secret
   ```

3. **Start the server**
   ```bash
   npm start
   ```

### Deployment Platforms

- **Frontend**: Vercel, Netlify, GitHub Pages
- **Backend**: Heroku, Railway, DigitalOcean
- **Database**: MongoDB Atlas, AWS DocumentDB

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Socket.io for real-time communication
- MongoDB for flexible data storage
- React team for the amazing framework
- Tailwind CSS for beautiful styling
- All contributors and testers

## 📞 Support

If you have any questions or need help, please:

1. Check the [Issues](../../issues) page
2. Create a new issue if your problem isn't already reported
3. Provide detailed information about your environment and the issue

---

**Made with ❤️ by [Your Name]**

*This project showcases expertise in real-time systems, full-stack development, and modern web technologies. It highlights problem-solving in scalability, user experience, and security — skills directly applicable to enterprise-level applications.*