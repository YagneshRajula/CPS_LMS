import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 5000;
const BASE_URL = `http://localhost:${PORT}/api`;

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runTests() {
  console.log('🚀 Starting Integration Tests...');
  
  // 1. Start Server Process
  const server = spawn('node', ['src/index.js'], {
    cwd: __dirname,
    stdio: 'inherit' // lets us see server logs directly in the output
  });

  // Handle server process unexpected exit
  let serverExitPromise = new Promise((_, reject) => {
    server.on('error', (err) => reject(new Error(`Server failed to start: ${err.message}`)));
    server.on('exit', (code) => {
      if (code !== 0 && code !== null) {
        reject(new Error(`Server exited unexpectedly with code ${code}`));
      }
    });
  });

  // Give server 3 seconds to boot and initialize database
  await wait(3000);

  let testPassed = false;
  
  try {
    console.log('\n--- 🩺 Health Check ---');
    const healthRes = await fetch(`http://localhost:${PORT}/health`);
    const health = await healthRes.json();
    console.log('Health Check Status:', healthRes.status, health);
    if (health.status !== 'ok') throw new Error('Health check failed');

    // Store tokens
    let studentToken = '';
    let instructorToken = '';
    let courses = [];
    let webDevCourse = null;
    let webDevLesson1 = null;
    let webDevQuiz = null;

    console.log('\n--- 🔑 Auth: Register Student ---');
    const email = `test_student_${Date.now()}@lms.com`;
    const regRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Student',
        email: email,
        password: 'password123',
        role: 'student'
      })
    });
    const regData = await regRes.json();
    console.log('Register Res:', regRes.status, regData.message || regData.error);
    if (regRes.status !== 201) throw new Error('Student registration failed');

    console.log('\n--- 🔑 Auth: Login Student ---');
    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email,
        password: 'password123'
      })
    });
    const loginData = await loginRes.json();
    console.log('Login Res:', loginRes.status, loginData.message || loginData.error);
    if (loginRes.status !== 200) throw new Error('Student login failed');
    studentToken = loginData.token;

    console.log('\n--- 📚 Courses: Fetch All ---');
    const coursesRes = await fetch(`${BASE_URL}/courses`);
    const coursesData = await coursesRes.json();
    courses = coursesData.courses;
    console.log(`Fetched ${courses.length} courses.`);
    if (coursesRes.status !== 200 || courses.length === 0) throw new Error('Fetch courses failed');

    // Find the Web Dev course
    webDevCourse = courses.find(c => c.title.includes('Web Development'));
    console.log('Selected Course:', webDevCourse.title, `(ID: ${webDevCourse.id})`);

    console.log('\n--- 📝 Courses: Get Course Details (Public) ---');
    const detailRes = await fetch(`${BASE_URL}/courses/${webDevCourse.id}`);
    const detailData = await detailRes.json();
    console.log('Course Details:', detailRes.status, `Lessons Count: ${detailData.lessons.length}`);
    if (detailRes.status !== 200) throw new Error('Fetch course details failed');
    webDevLesson1 = detailData.lessons[0];
    
    console.log('\n--- 🎓 Enrollments: Enroll in Course ---');
    const enrollRes = await fetch(`${BASE_URL}/enrollments/${webDevCourse.id}/enroll`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${studentToken}` }
    });
    const enrollData = await enrollRes.json();
    console.log('Enroll Res:', enrollRes.status, enrollData.message || enrollData.error);
    if (enrollRes.status !== 201) throw new Error('Enrollment failed');

    console.log('\n--- 🎓 Enrollments: Fetch My Enrolled Courses ---');
    const myEnrollRes = await fetch(`${BASE_URL}/enrollments`, {
      headers: { 'Authorization': `Bearer ${studentToken}` }
    });
    const myEnrollData = await myEnrollRes.json();
    console.log('My Enrollments Count:', myEnrollData.enrollments.length);
    if (myEnrollRes.status !== 200 || myEnrollData.enrollments.length === 0) throw new Error('Fetch active enrollments failed');

    console.log('\n--- 📈 Progress: Complete Lesson 1 ---');
    const completeRes = await fetch(`${BASE_URL}/enrollments/${webDevCourse.id}/lessons/${webDevLesson1.id}/complete`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${studentToken}` }
    });
    const completeData = await completeRes.json();
    console.log('Complete Res:', completeRes.status, `New Progress: ${completeData.progress_percentage}%`);
    if (completeRes.status !== 200 || completeData.progress_percentage === 0) throw new Error('Mark lesson complete failed');

    console.log('\n--- 📊 Dashboard: Fetch Student Stats ---');
    const dashRes = await fetch(`${BASE_URL}/dashboard/stats`, {
      headers: { 'Authorization': `Bearer ${studentToken}` }
    });
    const dashData = await dashRes.json();
    console.log('Student Stats:', dashRes.status, dashData.stats);
    if (dashRes.status !== 200 || dashData.stats.total_enrolled !== 1) throw new Error('Student dashboard stats failed');

    console.log('\n--- ❓ Quizzes: Fetch Quiz questions ---');
    const quizRes = await fetch(`${BASE_URL}/courses/${webDevCourse.id}/quizzes`, {
      headers: { 'Authorization': `Bearer ${studentToken}` }
    });
    const quizData = await quizRes.json();
    webDevQuiz = quizData.quiz;
    console.log('Fetch Quiz:', quizRes.status, webDevQuiz.title, `Questions Count: ${webDevQuiz.questions.length}`);
    if (quizRes.status !== 200 || !webDevQuiz) throw new Error('Fetch quiz failed');
    
    // Check if correct answers are hidden
    if (webDevQuiz.questions[0].correct_option_index !== undefined) {
      throw new Error('Security Breach: Correct option indexes leaked to student!');
    }
    console.log('✅ Security Check: Correct option indexes are hidden from student payload.');

    console.log('\n--- ❓ Quizzes: Submit Quiz Answers ---');
    // Prepare answers: let's select option 0 for all
    const answersObj = {};
    webDevQuiz.questions.forEach(q => {
      answersObj[q.id] = 0; // Question 1 is 0 (HTML), Question 2 is 1 (justify-content), Question 3 is 2 (useEffect)
      // So score should be 1 out of 3 = 33.3%
    });

    const submitQuizRes = await fetch(`${BASE_URL}/courses/${webDevCourse.id}/quizzes/${webDevQuiz.id}/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${studentToken}`
      },
      body: JSON.stringify({ answers: answersObj })
    });
    const submitQuizData = await submitQuizRes.json();
    console.log('Submit Quiz Res:', submitQuizRes.status, `Score: ${submitQuizData.result.score}%, Passed: ${submitQuizData.result.passed}`);
    if (submitQuizRes.status !== 201 || submitQuizData.result.score !== 33.3) throw new Error('Quiz grading failed');

    console.log('\n--- ⭐ Reviews: Submit Course Review ---');
    const reviewRes = await fetch(`${BASE_URL}/courses/${webDevCourse.id}/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${studentToken}`
      },
      body: JSON.stringify({
        rating: 5,
        comment: 'Brilliant course content! The tests are perfect.'
      })
    });
    const reviewData = await reviewRes.json();
    console.log('Submit Review:', reviewRes.status, reviewData.message || reviewData.error);
    if (reviewRes.status !== 201) throw new Error('Submit review failed');

    console.log('\n--- ⭐ Reviews: Fetch Course Reviews & Stats ---');
    const getReviewRes = await fetch(`${BASE_URL}/courses/${webDevCourse.id}/reviews`);
    const getReviewData = await getReviewRes.json();
    console.log('Average Course Rating:', getReviewData.summary.average_rating, `Total Reviews: ${getReviewData.summary.total_reviews}`);
    if (getReviewRes.status !== 200 || getReviewData.reviews.length === 0) throw new Error('Fetch reviews failed');

    console.log('\n--- 🔑 Auth: Login Instructor (Jane) ---');
    const janeRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'jane@lms.com',
        password: 'password123'
      })
    });
    const janeData = await janeRes.json();
    console.log('Jane Login Res:', janeRes.status, janeData.message || janeData.error);
    if (janeRes.status !== 200) throw new Error('Instructor login failed');
    instructorToken = janeData.token;

    console.log('\n--- 📊 Dashboard: Fetch Instructor Stats ---');
    const instDashRes = await fetch(`${BASE_URL}/dashboard/stats`, {
      headers: { 'Authorization': `Bearer ${instructorToken}` }
    });
    const instDashData = await instDashRes.json();
    console.log('Instructor Stats:', instDashRes.status, instDashData.stats);
    if (instDashRes.status !== 200 || instDashData.stats.total_courses < 2) throw new Error('Instructor stats failed');

    console.log('\n--- ➕ Courses: Create New Course (Instructor) ---');
    const newCourseRes = await fetch(`${BASE_URL}/courses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${instructorToken}`
      },
      body: JSON.stringify({
        title: 'Advanced React Patterns',
        description: 'Explore Render Props, HOCs, Custom Hooks, and state machines in React.',
        category: 'Web Development',
        difficulty: 'advanced',
        price: 19.99
      })
    });
    const newCourseData = await newCourseRes.json();
    console.log('Create Course Res:', newCourseRes.status, newCourseData.message || newCourseData.error);
    if (newCourseRes.status !== 201) throw new Error('Course creation failed');

    console.log('\n🎉 ALL INTEGRATION TESTS PASSED SUCCESSFULLY! 🎉');
    testPassed = true;
  } catch (error) {
    console.error('\n❌ INTEGRATION TEST FAILED:', error.message);
  } finally {
    console.log('\n🛑 Shutting down backend server...');
    server.kill();
    await wait(1000);
    process.exit(testPassed ? 0 : 1);
  }
}

// Run tests, handling server exit promise too
Promise.race([
  runTests(),
  new Promise((_, reject) => setTimeout(() => reject(new Error('Test timeout after 60s')), 60000))
]).catch(err => {
  console.error('\n❌ Integration execution failed:', err.message);
  process.exit(1);
});
