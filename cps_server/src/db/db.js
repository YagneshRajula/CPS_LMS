import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbFilePath = path.resolve(__dirname, '../../lms_db.json');

// In-memory data store with tables represented as arrays
let data = {
  users: [],
  courses: [],
  lessons: [],
  enrollments: [],
  lesson_progress: [],
  quizzes: [],
  quiz_questions: [],
  quiz_submissions: [],
  reviews: []
};

// Load data from file synchronously on module load
function loadDb() {
  if (fs.existsSync(dbFilePath)) {
    try {
      const content = fs.readFileSync(dbFilePath, 'utf8');
      data = JSON.parse(content);
    } catch (err) {
      console.error('Error parsing JSON database file, starting fresh:', err.message);
    }
  }
}

// Save data back to file synchronously to prevent concurrency race conditions
function saveDb() {
  try {
    fs.writeFileSync(dbFilePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to write database changes to disk:', err.message);
  }
}

// Initial load
loadDb();

export async function initDb() {
  // Ensure all collections exist in case file was empty
  data.users = data.users || [];
  data.courses = data.courses || [];
  data.lessons = data.lessons || [];
  data.enrollments = data.enrollments || [];
  data.lesson_progress = data.lesson_progress || [];
  data.quizzes = data.quizzes || [];
  data.quiz_questions = data.quiz_questions || [];
  data.quiz_submissions = data.quiz_submissions || [];
  data.reviews = data.reviews || [];
  saveDb();
  console.log('Database initialized successfully (JSON file engine).');
}

// DB API matching SQLite Promise API
const dbInstance = {
  exec: async (sql) => {
    // Mimic schema setups or PRAGMA options
    if (sql.includes('DELETE FROM')) {
      // Called during seed re-run
      if (sql.includes('users')) data.users = [];
      if (sql.includes('courses')) data.courses = [];
      if (sql.includes('lessons')) data.lessons = [];
      if (sql.includes('enrollments')) data.enrollments = [];
      if (sql.includes('lesson_progress')) data.lesson_progress = [];
      if (sql.includes('quizzes')) data.quizzes = [];
      if (sql.includes('quiz_questions')) data.quiz_questions = [];
      if (sql.includes('quiz_submissions')) data.quiz_submissions = [];
      if (sql.includes('reviews')) data.reviews = [];
      saveDb();
    }
    return;
  },

  run: async (sql, params = []) => {
    const cleanSql = sql.replace(/\s+/g, ' ').trim();

    // 0. DELETE FROM table (general clear)
    if (/DELETE FROM (\w+)/i.test(cleanSql) && !cleanSql.includes('WHERE')) {
      const match = cleanSql.match(/DELETE FROM (\w+)/i);
      const table = match[1].toLowerCase();
      if (data[table]) {
        data[table] = [];
        saveDb();
        return { changes: 1 };
      }
    }

    // 1. INSERT INTO users
    if (/INSERT INTO users/i.test(cleanSql)) {
      data.users.push({
        id: params[0],
        name: params[1],
        email: params[2],
        password: params[3],
        role: params[4],
        created_at: new Date().toISOString()
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 2. INSERT INTO courses
    if (/INSERT INTO courses/i.test(cleanSql)) {
      data.courses.push({
        id: params[0],
        title: params[1],
        description: params[2],
        instructor_id: params[3],
        category: params[4],
        thumbnail: params[5],
        price: params[6],
        difficulty: params[7],
        created_at: new Date().toISOString()
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 3. UPDATE courses
    if (/UPDATE courses/i.test(cleanSql)) {
      const id = params[params.length - 1];
      const c = data.courses.find(x => x.id === id);
      if (c) {
        c.title = params[0];
        c.description = params[1];
        c.category = params[2];
        c.thumbnail = params[3];
        c.price = params[4];
        c.difficulty = params[5];
        saveDb();
        return { changes: 1 };
      }
      return { changes: 0 };
    }

    // 4. DELETE FROM courses
    if (/DELETE FROM courses WHERE id = \?/i.test(cleanSql)) {
      const id = params[0];
      data.courses = data.courses.filter(x => x.id !== id);
      data.lessons = data.lessons.filter(x => x.course_id !== id);
      data.enrollments = data.enrollments.filter(x => x.course_id !== id);
      data.reviews = data.reviews.filter(x => x.course_id !== id);
      const q = data.quizzes.find(x => x.course_id === id);
      if (q) {
        data.quiz_questions = data.quiz_questions.filter(x => x.quiz_id !== q.id);
        data.quiz_submissions = data.quiz_submissions.filter(x => x.quiz_id !== q.id);
        data.quizzes = data.quizzes.filter(x => x.id !== q.id);
      }
      saveDb();
      return { changes: 1 };
    }

    // 5. INSERT INTO lessons
    if (/INSERT INTO lessons/i.test(cleanSql)) {
      data.lessons.push({
        id: params[0],
        course_id: params[1],
        title: params[2],
        content: params[3],
        video_url: params[4],
        order_index: params[5],
        duration_mins: params[6],
        created_at: new Date().toISOString()
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 6. UPDATE lessons
    if (/UPDATE lessons/i.test(cleanSql)) {
      const id = params[params.length - 1];
      const l = data.lessons.find(x => x.id === id);
      if (l) {
        l.title = params[0];
        l.content = params[1];
        l.video_url = params[2];
        l.order_index = params[3];
        l.duration_mins = params[4];
        saveDb();
        return { changes: 1 };
      }
      return { changes: 0 };
    }

    // 7. DELETE FROM lessons
    if (/DELETE FROM lessons WHERE id = \?/i.test(cleanSql)) {
      const id = params[0];
      data.lessons = data.lessons.filter(x => x.id !== id);
      data.lesson_progress = data.lesson_progress.filter(x => x.lesson_id !== id);
      saveDb();
      return { changes: 1 };
    }

    // 8. INSERT INTO enrollments
    if (/INSERT INTO enrollments/i.test(cleanSql)) {
      data.enrollments.push({
        id: params[0],
        user_id: params[1],
        course_id: params[2],
        enrolled_at: new Date().toISOString(),
        progress_percentage: params[3] !== undefined ? params[3] : 0.0
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 9. INSERT INTO lesson_progress
    if (/INSERT INTO lesson_progress/i.test(cleanSql)) {
      data.lesson_progress.push({
        id: params[0],
        user_id: params[1],
        lesson_id: params[2],
        completed: params[3] !== undefined ? params[3] : 1,
        completed_at: new Date().toISOString()
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 10. UPDATE enrollments SET progress_percentage = ?
    if (/UPDATE enrollments SET progress_percentage = \?/i.test(cleanSql)) {
      const progress = params[0];
      const userId = params[1];
      const courseId = params[2];
      const e = data.enrollments.find(x => x.user_id === userId && x.course_id === courseId);
      if (e) {
        e.progress_percentage = progress;
        saveDb();
        return { changes: 1 };
      }
      return { changes: 0 };
    }

    // 11. INSERT INTO quizzes
    if (/INSERT INTO quizzes/i.test(cleanSql)) {
      data.quizzes.push({
        id: params[0],
        course_id: params[1],
        title: params[2],
        created_at: new Date().toISOString()
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 12. INSERT INTO quiz_questions
    if (/INSERT INTO quiz_questions/i.test(cleanSql)) {
      data.quiz_questions.push({
        id: params[0],
        quiz_id: params[1],
        question_text: params[2],
        options: params[3],
        correct_option_index: params[4]
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 13. INSERT INTO quiz_submissions
    if (/INSERT INTO quiz_submissions/i.test(cleanSql)) {
      data.quiz_submissions.push({
        id: params[0],
        user_id: params[1],
        quiz_id: params[2],
        score: params[3],
        passed: params[4],
        submitted_at: new Date().toISOString()
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 14. INSERT INTO reviews
    if (/INSERT INTO reviews/i.test(cleanSql)) {
      data.reviews.push({
        id: params[0],
        user_id: params[1],
        course_id: params[2],
        rating: params[3],
        comment: params[4],
        created_at: new Date().toISOString()
      });
      saveDb();
      return { lastID: params[0], changes: 1 };
    }

    // 15. UPDATE reviews
    if (/UPDATE reviews SET rating = \?/i.test(cleanSql)) {
      const rating = params[0];
      const comment = params[1];
      const userId = params[2];
      const courseId = params[3];
      const r = data.reviews.find(x => x.user_id === userId && x.course_id === courseId);
      if (r) {
        r.rating = rating;
        r.comment = comment;
        r.created_at = new Date().toISOString();
        saveDb();
        return { changes: 1 };
      }
      return { changes: 0 };
    }

    console.warn('⚠️ SQL Run matched nothing:', cleanSql);
    return { changes: 0 };
  },

  get: async (sql, params = []) => {
    const cleanSql = sql.replace(/\s+/g, ' ').trim();

    // 1. SELECT * FROM users WHERE email = ?
    if (/SELECT \* FROM users WHERE email = \?/i.test(cleanSql)) {
      return data.users.find(u => u.email === params[0]);
    }

    // 2. SELECT id, name, email, role, created_at FROM users WHERE id = ?
    if (/SELECT id, name, email, role, created_at FROM users WHERE id = \?/i.test(cleanSql)) {
      const u = data.users.find(x => x.id === params[0]);
      return u ? { id: u.id, name: u.name, email: u.email, role: u.role, created_at: u.created_at } : undefined;
    }

    // 3. SELECT c.*, u.name AS instructor_name FROM courses c LEFT JOIN users u ON c.instructor_id = u.id WHERE c.id = ?
    if (/SELECT c\.\*, u\.name AS instructor_name FROM courses c/i.test(cleanSql) && cleanSql.includes('WHERE c.id = ?')) {
      const c = data.courses.find(x => x.id === params[0]);
      if (!c) return undefined;
      const u = data.users.find(x => x.id === c.instructor_id);
      return {
        ...c,
        instructor_name: u ? u.name : 'Unknown'
      };
    }

    // 4. SELECT * FROM courses WHERE id = ? (or SELECT id FROM courses WHERE id = ?)
    if (/SELECT .* FROM courses WHERE id = \?/i.test(cleanSql)) {
      return data.courses.find(c => c.id === params[0]);
    }

    // 5. SELECT id, title FROM quizzes WHERE course_id = ?
    if (/SELECT id, title FROM quizzes WHERE course_id = \?/i.test(cleanSql)) {
      return data.quizzes.find(q => q.course_id === params[0]);
    }

    // 6. SELECT * FROM quizzes WHERE course_id = ?
    if (/SELECT \* FROM quizzes WHERE course_id = \?/i.test(cleanSql)) {
      return data.quizzes.find(q => q.course_id === params[0]);
    }

    // 7. SELECT * FROM quizzes WHERE id = ? AND course_id = ?
    if (/SELECT \* FROM quizzes WHERE id = \? AND course_id = \?/i.test(cleanSql)) {
      return data.quizzes.find(q => q.id === params[0] && q.course_id === params[1]);
    }

    // 8. SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?
    if (/SELECT \* FROM enrollments WHERE user_id = \? AND course_id = \?/i.test(cleanSql)) {
      return data.enrollments.find(e => e.user_id === params[0] && e.course_id === params[1]);
    }

    // 9. SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?
    if (/SELECT \* FROM lesson_progress WHERE user_id = \? AND lesson_id = \?/i.test(cleanSql)) {
      return data.lesson_progress.find(lp => lp.user_id === params[0] && lp.lesson_id === params[1]);
    }

    // 10. SELECT * FROM lessons WHERE id = ? AND course_id = ?
    if (/SELECT \* FROM lessons WHERE id = \? AND course_id = \?/i.test(cleanSql)) {
      return data.lessons.find(l => l.id === params[0] && l.course_id === params[1]);
    }

    // 11. SELECT COUNT(*) as count FROM lessons WHERE course_id = ?
    if (/SELECT COUNT\(\*\) as count FROM lessons WHERE course_id = \?/i.test(cleanSql)) {
      return { count: data.lessons.filter(l => l.course_id === params[0]).length };
    }

    // 12. SELECT COUNT(*) as count FROM lesson_progress WHERE user_id = ? AND lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)
    if (/SELECT COUNT\(\*\) as count FROM lesson_progress WHERE user_id = \? AND lesson_id IN/i.test(cleanSql)) {
      const userId = params[0];
      const courseId = params[1];
      const cLessons = data.lessons.filter(l => l.course_id === courseId).map(l => l.id);
      const count = data.lesson_progress.filter(lp => lp.user_id === userId && cLessons.includes(lp.lesson_id)).length;
      return { count };
    }

    // 13. SELECT id FROM reviews WHERE user_id = ? AND course_id = ?
    if (/SELECT id FROM reviews WHERE user_id = \? AND course_id = \?/i.test(cleanSql)) {
      return data.reviews.find(r => r.user_id === params[0] && r.course_id === params[1]);
    }

    // 14. SELECT COUNT(id) as total_count, COALESCE(AVG(rating), 0) as average_rating FROM reviews WHERE course_id = ?
    // OR SELECT COUNT(id) as total_count, AVG(rating) as average_rating FROM reviews WHERE course_id = ?
    if (/SELECT COUNT\(id\) as total_count/i.test(cleanSql) && cleanSql.includes('reviews')) {
      const courseId = params[0];
      const courseRevs = data.reviews.filter(r => r.course_id === courseId);
      const avg = courseRevs.length ? courseRevs.reduce((sum, r) => sum + r.rating, 0) / courseRevs.length : 0;
      return { total_count: courseRevs.length, average_rating: avg };
    }

    // 15. Student Stats counts:
    if (/SELECT COUNT\(\*\) as count FROM enrollments WHERE user_id = \?/i.test(cleanSql)) {
      return { count: data.enrollments.filter(e => e.user_id === params[0]).length };
    }
    if (/SELECT COUNT\(\*\) as count FROM enrollments WHERE user_id = \? AND progress_percentage = 100\.0/i.test(cleanSql)) {
      return { count: data.enrollments.filter(e => e.user_id === params[0] && e.progress_percentage === 100.0).length };
    }
    if (/SELECT AVG\(progress_percentage\) as avg FROM enrollments WHERE user_id = \?/i.test(cleanSql)) {
      const userEnrs = data.enrollments.filter(e => e.user_id === params[0]);
      const avg = userEnrs.length ? userEnrs.reduce((sum, e) => sum + e.progress_percentage, 0) / userEnrs.length : 0;
      return { avg };
    }
    if (/SELECT COUNT\(DISTINCT quiz_id\) as count, AVG\(score\) as avg_score FROM quiz_submissions WHERE user_id = \?/i.test(cleanSql)) {
      const subs = data.quiz_submissions.filter(qs => qs.user_id === params[0]);
      const distinctQuizzes = new Set(subs.map(s => s.quiz_id));
      const avg = subs.length ? subs.reduce((sum, s) => sum + s.score, 0) / subs.length : 0;
      return { count: distinctQuizzes.size, avg_score: avg };
    }

    // 16. Instructor Dashboard Summary counts:
    if (/SELECT COUNT\(\*\) as count FROM courses WHERE instructor_id = \?/i.test(cleanSql)) {
      return { count: data.courses.filter(c => c.instructor_id === params[0]).length };
    }
    if (/SELECT COUNT\(e\.id\) as count FROM enrollments e JOIN courses c ON e.course_id = c.id WHERE c.instructor_id = \?/i.test(cleanSql)) {
      const instCourseIds = data.courses.filter(c => c.instructor_id === params[0]).map(c => c.id);
      return { count: data.enrollments.filter(e => instCourseIds.includes(e.course_id)).length };
    }
    if (/SELECT SUM\(c\.price\) as sum FROM enrollments e JOIN courses c ON e.course_id = c.id WHERE c.instructor_id = \?/i.test(cleanSql)) {
      const instCourseIds = data.courses.filter(c => c.instructor_id === params[0]).map(c => c.id);
      const sum = data.enrollments
        .filter(e => instCourseIds.includes(e.course_id))
        .reduce((total, e) => {
          const c = data.courses.find(x => x.id === e.course_id);
          return total + (c ? c.price : 0);
        }, 0);
      return { sum };
    }
    if (/SELECT COUNT\(r\.id\) as count, AVG\(r\.rating\) as avg FROM reviews r JOIN courses c ON r.course_id = c.id WHERE c.instructor_id = \?/i.test(cleanSql)) {
      const instCourseIds = data.courses.filter(c => c.instructor_id === params[0]).map(c => c.id);
      const courseRevs = data.reviews.filter(r => instCourseIds.includes(r.course_id));
      const avg = courseRevs.length ? courseRevs.reduce((sum, r) => sum + r.rating, 0) / courseRevs.length : 0;
      return { count: courseRevs.length, avg };
    }

    // 17. Admin Stats counts:
    if (/SELECT COUNT\(\*\) as count FROM users$/i.test(cleanSql)) {
      return { count: data.users.length };
    }
    if (/SELECT COUNT\(\*\) as count FROM users WHERE role = 'student'/i.test(cleanSql)) {
      return { count: data.users.filter(u => u.role === 'student').length };
    }
    if (/SELECT COUNT\(\*\) as count FROM users WHERE role = 'instructor'/i.test(cleanSql)) {
      return { count: data.users.filter(u => u.role === 'instructor').length };
    }
    if (/SELECT COUNT\(\*\) as count FROM courses$/i.test(cleanSql)) {
      return { count: data.courses.length };
    }
    if (/SELECT COUNT\(\*\) as count FROM enrollments$/i.test(cleanSql)) {
      return { count: data.enrollments.length };
    }
    if (/SELECT SUM\(c\.price\) as sum FROM enrollments e JOIN courses c ON e.course_id = c.id$/i.test(cleanSql)) {
      const sum = data.enrollments.reduce((total, e) => {
        const c = data.courses.find(x => x.id === e.course_id);
        return total + (c ? c.price : 0);
      }, 0);
      return { sum };
    }

    console.warn('⚠️ SQL Get matched nothing:', cleanSql);
    return undefined;
  },

  all: async (sql, params = []) => {
    const cleanSql = sql.replace(/\s+/g, ' ').trim();

    // 1. SELECT c.*, u.name AS instructor_name, COALESCE(avg_rating.avg, 0) AS average_rating...
    if (/SELECT c\.\*, u\.name AS instructor_name/i.test(cleanSql) && cleanSql.includes('FROM courses c')) {
      let filtered = [...data.courses];
      let pIdx = 0;

      // Extract parameter values based on conditional filters
      if (cleanSql.includes('c.category = ?')) {
        const cat = params[pIdx++];
        filtered = filtered.filter(x => x.category === cat);
      }
      if (cleanSql.includes('c.difficulty = ?')) {
        const diff = params[pIdx++];
        filtered = filtered.filter(x => x.difficulty === diff);
      }
      if (cleanSql.includes('c.title LIKE ? OR c.description LIKE ?')) {
        const term = params[pIdx++].replace(/%/g, '').toLowerCase();
        pIdx++; // skip duplicate search param
        filtered = filtered.filter(x => x.title.toLowerCase().includes(term) || x.description.toLowerCase().includes(term));
      }

      // Map joined data
      const results = filtered.map(c => {
        const u = data.users.find(x => x.id === c.instructor_id);
        const revs = data.reviews.filter(r => r.course_id === c.id);
        const enrs = data.enrollments.filter(e => e.course_id === c.id);
        const avg = revs.length ? revs.reduce((sum, r) => sum + r.rating, 0) / revs.length : 0;

        return {
          ...c,
          instructor_name: u ? u.name : 'Unknown',
          average_rating: avg,
          review_count: revs.length,
          enrollment_count: enrs.length
        };
      });

      // Sort by creation date
      return results.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    // 2. SELECT * FROM lessons WHERE course_id = ? ORDER BY order_index ASC
    if (/SELECT \* FROM lessons WHERE course_id = \? ORDER BY order_index ASC/i.test(cleanSql)) {
      return data.lessons
        .filter(l => l.course_id === params[0])
        .sort((a, b) => a.order_index - b.order_index);
    }

    // 3. SELECT lesson_id FROM lesson_progress WHERE user_id = ? AND lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)
    if (/SELECT lesson_id FROM lesson_progress WHERE user_id = \? AND lesson_id IN/i.test(cleanSql)) {
      const userId = params[0];
      const courseId = params[1];
      const cLessons = data.lessons.filter(l => l.course_id === courseId).map(l => l.id);
      return data.lesson_progress
        .filter(lp => lp.user_id === userId && cLessons.includes(lp.lesson_id))
        .map(lp => ({ lesson_id: lp.lesson_id }));
    }

    // 4. SELECT e.enrolled_at, e.progress_percentage, c.id AS course_id, c.title, c.description, c.category, c.thumbnail, c.difficulty, u.name AS instructor_name FROM enrollments e JOIN courses c ON e.course_id = c.id JOIN users u ON c.instructor_id = u.id WHERE e.user_id = ? ORDER BY e.enrolled_at DESC
    if (/SELECT e\.enrolled_at, e\.progress_percentage, c\.id AS course_id/i.test(cleanSql) && cleanSql.includes('WHERE e.user_id = ?')) {
      const userId = params[0];
      const userEnrs = data.enrollments.filter(e => e.user_id === userId);
      const results = userEnrs.map(e => {
        const c = data.courses.find(x => x.id === e.course_id);
        const u = c ? data.users.find(x => x.id === c.instructor_id) : null;
        return {
          enrolled_at: e.enrolled_at,
          progress_percentage: e.progress_percentage,
          course_id: e.course_id,
          title: c ? c.title : '',
          description: c ? c.description : '',
          category: c ? c.category : '',
          thumbnail: c ? c.thumbnail : '',
          difficulty: c ? c.difficulty : 'beginner',
          instructor_name: u ? u.name : 'Unknown'
        };
      });
      return results.sort((a, b) => new Date(b.enrolled_at) - new Date(a.enrolled_at));
    }

    // 5. SELECT * FROM quiz_questions WHERE quiz_id = ?
    if (/SELECT \* FROM quiz_questions WHERE quiz_id = \?/i.test(cleanSql)) {
      return data.quiz_questions.filter(qq => qq.quiz_id === params[0]);
    }

    // 6. SELECT id, question_text, options, correct_option_index FROM quiz_questions WHERE quiz_id = ?
    if (/SELECT id, question_text, options, correct_option_index FROM quiz_questions WHERE quiz_id = \?/i.test(cleanSql)) {
      return data.quiz_questions.filter(qq => qq.quiz_id === params[0]);
    }

    // 7. SELECT id, score, passed, submitted_at FROM quiz_submissions WHERE user_id = ? AND quiz_id = ? ORDER BY submitted_at DESC
    if (/SELECT id, score, passed, submitted_at FROM quiz_submissions/i.test(cleanSql)) {
      const userId = params[0];
      const quizId = params[1];
      return data.quiz_submissions
        .filter(qs => qs.user_id === userId && qs.quiz_id === quizId)
        .sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at));
    }

    // 8. SELECT r.id, r.rating, r.comment, r.created_at, u.name as user_name FROM reviews r JOIN users u ON r.user_id = u.id WHERE r.course_id = ? ORDER BY r.created_at DESC
    if (/SELECT r\.id, r\.rating, r\.comment, r\.created_at, u\.name as user_name FROM reviews r/i.test(cleanSql)) {
      const courseId = params[0];
      const courseRevs = data.reviews.filter(r => r.course_id === courseId);
      const results = courseRevs.map(r => {
        const u = data.users.find(x => x.id === r.user_id);
        return {
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          created_at: r.created_at || new Date().toISOString(),
          user_name: u ? u.name : 'Anonymous'
        };
      });
      return results.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    // 9. SELECT rating, COUNT(id) as count FROM reviews WHERE course_id = ? GROUP BY rating
    if (/SELECT rating, COUNT\(id\) as count FROM reviews/i.test(cleanSql)) {
      const courseId = params[0];
      const counts = {};
      data.reviews.filter(r => r.course_id === courseId).forEach(r => {
        counts[r.rating] = (counts[r.rating] || 0) + 1;
      });
      return Object.keys(counts).map(r => ({
        rating: parseInt(r),
        count: counts[r]
      }));
    }

    // 10. Student recent courses limit 5:
    if (/SELECT e\.progress_percentage, e\.enrolled_at, c\.id as course_id, c\.title, c\.thumbnail, c\.category, u\.name as instructor_name FROM enrollments e/i.test(cleanSql)) {
      const userId = params[0];
      return data.enrollments
        .filter(e => e.user_id === userId)
        .map(e => {
          const c = data.courses.find(x => x.id === e.course_id);
          const u = c ? data.users.find(x => x.id === c.instructor_id) : null;
          return {
            progress_percentage: e.progress_percentage,
            enrolled_at: e.enrolled_at,
            course_id: e.course_id,
            title: c ? c.title : '',
            thumbnail: c ? c.thumbnail : '',
            category: c ? c.category : '',
            instructor_name: u ? u.name : 'Unknown'
          };
        })
        .sort((a, b) => new Date(b.enrolled_at) - new Date(a.enrolled_at))
        .slice(0, 5);
    }

    // 11. Instructor courses list:
    if (/SELECT c\.id, c\.title, c\.price, c\.category, c\.difficulty, COUNT\(e\.id\) as students_count, COALESCE\(avg_rev\.avg, 0\) as average_rating FROM courses c/i.test(cleanSql)) {
      const userId = params[0];
      return data.courses
        .filter(c => c.instructor_id === userId)
        .map(c => {
          const students = data.enrollments.filter(e => e.course_id === c.id);
          const revs = data.reviews.filter(r => r.course_id === c.id);
          const avg = revs.length ? revs.reduce((sum, r) => sum + r.rating, 0) / revs.length : 0;
          return {
            id: c.id,
            title: c.title,
            price: c.price,
            category: c.category,
            difficulty: c.difficulty,
            students_count: students.length,
            average_rating: avg
          };
        });
    }

    console.warn('⚠️ SQL All matched nothing:', cleanSql);
    return [];
  }
};

export async function getDb() {
  return dbInstance;
}
