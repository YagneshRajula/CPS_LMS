import express from 'express';
import crypto from 'crypto';
import { getDb } from '../db/db.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

// GET all reviews and rating summaries for a specific course
router.get('/:courseId/reviews', async (req, res) => {
  try {
    const { courseId } = req.params;
    const db = await getDb();

    // Check if course exists
    const course = await db.get('SELECT id FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Fetch individual reviews
    const reviews = await db.all(`
      SELECT r.id, r.rating, r.comment, r.created_at, u.name as user_name
      FROM reviews r
      JOIN users u ON r.user_id = u.id
      WHERE r.course_id = ?
      ORDER BY r.created_at DESC
    `, [courseId]);

    // Calculate distributions & stats
    const stats = await db.get(`
      SELECT 
        COUNT(id) as total_count,
        COALESCE(AVG(rating), 0) as average_rating
      FROM reviews
      WHERE course_id = ?
    `, [courseId]);

    const distributions = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    const starCounts = await db.all(`
      SELECT rating, COUNT(id) as count 
      FROM reviews 
      WHERE course_id = ? 
      GROUP BY rating
    `, [courseId]);

    for (const sc of starCounts) {
      distributions[sc.rating] = sc.count;
    }

    return res.json({
      reviews,
      summary: {
        total_reviews: stats.total_count,
        average_rating: parseFloat(parseFloat(stats.average_rating).toFixed(1)),
        rating_distribution: distributions
      }
    });
  } catch (error) {
    console.error('Fetch reviews error:', error);
    return res.status(500).json({ error: 'Server error fetching reviews' });
  }
});

// POST to add or update a course review
router.post('/:courseId/reviews', authenticateJWT, async (req, res) => {
  try {
    const { courseId } = req.params;
    const { rating, comment } = req.body;

    const numRating = parseInt(rating);
    if (isNaN(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5' });
    }

    const db = await getDb();

    // 1. Verify enrollment (must be enrolled to review)
    const enrollment = await db.get('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?', [req.user.id, courseId]);
    if (!enrollment) {
      return res.status(403).json({ error: 'You must be enrolled in the course to leave a review' });
    }

    // 2. Insert or replace (Upsert) review
    const reviewId = crypto.randomUUID();
    const existingReview = await db.get('SELECT id FROM reviews WHERE user_id = ? AND course_id = ?', [req.user.id, courseId]);

    if (existingReview) {
      // Update existing
      await db.run(`
        UPDATE reviews 
        SET rating = ?, comment = ?, created_at = datetime('now')
        WHERE user_id = ? AND course_id = ?
      `, [numRating, comment, req.user.id, courseId]);
      
      return res.json({ message: 'Review updated successfully' });
    } else {
      // Insert new
      await db.run(`
        INSERT INTO reviews (id, user_id, course_id, rating, comment)
        VALUES (?, ?, ?, ?, ?)
      `, [reviewId, req.user.id, courseId, numRating, comment]);
      
      return res.status(201).json({ message: 'Review submitted successfully' });
    }
  } catch (error) {
    console.error('Submit review error:', error);
    return res.status(500).json({ error: 'Server error submitting review' });
  }
});

export default router;
