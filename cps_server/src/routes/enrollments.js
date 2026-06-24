import express from 'express';
import crypto from 'crypto';
import { getDb } from '../db/db.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

// GET all enrolled courses for authenticated student
router.get('/', authenticateJWT, async (req, res) => {
  try {
    const db = await getDb();
    const enrolledCourses = await db.all(`
      SELECT 
        e.enrolled_at,
        e.progress_percentage,
        c.id AS course_id,
        c.title,
        c.description,
        c.category,
        c.thumbnail,
        c.difficulty,
        u.name AS instructor_name
      FROM enrollments e
      JOIN courses c ON e.course_id = c.id
      JOIN users u ON c.instructor_id = u.id
      WHERE e.user_id = ?
      ORDER BY e.enrolled_at DESC
    `, [req.user.id]);

    return res.json({ enrollments: enrolledCourses });
  } catch (error) {
    console.error('Fetch enrollments error:', error);
    return res.status(500).json({ error: 'Server error fetching enrollments' });
  }
});

// POST to enroll in a course
router.post('/:courseId/enroll', authenticateJWT, async (req, res) => {
  try {
    const { courseId } = req.params;
    const db = await getDb();

    // Check if course exists
    const course = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Check if already enrolled
    const existingEnrollment = await db.get(
      'SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?',
      [req.user.id, courseId]
    );

    if (existingEnrollment) {
      return res.status(400).json({ error: 'You are already enrolled in this course' });
    }

    const enrollmentId = crypto.randomUUID();
    await db.run(
      'INSERT INTO enrollments (id, user_id, course_id) VALUES (?, ?, ?)',
      [enrollmentId, req.user.id, courseId]
    );

    return res.status(201).json({
      message: 'Successfully enrolled in course',
      enrollment: {
        id: enrollmentId,
        course_id: courseId,
        user_id: req.user.id,
        progress_percentage: 0.0
      }
    });
  } catch (error) {
    console.error('Enroll course error:', error);
    return res.status(500).json({ error: 'Server error during enrollment' });
  }
});

// POST to complete a lesson and update progress percentage
router.post('/:courseId/lessons/:lessonId/complete', authenticateJWT, async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const db = await getDb();

    // 1. Verify enrollment
    const enrollment = await db.get(
      'SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?',
      [req.user.id, courseId]
    );

    if (!enrollment) {
      return res.status(403).json({ error: 'You must be enrolled in the course to complete its lessons' });
    }

    // 2. Verify lesson belongs to the course
    const lesson = await db.get(
      'SELECT * FROM lessons WHERE id = ? AND course_id = ?',
      [lessonId, courseId]
    );

    if (!lesson) {
      return res.status(404).json({ error: 'Lesson not found in this course' });
    }

    // 3. Mark lesson as complete (ignore if already completed)
    const existingProgress = await db.get(
      'SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?',
      [req.user.id, lessonId]
    );

    if (!existingProgress) {
      await db.run(
        'INSERT INTO lesson_progress (id, user_id, lesson_id, completed) VALUES (?, ?, ?, 1)',
        [crypto.randomUUID(), req.user.id, lessonId]
      );
    }

    // 4. Calculate progress percentage
    const totalLessons = await db.get('SELECT COUNT(*) as count FROM lessons WHERE course_id = ?', [courseId]);
    const completedLessons = await db.get(`
      SELECT COUNT(*) as count 
      FROM lesson_progress 
      WHERE user_id = ? AND lesson_id IN (
        SELECT id FROM lessons WHERE course_id = ?
      )
    `, [req.user.id, courseId]);

    const totalCount = totalLessons.count || 1; // avoid division by 0
    const completedCount = completedLessons.count || 0;
    const progressPercentage = parseFloat(((completedCount / totalCount) * 100).toFixed(1));

    // Update enrollment progress
    await db.run(
      'UPDATE enrollments SET progress_percentage = ? WHERE user_id = ? AND course_id = ?',
      [progressPercentage, req.user.id, courseId]
    );

    return res.json({
      message: 'Lesson marked as complete',
      lesson_id: lessonId,
      course_id: courseId,
      progress_percentage: progressPercentage,
      completed: true
    });
  } catch (error) {
    console.error('Complete lesson error:', error);
    return res.status(500).json({ error: 'Server error marking lesson complete' });
  }
});

export default router;
