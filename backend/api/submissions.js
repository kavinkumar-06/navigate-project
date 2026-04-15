const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/auth');
const Submission = require('../models/Submission');

// @route   GET /api/submissions/recent
// @desc    Get recent submissions for the logged-in student
// @access  Private (Student only)
router.get('/recent', authMiddleware, async (req, res) => {
  try {
    // Check if user is a student
    if (req.user.role !== 'student') {
      return res.status(403).json({
        success: false,
        message: 'Only students can view their submissions'
      });
    }

    // Get recent submissions for this student
    const submissions = await Submission.find({ studentId: req.user.id })
      .populate('assessmentId', 'title')
      .populate('courseId', 'title')
      .sort({ submittedAt: -1 })
      .limit(10);

    // Transform to match frontend expectations
    const formattedSubmissions = submissions.map(submission => ({
      id: submission._id,
      assessment: {
        title: submission.assessmentId?.title || 'Unknown Assessment'
      },
      course: {
        title: submission.courseId?.title || 'Unknown Course'
      },
      submittedAt: submission.submittedAt,
      score: submission.score,
      maxScore: submission.maxScore
    }));

    res.json({
      success: true,
      submissions: formattedSubmissions
    });
  } catch (error) {
    console.error('Error fetching recent submissions:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching recent submissions',
      error: error.message
    });
  }
});

module.exports = router;