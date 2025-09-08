const mongoose = require('mongoose');
const User = require('./models/User');
require('dotenv').config();

const demoUsers = [
  {
    username: 'demo_user',
    email: 'demo@example.com',
    password: 'demo123',
    bio: 'This is a demo user for testing the chat application',
    status: 'online'
  },
  {
    username: 'alice_demo',
    email: 'alice@example.com',
    password: 'demo123',
    bio: 'Another demo user for testing conversations',
    status: 'online'
  },
  {
    username: 'bob_wilson',
    email: 'bob@example.com',
    password: 'demo123',
    bio: 'Software developer who loves coding and coffee ☕',
    status: 'away'
  },
  {
    username: 'sarah_jones',
    email: 'sarah@example.com',
    password: 'demo123',
    bio: 'Designer passionate about creating beautiful user experiences',
    status: 'online'
  },
  {
    username: 'mike_chen',
    email: 'mike@example.com',
    password: 'demo123',
    bio: 'Product manager building the future of communication',
    status: 'offline'
  }
];

const seedUsers = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/econnecto-chat', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('✅ Connected to MongoDB');

    // Create demo users
    for (const userData of demoUsers) {
      const existingUser = await User.findOne({ email: userData.email });
      
      if (existingUser) {
        console.log(`📝 User ${userData.username} already exists`);
        continue;
      }

      const user = new User(userData);
      await user.save();
      console.log(`✅ Created user: ${userData.username} (${userData.email})`);
    }

    console.log('\n🎉 All demo users created successfully!');
    console.log('\n📋 Demo Credentials (all use password: demo123):');
    demoUsers.forEach(user => {
      console.log(`   👤 ${user.username} - ${user.email}`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
};

seedUsers();