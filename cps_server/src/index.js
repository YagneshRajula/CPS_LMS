import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { initDb } from './db/db.js';

// Import routers
import authRouter from './routes/auth.js';
import coursesRouter from './routes/courses.js';
import enrollmentsRouter from './routes/enrollments.js';
import quizzesRouter from './routes/quizzes.js';
import reviewsRouter from './routes/reviews.js';
import dashboardRouter from './routes/dashboard.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Register API Routes
app.use('/api/auth', authRouter);
app.use('/api/courses', coursesRouter);
app.use('/api/courses', quizzesRouter); // Mount quiz sub-routes
app.use('/api/courses', reviewsRouter); // Mount review sub-routes
app.use('/api/enrollments', enrollmentsRouter);
app.use('/api/dashboard', dashboardRouter);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Initialize DB and start server
async function startServer() {
  try {
    await initDb();
    app.listen(PORT, () => {
      console.log(`========================================`);
      console.log(` LMS Backend Server running on port ${PORT}`);
      console.log(` Health check: http://localhost:${PORT}/health`);
      console.log(`========================================`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
