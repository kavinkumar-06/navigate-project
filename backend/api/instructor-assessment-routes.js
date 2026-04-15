// Instructor assessment routes for creating, updating, and managing assessments
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Import services
const syllabusAnalyzerService = require('../services/syllabusAnalyzerService');
const Assessment = require('../models/Assessment');
const plagiarismService = require('../services/plagiarismService');
const authMiddleware = require('../middlewares/auth');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(__dirname, '../uploads');
    // Ensure directory exists
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename
    const uniqueId = crypto.randomBytes(4).toString('hex');
    const fileExt = path.extname(file.originalname);
    cb(null, uniqueId + fileExt);
  }
});

const upload = multer({ storage: storage });

// @route   GET /templates/:courseId
// @desc    Get assessment templates (predefined or course-specific)
// @access  Private (Instructor only)
router.get('/templates/:courseId', authMiddleware, async (req, res) => {
  try {
    // In a real app, this would fetch from a database
    const templates = [
      {
        id: 'java-basics-quiz',
        name: 'Java Basics Quiz',
        description: 'A quick assessment covering Java fundamentals and syntax',
        questionTypes: ['multiple-choice', 'true-false'],
        defaultTimeLimit: 30,
        sampleQuestions: [
          {
            type: 'multiple-choice',
            stem: 'Which of the following is not a primitive data type in Java?',
            options: ['int', 'boolean', 'String', 'char'],
            correctAnswer: 'String'
          }
        ]
      },
      {
        id: 'java-data-structures-exam',
        name: 'Java Data Structures Exam',
        description: 'A comprehensive exam covering Java collections framework and data structures implementation',
        questionTypes: ['multiple-choice', 'short-answer', 'essay', 'programming'],
        defaultTimeLimit: 120,
        sampleQuestions: [
          {
            type: 'essay',
            stem: 'Compare and contrast ArrayList and LinkedList in Java. When would you choose one over the other?',
            wordLimit: 500
          }
        ]
      }
    ];
    
    res.json(templates);
  } catch (err) {
    console.error('Error fetching assessment templates:', err);
    res.status(500).json({ message: 'Server error fetching templates' });
  }
});

// @route   POST /create
// @desc    Create a new assessment
// @access  Private (Instructor only)
router.post('/create', authMiddleware, async (req, res) => {
  try {
    const { title, description, courseId, courseName, timeLimit, questions, dueDate, randomizeQuestions, isAssignedToAllStudents, assignedStudents } = req.body;
    
    // Create new assessment in database
    const newAssessment = new Assessment({
      title,
      description,
      courseId,
      syllabusTitle: courseName, // Store course name in syllabusTitle field
      timeLimit: timeLimit || 60,
      questions: questions.map(q => ({
        text: q.text,
        type: q.type,
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        points: q.points || 1,
        explanation: q.explanation || ''
      })),
      dueDate,
      createdBy: req.user.id,
      randomizeQuestions: randomizeQuestions || false,
      isAssignedToAllStudents: isAssignedToAllStudents || false,
      assignedStudents: assignedStudents || [],
      isPublished: true // Mark as published when created
    });

    // Save to database
    const savedAssessment = await newAssessment.save();

    console.log(`New assessment created: "${title}" (ID: ${savedAssessment._id}) with ${questions.length} questions`);

    res.status(201).json({
      success: true,
      message: 'Assessment created successfully',
      assessment: {
        id: savedAssessment._id,
        title: savedAssessment.title,
        description: savedAssessment.description,
        courseId: savedAssessment.courseId,
        timeLimit: savedAssessment.timeLimit,
        totalPoints: savedAssessment.totalPoints,
        dueDate: savedAssessment.dueDate,
        createdAt: savedAssessment.createdAt,
        isAssignedToAllStudents: savedAssessment.isAssignedToAllStudents,
        assignedStudents: savedAssessment.assignedStudents,
        questions: savedAssessment.questions
      }
    });
  } catch (err) {
    console.error('Error creating assessment:', err);
    res.status(500).json({ message: 'Server error creating assessment' });
  }
});

// @route   GET /course/:courseId/submissions
// @desc    Get all student submissions for a specific course's assessments
// @access  Private (Instructor only)
router.get('/course/:courseId/submissions', authMiddleware, async (req, res) => {
  try {
    const { courseId } = req.params;
    
    // Mock data - in a real app, this would come from a database
    const submissions = [
      {
        id: 'submission-1',
        studentId: 'student-1',
        studentName: 'John Doe',
        assessmentId: 'instructor-assessment-1',
        assessmentTitle: 'Java Data Structures Assessment',
        courseId: courseId,
        submittedAt: '2023-03-15T14:30:00',
        score: 85,
        maxScore: 100,
        timeTaken: 48,
        gradingStatus: 'completed'
      },
      {
        id: 'submission-2',
        studentId: 'student-2',
        studentName: 'Jane Smith',
        assessmentId: 'instructor-assessment-1',
        assessmentTitle: 'Java Data Structures Assessment',
        courseId: courseId,
        submittedAt: '2023-03-15T15:20:00',
        score: 92,
        maxScore: 100,
        timeTaken: 52,
        gradingStatus: 'completed'
      }
    ];
    
    res.json(submissions);
  } catch (err) {
    console.error('Error fetching submissions:', err);
    res.status(500).json({ message: 'Server error fetching submissions' });
  }
});

// @route   POST /analyze-syllabus
// @desc    Analyze a syllabus to extract assessment opportunities
// @access  Private (Instructor only)
router.post('/analyze-syllabus', authMiddleware, upload.single('syllabus'), async (req, res) => {
  try {
    const syllabusFile = req.file;
    
    if (!syllabusFile) {
      return res.status(400).json({ message: 'No syllabus file uploaded' });
    }
    
    // Get file path
    const filePath = syllabusFile.path;
    
    // Invoke the syllabus analyzer service
    const analysisResults = await syllabusAnalyzerService.analyzeSyllabus(filePath);
    
    // Delete file after analysis
    fs.unlinkSync(filePath);
    
    res.json({
      message: 'Syllabus analysis complete',
      results: analysisResults
    });
  } catch (err) {
    console.error('Error analyzing syllabus:', err);
    res.status(500).json({ message: 'Server error analyzing syllabus' });
  }
});

// @route   POST /check-plagiarism
// @desc    Check student submissions for plagiarism
// @access  Private (Instructor only)
router.post('/check-plagiarism', authMiddleware, async (req, res) => {
  try {
    const { assessmentId, submissionIds } = req.body;
    
    if (!assessmentId || !submissionIds || !Array.isArray(submissionIds) || submissionIds.length === 0) {
      return res.status(400).json({ message: 'Invalid request parameters' });
    }
    
    // Invoke the plagiarism service
    const plagiarismResults = await plagiarismService.checkPlagiarism(assessmentId, submissionIds);
    
    res.json({
      message: 'Plagiarism check complete',
      results: plagiarismResults
    });
  } catch (err) {
    console.error('Error checking plagiarism:', err);
    res.status(500).json({ message: 'Server error checking plagiarism' });
  }
});

module.exports = router;
