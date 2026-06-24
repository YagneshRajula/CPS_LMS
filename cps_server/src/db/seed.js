import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getDb, initDb } from './db.js';

async function seed() {
  console.log('Starting database seeding...');
  
  // Make sure tables exist
  await initDb();
  
  const db = await getDb();
  
  // Disable foreign keys temporarily to clear data cleanly
  await db.run('PRAGMA foreign_keys = OFF;');
  await db.run('DELETE FROM users;');
  await db.run('DELETE FROM courses;');
  await db.run('DELETE FROM lessons;');
  await db.run('DELETE FROM enrollments;');
  await db.run('DELETE FROM lesson_progress;');
  await db.run('DELETE FROM quizzes;');
  await db.run('DELETE FROM quiz_questions;');
  await db.run('DELETE FROM quiz_submissions;');
  await db.run('DELETE FROM reviews;');
  await db.run('PRAGMA foreign_keys = ON;');
  
  console.log('Existing data cleared.');

  // Create Users
  const passwordHash = bcrypt.hashSync('password123', 10);
  
  const users = [
    { id: crypto.randomUUID(), name: 'Jane Doe (Instructor)', email: 'jane@lms.com', password: passwordHash, role: 'instructor' },
    { id: crypto.randomUUID(), name: 'John Smith (Instructor)', email: 'john@lms.com', password: passwordHash, role: 'instructor' },
    { id: crypto.randomUUID(), name: 'Alice Cooper', email: 'alice@lms.com', password: passwordHash, role: 'student' },
    { id: crypto.randomUUID(), name: 'Bob Dylan', email: 'bob@lms.com', password: passwordHash, role: 'student' },
    { id: crypto.randomUUID(), name: 'Admin User', email: 'admin@lms.com', password: passwordHash, role: 'admin' },
  ];

  for (const u of users) {
    await db.run(
      'INSERT INTO users (id, name, email, password, role) VALUES (?, ?, ?, ?, ?)',
      [u.id, u.name, u.email, u.password, u.role]
    );
  }
  console.log('Seeded users.');

  const jane = users.find(u => u.email === 'jane@lms.com');
  const john = users.find(u => u.email === 'john@lms.com');
  const alice = users.find(u => u.email === 'alice@lms.com');
  const bob = users.find(u => u.email === 'bob@lms.com');

  // Create Courses
  const courses = [
    {
      id: crypto.randomUUID(),
      title: 'Complete Web Development Bootcamp',
      description: 'Learn HTML, CSS, JavaScript, React, and build beautiful fully functional web applications from scratch.',
      instructor_id: jane.id,
      category: 'Web Development',
      thumbnail: 'https://images.unsplash.com/photo-1587620962725-abab7fe55159?auto=format&fit=crop&w=800&q=80',
      price: 49.99,
      difficulty: 'beginner'
    },
    {
      id: crypto.randomUUID(),
      title: 'UX/UI Design Essentials',
      description: 'Master Figma, create interactive prototypes, and design responsive user interfaces following UI/UX best practices.',
      instructor_id: jane.id,
      category: 'Design',
      thumbnail: 'https://images.unsplash.com/photo-1561070791-26c113006238?auto=format&fit=crop&w=800&q=80',
      price: 0.00,
      difficulty: 'intermediate'
    },
    {
      id: crypto.randomUUID(),
      title: 'Python for Data Science & ML',
      description: 'Go from zero to hero in Python, data analysis using Pandas/NumPy, statistics, and building machine learning models.',
      instructor_id: john.id,
      category: 'Data Science',
      thumbnail: 'https://images.unsplash.com/photo-1515879218367-8466d910aaa4?auto=format&fit=crop&w=800&q=80',
      price: 89.99,
      difficulty: 'advanced'
    }
  ];

  for (const c of courses) {
    await db.run(
      'INSERT INTO courses (id, title, description, instructor_id, category, thumbnail, price, difficulty) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [c.id, c.title, c.description, c.instructor_id, c.category, c.thumbnail, c.price, c.difficulty]
    );
  }
  console.log('Seeded courses.');

  // Create Lessons
  const webDevCourse = courses[0];
  const designCourse = courses[1];
  const pythonCourse = courses[2];

  const lessons = [
    // Web Dev Lessons
    { id: crypto.randomUUID(), course_id: webDevCourse.id, title: 'Introduction to HTML & CSS', content: '# HTML & CSS Basics\n\nHTML provides structure, CSS provides styling. Let us build our first page!', video_url: 'https://www.youtube.com/embed/Dp6lbcAD9gw', order_index: 1, duration_mins: 15 },
    { id: crypto.randomUUID(), course_id: webDevCourse.id, title: 'CSS Flexbox and Grid Layouts', content: '# Advanced Layouts\n\nMaster Flexbox axis alignment and Grid layout structures.', video_url: 'https://www.youtube.com/embed/3YW-J0S1NPM', order_index: 2, duration_mins: 25 },
    { id: crypto.randomUUID(), course_id: webDevCourse.id, title: 'Introduction to JavaScript', content: '# JavaScript Basics\n\nVariables, functions, loops, DOM manipulation.', video_url: 'https://www.youtube.com/embed/W6NZfCO5SIk', order_index: 3, duration_mins: 30 },
    { id: crypto.randomUUID(), course_id: webDevCourse.id, title: 'Dynamic Web Apps with React', content: '# React Hooks & Components\n\nExplore functional components, JSX, props, and states.', video_url: 'https://www.youtube.com/embed/Ke90Tje7VS0', order_index: 4, duration_mins: 45 },

    // Design Lessons
    { id: crypto.randomUUID(), course_id: designCourse.id, title: 'Principles of Modern UI Design', content: '# UI Design Fundamentals\n\nLearn layout grids, visual hierarchy, typography rules, and color palettes.', video_url: 'https://www.youtube.com/embed/c9Wg6A_L_D8', order_index: 1, duration_mins: 20 },
    { id: crypto.randomUUID(), course_id: designCourse.id, title: 'Designing Layouts in Figma', content: '# Designing in Figma\n\nUse components, variants, auto-layout, and styles.', video_url: 'https://www.youtube.com/embed/jwCmIBJ8jA4', order_index: 2, duration_mins: 35 },
    { id: crypto.randomUUID(), course_id: designCourse.id, title: 'User Testing and Prototyping', content: '# Prototyping & Testing\n\nSet up smart animate transitions and run user usability tests.', video_url: 'https://www.youtube.com/embed/1v0oP9Y8h_0', order_index: 3, duration_mins: 25 },

    // Python Lessons
    { id: crypto.randomUUID(), course_id: pythonCourse.id, title: 'Python Basics & Setup', content: '# Python Syntax\n\nGetting started with strings, integers, arrays, and standard libraries.', video_url: 'https://www.youtube.com/embed/rfscVS0vtbw', order_index: 1, duration_mins: 15 },
    { id: crypto.randomUUID(), course_id: pythonCourse.id, title: 'Data Manipulation with Pandas & NumPy', content: '# Dataframes & Arrays\n\nIndexing, filtering, aggregation, and sorting data.', video_url: 'https://www.youtube.com/embed/gpColJDGW3c', order_index: 2, duration_mins: 40 },
    { id: crypto.randomUUID(), course_id: pythonCourse.id, title: 'Data Visualization with Matplotlib', content: '# Plots & Charts\n\nDraw line plots, scatter plots, bar charts, and histograms.', video_url: 'https://www.youtube.com/embed/OZOOLe20ap4', order_index: 3, duration_mins: 30 },
    { id: crypto.randomUUID(), course_id: pythonCourse.id, title: 'Intro to Machine Learning with Scikit-Learn', content: '# Supervised Models\n\nTrain linear regressions, decision trees, and evaluate model performance.', video_url: 'https://www.youtube.com/embed/M9Itm95JzL0', order_index: 4, duration_mins: 60 },
  ];

  for (const l of lessons) {
    await db.run(
      'INSERT INTO lessons (id, course_id, title, content, video_url, order_index, duration_mins) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [l.id, l.course_id, l.title, l.content, l.video_url, l.order_index, l.duration_mins]
    );
  }
  console.log('Seeded lessons.');

  // Create Quizzes
  const webDevQuizId = crypto.randomUUID();
  await db.run(
    'INSERT INTO quizzes (id, course_id, title) VALUES (?, ?, ?)',
    [webDevQuizId, webDevCourse.id, 'Web Development Basics Quiz']
  );

  const webDevQuestions = [
    {
      id: crypto.randomUUID(),
      quiz_id: webDevQuizId,
      question_text: 'What does HTML stand for?',
      options: JSON.stringify(['Hyper Text Markup Language', 'High Text Markdown Language', 'Hyperlink Text Markup Language', 'Home Tool Markup Language']),
      correct_option_index: 0
    },
    {
      id: crypto.randomUUID(),
      quiz_id: webDevQuizId,
      question_text: 'Which CSS property controls the alignment of items along the main axis in Flexbox?',
      options: JSON.stringify(['align-items', 'justify-content', 'align-content', 'flex-direction']),
      correct_option_index: 1
    },
    {
      id: crypto.randomUUID(),
      quiz_id: webDevQuizId,
      question_text: 'Which React hook is used to perform side effects in functional components?',
      options: JSON.stringify(['useState', 'useContext', 'useEffect', 'useMemo']),
      correct_option_index: 2
    }
  ];

  for (const q of webDevQuestions) {
    await db.run(
      'INSERT INTO quiz_questions (id, quiz_id, question_text, options, correct_option_index) VALUES (?, ?, ?, ?, ?)',
      [q.id, q.quiz_id, q.question_text, q.options, q.correct_option_index]
    );
  }

  const pythonQuizId = crypto.randomUUID();
  await db.run(
    'INSERT INTO quizzes (id, course_id, title) VALUES (?, ?, ?)',
    [pythonQuizId, pythonCourse.id, 'Data Science Concepts Quiz']
  );

  const pythonQuestions = [
    {
      id: crypto.randomUUID(),
      quiz_id: pythonQuizId,
      question_text: 'Which library is primarily used for data manipulation and analysis in Python?',
      options: JSON.stringify(['Matplotlib', 'Pandas', 'Scikit-Learn', 'TensorFlow']),
      correct_option_index: 1
    },
    {
      id: crypto.randomUUID(),
      quiz_id: pythonQuizId,
      question_text: 'What type of machine learning uses labeled data for training?',
      options: JSON.stringify(['Unsupervised Learning', 'Supervised Learning', 'Reinforcement Learning', 'Semi-supervised Learning']),
      correct_option_index: 1
    }
  ];

  for (const q of pythonQuestions) {
    await db.run(
      'INSERT INTO quiz_questions (id, quiz_id, question_text, options, correct_option_index) VALUES (?, ?, ?, ?, ?)',
      [q.id, q.quiz_id, q.question_text, q.options, q.correct_option_index]
    );
  }
  console.log('Seeded quizzes & questions.');

  // Create Reviews
  const reviews = [
    { id: crypto.randomUUID(), user_id: alice.id, course_id: webDevCourse.id, rating: 5, comment: 'Absolutely fantastic bootcamp! Explained React hooks so clearly.' },
    { id: crypto.randomUUID(), user_id: bob.id, course_id: webDevCourse.id, rating: 4, comment: 'Great introduction. Flexbox tutorials were extremely helpful.' },
    { id: crypto.randomUUID(), user_id: bob.id, course_id: pythonCourse.id, rating: 5, comment: 'Loved the pandas and machine learning lessons. Clear explanations.' }
  ];

  for (const r of reviews) {
    await db.run(
      'INSERT INTO reviews (id, user_id, course_id, rating, comment) VALUES (?, ?, ?, ?, ?)',
      [r.id, r.user_id, r.course_id, r.rating, r.comment]
    );
  }
  console.log('Seeded reviews.');

  // Auto-Enroll Alice in Web Dev Course
  const enrollmentId = crypto.randomUUID();
  await db.run(
    'INSERT INTO enrollments (id, user_id, course_id, progress_percentage) VALUES (?, ?, ?, ?)',
    [enrollmentId, alice.id, webDevCourse.id, 25.0]
  );
  
  // Set first lesson as completed for Alice
  const firstWebDevLesson = lessons.find(l => l.course_id === webDevCourse.id && l.order_index === 1);
  await db.run(
    'INSERT INTO lesson_progress (id, user_id, lesson_id, completed) VALUES (?, ?, ?, 1)',
    [crypto.randomUUID(), alice.id, firstWebDevLesson.id]
  );
  console.log('Seeded initial enrollments & student progress.');

  console.log('Database seeding finished successfully!');
}

seed().catch(err => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
