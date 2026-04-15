// Student assessment routes for students to view and take assessments
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/auth');
const Assessment = require('../models/Assessment');

// @route   GET /api/student/assessment/assessments
// @desc    Get assessments available for students
// @access  Private (Student access)
router.get('/assessments', authMiddleware, async (req, res) => {
  try {
    console.log('Fetching assessments for student...');

    // Query assessments from database that are visible to this student
    const studentAssessments = await Assessment.find({
      isPublished: true,
      $or: [
        { isAssignedToAllStudents: true },
        { assignedStudents: req.user.id }
      ]
    }).populate('courseId', 'title').sort({ createdAt: -1 });

    // Transform to match frontend expectations
    const formattedAssessments = studentAssessments.map(assessment => ({
      id: assessment._id,
      _id: assessment._id,
      title: assessment.title,
      description: assessment.description,
      status: 'published',
      course: {
        _id: assessment.courseId._id || assessment.courseId,
        title: assessment.courseId.title || assessment.syllabusTitle || 'Unknown Course'
      },
      timeLimit: assessment.timeLimit,
      totalPoints: assessment.totalPoints,
      dueDate: assessment.dueDate,
      createdAt: assessment.createdAt,
      questions: assessment.questions.length
    }));

    console.log(`Found ${formattedAssessments.length} assessments for student`);

    res.json({
      success: true,
      assessments: formattedAssessments
    });
  } catch (error) {
    console.error('Error fetching assessments:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching assessments',
      error: error.message
    });
  }
});

// @route   GET /api/student/assessment/upcoming
// @desc    Get upcoming assessments for a student
// @access  Private (Student access)
router.get('/upcoming', authMiddleware, async (req, res) => {
  try {
    console.log('Fetching upcoming assessments for student...');

    // Query assessments from database that are visible to this student and not past due
    const now = new Date();
    const studentAssessments = await Assessment.find({
      isPublished: true,
      $or: [
        { isAssignedToAllStudents: true },
        { assignedStudents: req.user.id }
      ],
      $or: [
        { dueDate: { $exists: false } },
        { dueDate: { $gte: now } }
      ]
    }).populate('courseId', 'title').sort({ dueDate: 1 });

    // Transform to match frontend expectations
    const formattedAssessments = studentAssessments.map(assessment => ({
      id: assessment._id,
      _id: assessment._id,
      title: assessment.title,
      description: assessment.description,
      status: 'published',
      course: {
        _id: assessment.courseId._id || assessment.courseId,
        title: assessment.courseId.title || assessment.syllabusTitle || 'Unknown Course'
      },
      timeLimit: assessment.timeLimit,
      totalPoints: assessment.totalPoints,
      dueDate: assessment.dueDate,
      createdAt: assessment.createdAt,
      questions: assessment.questions.length
    }));

    console.log(`Found ${formattedAssessments.length} upcoming assessments for student`);

    res.json({
      success: true,
      assessments: formattedAssessments
    });
  } catch (error) {
    console.error('Error fetching upcoming assessments:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching upcoming assessments',
      error: error.message
    });
  }
});

// Add a route for getting a specific assessment
// @route   GET /api/student/assessment/:id
// @desc    Get details of a specific assessment for a student
// @access  Private (Student)
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get assessments from environment variable
    const savedAssessmentsString = process.env.SAVED_ASSESSMENTS || '[]';
    let assessments = [];
    
    try {
      assessments = JSON.parse(savedAssessmentsString);
    } catch (parseErr) {
      console.error('Error parsing saved assessments:', parseErr);
    }
    
    // Find the assessment and ensure it's published and visible
    const assessment = assessments.find(a => 
      (a.id === id || a._id === id) && 
      (
        (a.status === 'published' && a.visibleToStudents !== false) || 
        (a.isPublished === true && a.visibleToStudents !== false) ||
        (a.visibleToStudents === true) ||
        (a.assignToAllStudents === true && a.visibleToStudents !== false)
      )
    );
    
    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: 'Assessment not found or not available for students'
      });
    }
    
    // Create a student-safe version of the assessment without answers
    const safeAssessment = {
      ...assessment,
      id: assessment.id || assessment._id,
      _id: assessment.id || assessment._id,
      title: assessment.title || 'Untitled Assessment',
      description: assessment.description || '',
      courseId: assessment.courseId || assessment.course?.id,
      courseName: assessment.courseName || assessment.course?.title || 'Course',
      dueDate: assessment.dueDate || null,
      timeLimit: assessment.timeLimit || null,
      totalPoints: assessment.totalPoints || assessment.questions.reduce((sum, q) => sum + (q.points || 1), 0),
      status: assessment.status || 'published',
      questions: assessment.questions.map(q => ({
        id: q.id || q._id,
        text: q.question || q.text,
        type: q.questionType || q.type,
        options: q.options || [],
        points: q.points || q.pointsPerQuestion || 1
        // Note: we intentionally omit the correctAnswer field
      }))
    };
    
    console.log(`Returning assessment "${safeAssessment.title}" with ${safeAssessment.questions.length} questions`);
    
    return res.status(200).json({
      success: true,
      assessment: safeAssessment
    });
    
  } catch (error) {
    console.error('Error fetching assessment:', error);
    return res.status(500).json({
      success: false,
      message: `Error fetching assessment: ${error.message}`
    });
}
});
// @route   POST /api/student/assessment/submit
// @desc    Submit answers for an assessment
// @access  Private (Student)
router.post('/submit', authMiddleware, async (req, res) => {
  try {
    const { assessmentId, answers } = req.body;
    
    // Validate input
    if (!assessmentId || !answers) {
      return res.status(400).json({
        success: false,
        message: 'Assessment ID and answers are required'
      });
    }
    
    // Get assessments from environment variable
    const savedAssessmentsString = process.env.SAVED_ASSESSMENTS || '[]';
    let assessments = [];
    
    try {
      assessments = JSON.parse(savedAssessmentsString);
    } catch (parseErr) {
      console.error('Error parsing saved assessments:', parseErr);
    }
    
    // Find the assessment
    const assessment = assessments.find(a => 
      (a.id === assessmentId || a._id === assessmentId)
    );
    
    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: 'Assessment not found'
      });
    }
    
    // Check if the assessment is available for submission
    if (assessment.status !== 'published' || assessment.visibleToStudents === false) {
      return res.status(403).json({
        success: false,
        message: 'This assessment is not available for submission'
      });
    }
    
    // Calculate score
    const score = calculateScore(assessment, answers);
    
    // Create submission record
    const submission = {
      studentId: req.user.id,
      assessmentId: assessmentId,
      answers: answers,
      score: score.totalScore,
      maxScore: score.maxScore,
      submittedAt: new Date(),
      feedback: score.feedback
    };
    
    // In a production environment, you would save this to the database
    // For now, just return the submission with score
    
    return res.status(200).json({
      success: true,
      submission: submission,
      message: 'Assessment submitted successfully'
    });
  } catch (error) {
    console.error('Error submitting assessment:', error);
    return res.status(500).json({
      success: false,
      message: `Error submitting assessment: ${error.message}`
    });
  }
});

// Helper function to calculate scores based on assessment type
function calculateScore(assessment, answers) {
  let totalScore = 0;
  let maxScore = 0;
  let feedback = [];
  
  // For each question in the assessment
  assessment.questions.forEach(question => {
    const questionId = question.id;
    const studentAnswer = answers.find(a => a.questionId === questionId);
    const points = question.points || 1;
    maxScore += points;
    
    if (!studentAnswer) {
      feedback.push({
        questionId: questionId,
        correct: false,
        points: 0,
        feedback: 'No answer provided'
      });
      return;
    }
    
    // Different scoring based on question type
    if (question.type === 'multiple-choice' || question.type === 'single-choice') {
      const correctAnswer = question.correctAnswer;
      const isCorrect = Array.isArray(correctAnswer) 
        ? correctAnswer.every(c => studentAnswer.answer.includes(c))
        : studentAnswer.answer === correctAnswer;
      
      totalScore += isCorrect ? points : 0;
      
      feedback.push({
        questionId: questionId,
        correct: isCorrect,
        points: isCorrect ? points : 0,
        feedback: isCorrect ? 'Correct' : 'Incorrect'
      });
    } else {
      // For open-ended questions, we can't auto-grade
      feedback.push({
        questionId: questionId,
        correct: null,
        points: null,
        feedback: 'This question requires manual grading'
      });
    }
  });
  
  return {
    totalScore,
    maxScore,
    feedback
  };
}

// Export the router
module.exports = router;