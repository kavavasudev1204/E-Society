require('dotenv').config(); // Load .env variables first
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

// ===== Connect to MongoDB =====
connectDB();

const app = express();
const server = http.createServer(app); // Wrap express in HTTP server for Socket.IO

// ===== Socket.IO Setup =====
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

/**
 * Socket.IO connection handler
 * Each user joins a personal room for targeted notifications
 */
io.on('connection', (socket) => {
  console.log(`🔌 Socket connected: ${socket.id}`);

  // Client sends their userId to join a personal room
  socket.on('join_user_room', (userId) => {
    socket.join(`user_${userId}`);
    console.log(`👤 User ${userId} joined their room`);
  });

  // Client joins a role-based room (e.g. admin sees all complaints)
  socket.on('join_role_room', (role) => {
    socket.join(`role_${role}`);
    console.log(`🏷️ Socket joined role room: role_${role}`);
  });

  socket.on('disconnect', () => {
    console.log(`🔴 Socket disconnected: ${socket.id}`);
  });
});

// ===== Middleware =====
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '10mb' })); // Parse JSON bodies
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded bodies
app.use(morgan('dev')); // HTTP request logging

/**
 * Inject Socket.IO instance into all requests via req.io
 * This lets controllers emit events without importing io directly
 */
app.use((req, res, next) => {
  req.io = io;
  next();
});

// ===== API Routes =====
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/visitors', require('./routes/visitorRoutes'));
app.use('/api/complaints', require('./routes/complaintRoutes'));
app.use('/api/facilities', require('./routes/facilityRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/notices', require('./routes/noticeRoutes'));
app.use('/api/emergency', require('./routes/emergencyRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));

// ===== Health Check Route =====
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'eSociety API is running 🚀', timestamp: new Date() });
});
app.get('/create-test-user', async (req, res) => {
  const User = require('./models/User');

  const user = await User.create({
    name: 'Admin',
    email: 'admin@esociety.com',
    password: '123456',
    role: 'admin',
    phone: '9999999999',
    flatNumber: 'A101',
    block: 'A'
  });

  res.json(user);
});
// ===== 404 Handler =====
app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ===== Global Error Handler (must be last) =====
app.use(errorHandler);

// ===== Start Server =====
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`\n🚀 eSociety Server running on http://localhost:${PORT}`);
  console.log(`📱 Socket.IO ready`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}\n`);
});

// Handle unhandled promise rejections gracefully
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err.message);
  server.close(() => process.exit(1));
});
