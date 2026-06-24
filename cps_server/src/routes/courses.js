import express from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { getDb } from '../db/db.js';
import { authenticateJWT, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-lms-jwt-key-2026';

// GET all courses with instructor name, avg rating, and enrollment count
router.get('/', async (req, res) => {
  try {
    const { category, difficulty, search } = req.query;
    const db = await getDb();

    let query = `
      SELECT 
        c.*, 
        u.name AS instructor_name,
        COALESCE(avg_rating.avg, 0) AS average_rating,
        COALESCE(avg_rating.count, 0) AS review_count,
        COALESCE(enrollments_count.count, 0) AS enrollment_count
      FROM courses c
      LEFT JOIN users u ON c.instructor_id = u.id
      LEFT JOIN (
        SELECT course_id, AVG(rating) as avg, COUNT(id) as count 
        FROM reviews 
        GROUP BY course_id
      ) avg_rating ON c.id = avg_rating.course_id
      LEFT JOIN (
        SELECT course_id, COUNT(id) as count 
        FROM enrollments 
        GROUP BY course_id
      ) enrollments_count ON c.id = enrollments_count.course_id
      WHERE 1=1
    `;
    const params = [];

    if (category) {
      query += ' AND c.category = ?';
      params.push(category);
    }

    if (difficulty) {
      query += ' AND c.difficulty = ?';
      params.push(difficulty);
    }

    if (search) {
      query += ' AND (c.title LIKE ? OR c.description LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY c.created_at DESC';

    const courses = await db.all(query, params);
    return res.json({ courses });
  } catch (error) {
    console.error('Fetch courses error:', error);
    return res.status(500).json({ error: 'Server error fetching courses' });
  }
});

// GET specific course details (with optional student progress if authenticated)
router.get('/:id', async (req, res) => {
  try {
    const courseId = req.params.id;
    const db = await getDb();

    // Fetch course details
    const course = await db.get(`
      SELECT c.*, u.name AS instructor_name 
      FROM courses c
      LEFT JOIN users u ON c.instructor_id = u.id
      WHERE c.id = ?
    `, [courseId]);

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Fetch lessons (ordered)
    const lessons = await db.all('SELECT * FROM lessons WHERE course_id = ? ORDER BY order_index ASC', [courseId]);

    // Fetch quiz
    const quiz = await db.get('SELECT id, title FROM quizzes WHERE course_id = ?', [courseId]);

    // Optional user context: check if token is provided to return enrollment details
    let isEnrolled = false;
    let enrollment = null;
    let completedLessonIds = [];

    const authHeader = req.headers.authorization;
    if (authHeader) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const userId = decoded.id;

        // Check enrollment
        enrollment = await db.get('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?', [userId, courseId]);
        if (enrollment) {
          isEnrolled = true;

          // Fetch completed lessons progress
          const progress = await db.all(`
            SELECT lesson_id 
            FROM lesson_progress 
            WHERE user_id = ? AND lesson_id IN (
              SELECT id FROM lessons WHERE course_id = ?
            )
          `, [userId, courseId]);
          completedLessonIds = progress.map(p => p.lesson_id);
        }
      } catch (err) {
        // Token verification failed, treat user as guest
      }
    }

    return res.json({
      course,
      lessons,
      quiz: quiz || null,
      enrollment: isEnrolled ? {
        enrolled_at: enrollment.enrolled_at,
        progress_percentage: enrollment.progress_percentage,
        completed_lessons: completedLessonIds
      } : null,
      isEnrolled
    });
  } catch (error) {
    console.error('Fetch course details error:', error);
    return res.status(500).json({ error: 'Server error fetching course details' });
  }
});

// CREATE a course (Instructor/Admin only)
router.post('/', authenticateJWT, authorizeRoles('instructor', 'admin'), async (req, res) => {
  try {
    const { title, description, category, thumbnail, price, difficulty } = req.body;

    if (!title) {
      return res.status(400).json({ error: 'Course title is required' });
    }

    const db = await getDb();
    const courseId = crypto.randomUUID();
    const cleanPrice = price ? parseFloat(price) : 0.0;
    const cleanDifficulty = difficulty && ['beginner', 'intermediate', 'advanced'].includes(difficulty) ? difficulty : 'beginner';

    await db.run(`
      INSERT INTO courses (id, title, description, instructor_id, category, thumbnail, price, difficulty)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [courseId, title, description, req.user.id, category, thumbnail, cleanPrice, cleanDifficulty]);

    const newCourse = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    return res.status(201).json({ message: 'Course created successfully', course: newCourse });
  } catch (error) {
    console.error('Create course error:', error);
    return res.status(500).json({ error: 'Server error creating course' });
  }
});

// UPDATE course (Instructor/Admin only, must own course or be admin)
router.put('/:id', authenticateJWT, authorizeRoles('instructor', 'admin'), async (req, res) => {
  try {
    const courseId = req.params.id;
    const { title, description, category, thumbnail, price, difficulty } = req.body;
    const db = await getDb();

    // Check if course exists
    const course = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Authorization check
    if (req.user.role !== 'admin' && course.instructor_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized: You are not the instructor of this course' });
    }

    const cleanTitle = title || course.title;
    const cleanDescription = description !== undefined ? description : course.description;
    const cleanCategory = category !== undefined ? category : course.category;
    const cleanThumbnail = thumbnail !== undefined ? thumbnail : course.thumbnail;
    const cleanPrice = price !== undefined ? parseFloat(price) : course.price;
    const cleanDifficulty = difficulty !== undefined ? difficulty : course.difficulty;

    await db.run(`
      UPDATE courses 
      SET title = ?, description = ?, category = ?, thumbnail = ?, price = ?, difficulty = ?
      WHERE id = ?
    `, [cleanTitle, cleanDescription, cleanCategory, cleanThumbnail, cleanPrice, cleanDifficulty, courseId]);

    const updatedCourse = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    return res.json({ message: 'Course updated successfully', course: updatedCourse });
  } catch (error) {
    console.error('Update course error:', error);
    return res.status(500).json({ error: 'Server error updating course' });
  }
});

// DELETE course (Instructor/Admin only, must own course or be admin)
router.delete('/:id', authenticateJWT, authorizeRoles('instructor', 'admin'), async (req, res) => {
  try {
    const courseId = req.params.id;
    const db = await getDb();

    // Check if course exists
    const course = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Authorization check
    if (req.user.role !== 'admin' && course.instructor_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized: You are not the instructor of this course' });
    }

    await db.run('DELETE FROM courses WHERE id = ?', [courseId]);
    return res.json({ message: 'Course deleted successfully' });
  } catch (error) {
    console.error('Delete course error:', error);
    return res.status(500).json({ error: 'Server error deleting course' });
  }
});

/* --- LESSONS SUB-ROUTES --- */

// GET lessons for a specific course
router.get('/:courseId/lessons', authenticateJWT, async (req, res) => {
  try {
    const { courseId } = req.params;
    const db = await getDb();

    // Check if enrolled, or is instructor of the course, or is admin
    const course = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    const enrollment = await db.get('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?', [req.user.id, courseId]);
    const isInstructor = course.instructor_id === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!enrollment && !isInstructor && !isAdmin) {
      return res.status(403).json({ error: 'Access denied: You must enroll in this course to view the lessons' });
    }

    const lessons = await db.all('SELECT * FROM lessons WHERE course_id = ? ORDER BY order_index ASC', [courseId]);
    return res.json({ lessons });
  } catch (error) {
    console.error('Fetch lessons error:', error);
    return res.status(500).json({ error: 'Server error fetching lessons' });
  }
});

// CREATE lesson for a course (Instructor/Admin only, must own course or be admin)
router.post('/:courseId/lessons', authenticateJWT, authorizeRoles('instructor', 'admin'), async (req, res) => {
  try {
    const { courseId } = req.params;
    const { title, content, video_url, order_index, duration_mins } = req.body;

    if (!title || order_index === undefined) {
      return res.status(400).json({ error: 'Lesson title and order index are required' });
    }

    const db = await getDb();

    // Check course ownership
    const course = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    if (req.user.role !== 'admin' && course.instructor_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized: You are not the instructor of this course' });
    }

    const lessonId = crypto.randomUUID();
    const duration = duration_mins ? parseInt(duration_mins) : 0;

    await db.run(`
      INSERT INTO lessons (id, course_id, title, content, video_url, order_index, duration_mins)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [lessonId, courseId, title, content, video_url, parseInt(order_index), duration]);

    const newLesson = await db.get('SELECT * FROM lessons WHERE id = ?', [lessonId]);
    return res.status(201).json({ message: 'Lesson added successfully', lesson: newLesson });
  } catch (error) {
    console.error('Create lesson error:', error);
    return res.status(500).json({ error: 'Server error creating lesson' });
  }
});

// UPDATE lesson (Instructor/Admin only)
router.put('/:courseId/lessons/:lessonId', authenticateJWT, authorizeRoles('instructor', 'admin'), async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const { title, content, video_url, order_index, duration_mins } = req.body;
    const db = await getDb();

    // Check course ownership
    const course = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    if (req.user.role !== 'admin' && course.instructor_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized: You are not the instructor of this course' });
    }

    const lesson = await db.get('SELECT * FROM lessons WHERE id = ? AND course_id = ?', [lessonId, courseId]);
    if (!lesson) {
      return res.status(404).json({ error: 'Lesson not found in this course' });
    }

    const cleanTitle = title || lesson.title;
    const cleanContent = content !== undefined ? content : lesson.content;
    const cleanVideoUrl = video_url !== undefined ? video_url : lesson.video_url;
    const cleanOrderIndex = order_index !== undefined ? parseInt(order_index) : lesson.order_index;
    const cleanDuration = duration_mins !== undefined ? parseInt(duration_mins) : lesson.duration_mins;

    await db.run(`
      UPDATE lessons 
      SET title = ?, content = ?, video_url = ?, order_index = ?, duration_mins = ?
      WHERE id = ?
    `, [cleanTitle, cleanContent, cleanVideoUrl, cleanOrderIndex, cleanDuration, lessonId]);

    const updatedLesson = await db.get('SELECT * FROM lessons WHERE id = ?', [lessonId]);
    return res.json({ message: 'Lesson updated successfully', lesson: updatedLesson });
  } catch (error) {
    console.error('Update lesson error:', error);
    return res.status(500).json({ error: 'Server error updating lesson' });
  }
});

// DELETE lesson (Instructor/Admin only)
router.delete('/:courseId/lessons/:lessonId', authenticateJWT, authorizeRoles('instructor', 'admin'), async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const db = await getDb();

    // Check course ownership
    const course = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    if (req.user.role !== 'admin' && course.instructor_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized: You are not the instructor of this course' });
    }

    const lesson = await db.get('SELECT * FROM lessons WHERE id = ? AND course_id = ?', [lessonId, courseId]);
    if (!lesson) {
      return res.status(404).json({ error: 'Lesson not found in this course' });
    }

    await db.run('DELETE FROM lessons WHERE id = ?', [lessonId]);
    return res.json({ message: 'Lesson deleted successfully' });
  } catch (error) {
    console.error('Delete lesson error:', error);
    return res.status(500).json({ error: 'Server error deleting lesson' });
  }
});

export default router;
