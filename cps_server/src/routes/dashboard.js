import express from 'express';
import { getDb } from '../db/db.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

// GET dashboard statistics based on logged-in user role
router.get('/stats', authenticateJWT, async (req, res) => {
  try {
    const { id: userId, role } = req.user;
    const db = await getDb();

    if (role === 'student') {
      // 1. Student Dashboard
      const enrollmentsCount = await db.get('SELECT COUNT(*) as count FROM enrollments WHERE user_id = ?', [userId]);
      const completedCount = await db.get('SELECT COUNT(*) as count FROM enrollments WHERE user_id = ? AND progress_percentage = 100.0', [userId]);
      
      const averageProgress = await db.get('SELECT AVG(progress_percentage) as avg FROM enrollments WHERE user_id = ?', [userId]);
      
      const quizzesTaken = await db.get('SELECT COUNT(DISTINCT quiz_id) as count, AVG(score) as avg_score FROM quiz_submissions WHERE user_id = ?', [userId]);
      
      // Enrolled courses list
      const recentCourses = await db.all(`
        SELECT 
          e.progress_percentage,
          e.enrolled_at,
          c.id as course_id,
          c.title,
          c.thumbnail,
          c.category,
          u.name as instructor_name
        FROM enrollments e
        JOIN courses c ON e.course_id = c.id
        JOIN users u ON c.instructor_id = u.id
        WHERE e.user_id = ?
        ORDER BY e.enrolled_at DESC
        LIMIT 5
      `, [userId]);

      return res.json({
        role,
        stats: {
          total_enrolled: enrollmentsCount.count || 0,
          completed_courses: completedCount.count || 0,
          active_courses: (enrollmentsCount.count || 0) - (completedCount.count || 0),
          average_progress: parseFloat(parseFloat(averageProgress.avg || 0).toFixed(1)),
          quizzes_taken: quizzesTaken.count || 0,
          average_quiz_score: parseFloat(parseFloat(quizzesTaken.avg_score || 0).toFixed(1))
        },
        recent_courses: recentCourses
      });

    } else if (role === 'instructor') {
      // 2. Instructor Dashboard
      const coursesCount = await db.get('SELECT COUNT(*) as count FROM courses WHERE instructor_id = ?', [userId]);
      
      const enrollmentsCount = await db.get(`
        SELECT COUNT(e.id) as count 
        FROM enrollments e
        JOIN courses c ON e.course_id = c.id
        WHERE c.instructor_id = ?
      `, [userId]);
      
      const revenue = await db.get(`
        SELECT SUM(c.price) as sum 
        FROM enrollments e
        JOIN courses c ON e.course_id = c.id
        WHERE c.instructor_id = ?
      `, [userId]);

      const reviewStats = await db.get(`
        SELECT COUNT(r.id) as count, AVG(r.rating) as avg 
        FROM reviews r
        JOIN courses c ON r.course_id = c.id
        WHERE c.instructor_id = ?
      `, [userId]);

      // Instructor's courses list with student counts
      const instructorCourses = await db.all(`
        SELECT 
          c.id, c.title, c.price, c.category, c.difficulty,
          COUNT(e.id) as students_count,
          COALESCE(avg_rev.avg, 0) as average_rating
        FROM courses c
        LEFT JOIN enrollments e ON c.id = e.course_id
        LEFT JOIN (
          SELECT course_id, AVG(rating) as avg 
          FROM reviews 
          GROUP BY course_id
        ) avg_rev ON c.id = avg_rev.course_id
        WHERE c.instructor_id = ?
        GROUP BY c.id
      `, [userId]);

      return res.json({
        role,
        stats: {
          total_courses: coursesCount.count || 0,
          total_students: enrollmentsCount.count || 0,
          total_revenue: parseFloat(parseFloat(revenue.sum || 0).toFixed(2)),
          total_reviews: reviewStats.count || 0,
          average_rating: parseFloat(parseFloat(reviewStats.avg || 0).toFixed(1))
        },
        courses: instructorCourses
      });

    } else if (role === 'admin') {
      // 3. Global Admin Dashboard
      const usersCount = await db.get('SELECT COUNT(*) as count FROM users');
      const studentCount = await db.get("SELECT COUNT(*) as count FROM users WHERE role = 'student'");
      const instructorCount = await db.get("SELECT COUNT(*) as count FROM users WHERE role = 'instructor'");
      const coursesCount = await db.get('SELECT COUNT(*) as count FROM courses');
      const enrollmentsCount = await db.get('SELECT COUNT(*) as count FROM enrollments');
      const totalRevenue = await db.get(`
        SELECT SUM(c.price) as sum 
        FROM enrollments e
        JOIN courses c ON e.course_id = c.id
      `);

      return res.json({
        role,
        stats: {
          total_users: usersCount.count || 0,
          total_students: studentCount.count || 0,
          total_instructors: instructorCount.count || 0,
          total_courses: coursesCount.count || 0,
          total_enrollments: enrollmentsCount.count || 0,
          platform_revenue: parseFloat(parseFloat(totalRevenue.sum || 0).toFixed(2))
        }
      });
    }

    return res.status(400).json({ error: 'Invalid user role context' });
  } catch (error) {
    console.error('Fetch dashboard stats error:', error);
    return res.status(500).json({ error: 'Server error generating dashboard statistics' });
  }
});

export default router;
