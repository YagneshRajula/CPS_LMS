import express from 'express';
import crypto from 'crypto';
import { getDb } from '../db/db.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

// GET quiz and its questions for a course (Hides correct answers from students)
router.get('/:courseId/quizzes', authenticateJWT, async (req, res) => {
  try {
    const { courseId } = req.params;
    const db = await getDb();

    // Check if course exists
    const course = await db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Check if user is enrolled or instructor/admin
    const enrollment = await db.get('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?', [req.user.id, courseId]);
    const isInstructor = course.instructor_id === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!enrollment && !isInstructor && !isAdmin) {
      return res.status(403).json({ error: 'Access denied: You must be enrolled in this course to access quizzes' });
    }

    const quiz = await db.get('SELECT * FROM quizzes WHERE course_id = ?', [courseId]);
    if (!quiz) {
      return res.json({ quiz: null }); // No quiz created for this course yet
    }

    // Fetch quiz questions
    const questions = await db.all('SELECT * FROM quiz_questions WHERE quiz_id = ?', [quiz.id]);

    // Parse options JSON and format output based on role (hide answers for students)
    const formattedQuestions = questions.map(q => {
      const optionsArray = JSON.parse(q.options);
      const qData = {
        id: q.id,
        quiz_id: q.quiz_id,
        question_text: q.question_text,
        options: optionsArray
      };
      
      // Only include answers for instructors or admins
      if (isInstructor || isAdmin) {
        qData.correct_option_index = q.correct_option_index;
      }
      return qData;
    });

    return res.json({
      quiz: {
        id: quiz.id,
        course_id: quiz.course_id,
        title: quiz.title,
        created_at: quiz.created_at,
        questions: formattedQuestions
      }
    });
  } catch (error) {
    console.error('Fetch quiz error:', error);
    return res.status(500).json({ error: 'Server error fetching quiz details' });
  }
});

// POST to submit quiz answers and get graded
router.post('/:courseId/quizzes/:quizId/submit', authenticateJWT, async (req, res) => {
  try {
    const { courseId, quizId } = req.params;
    const { answers } = req.body; // Expects object format: { "question_uuid_1": 0, "question_uuid_2": 2 }

    if (!answers || typeof answers !== 'object') {
      return res.status(400).json({ error: 'Submitting answers requires an object matching question IDs to selected option indexes' });
    }

    const db = await getDb();

    // Verify course & quiz exist
    const quiz = await db.get('SELECT * FROM quizzes WHERE id = ? AND course_id = ?', [quizId, courseId]);
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found in this course' });
    }

    // Verify student enrollment
    const enrollment = await db.get('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?', [req.user.id, courseId]);
    if (!enrollment) {
      return res.status(403).json({ error: 'You must be enrolled in the course to submit quiz answers' });
    }

    // Fetch correct options from DB
    const questions = await db.all('SELECT id, question_text, options, correct_option_index FROM quiz_questions WHERE quiz_id = ?', [quizId]);
    
    if (questions.length === 0) {
      return res.status(400).json({ error: 'This quiz has no questions' });
    }

    let correctCount = 0;
    const feedback = [];

    for (const q of questions) {
      const studentAnswer = answers[q.id];
      const correctIndex = q.correct_option_index;
      const isCorrect = studentAnswer !== undefined && parseInt(studentAnswer) === correctIndex;

      if (isCorrect) {
        correctCount++;
      }

      feedback.push({
        question_id: q.id,
        question_text: q.question_text,
        options: JSON.parse(q.options),
        selected_index: studentAnswer !== undefined ? parseInt(studentAnswer) : null,
        correct_index: correctIndex,
        is_correct: isCorrect
      });
    }

    const score = parseFloat(((correctCount / questions.length) * 100).toFixed(1));
    const passed = score >= 70.0 ? 1 : 0; // 70% passing threshold

    // Save submission
    const submissionId = crypto.randomUUID();
    await db.run(`
      INSERT INTO quiz_submissions (id, user_id, quiz_id, score, passed)
      VALUES (?, ?, ?, ?, ?)
    `, [submissionId, req.user.id, quizId, score, passed]);

    return res.status(201).json({
      message: 'Quiz submitted and graded successfully',
      result: {
        submission_id: submissionId,
        score,
        passed: passed === 1,
        total_questions: questions.length,
        correct_answers: correctCount,
        feedback
      }
    });
  } catch (error) {
    console.error('Quiz submission error:', error);
    return res.status(500).json({ error: 'Server error grading quiz submission' });
  }
});

// GET past quiz submissions for authenticated user
router.get('/:courseId/quizzes/:quizId/submissions', authenticateJWT, async (req, res) => {
  try {
    const { quizId } = req.params;
    const db = await getDb();

    const submissions = await db.all(`
      SELECT id, score, passed, submitted_at 
      FROM quiz_submissions 
      WHERE user_id = ? AND quiz_id = ?
      ORDER BY submitted_at DESC
    `, [req.user.id, quizId]);

    return res.json({
      submissions: submissions.map(s => ({
        ...s,
        passed: s.passed === 1
      }))
    });
  } catch (error) {
    console.error('Fetch quiz submissions error:', error);
    return res.status(500).json({ error: 'Server error fetching submissions' });
  }
});

export default router;
