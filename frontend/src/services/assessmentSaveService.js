// assessmentSaveService.js
import axios from 'axios';

/**
 * Save an assessment to both localStorage and the backend server
 * @param {Object} assessmentData - The assessment data to save
 * @returns {Promise<Object>} The response from the backend
 */
export const saveAssessment = async (assessmentData) => {
  console.log('Saving assessment:', assessmentData);
  
  // Save to localStorage first
  try {
    // Get existing saved assessments
    const savedAssessmentsString = localStorage.getItem('savedAssessments');
    let savedAssessments = [];
    
    if (savedAssessmentsString) {
      savedAssessments = JSON.parse(savedAssessmentsString);
    }
    
    // Check if we're updating an existing assessment
    const existingIndex = savedAssessments.findIndex(a => a.id === assessmentData.id);
    
    if (existingIndex >= 0) {
      // Update existing assessment
      savedAssessments[existingIndex] = assessmentData;
    } else {
      // Add new assessment
      savedAssessments.push(assessmentData);
    }
    
    // Save back to localStorage
    localStorage.setItem('savedAssessments', JSON.stringify(savedAssessments));
    
    console.log('Assessment saved successfully to localStorage:', assessmentData.title);
  } catch (error) {
    console.error('Error saving assessment to localStorage:', error);
    throw new Error(`Failed to save to localStorage: ${error.message}`);
  }
  
  // Then save to backend API
  try {
    // Ensure the assessment has course information and visibility flags
    const updatedAssessmentData = {
      ...assessmentData,
      // Make sure the assessment is linked to a course (if not already)
      courseId: assessmentData.courseId || assessmentData.course?.id,
      // Preserve assignment settings
      isAssignedToAllStudents: assessmentData.assignToAllStudents || assessmentData.isAssignedToAllStudents || false,
      assignedStudents: assessmentData.assignedStudents || [],
      // Force visibleToStudents to false unless both:
      // 1. It's explicitly published (status === 'published' or isPublished === true) AND
      // 2. visibleToStudents is explicitly set to true
      visibleToStudents: 
        (assessmentData.status === 'published' && assessmentData.visibleToStudents === true) || 
        (assessmentData.isPublished === true && assessmentData.visibleToStudents === true),
      // Default to draft for new assessments
      status: assessmentData.status || 'draft',
      // Flag to add to course management
      addToCourseManagement: assessmentData.addToCourseManagement ?? true
    };
    
    // Determine the correct endpoint based on user role
    // Try to get user role from both places to be consistent
    let userRole;
    try {
      // First try to get from AuthContext if possible
      const authUser = JSON.parse(localStorage.getItem('authUser'));
      userRole = authUser?.role;
    } catch (e) {
      // Fallback to direct localStorage
      userRole = localStorage.getItem('userRole');
    }
    
    // Default to using the instructor endpoint for assessment creation
    const endpoint = userRole === 'student' 
      ? '/api/student/assessment/save' 
      : '/api/instructor/assessment/save';
    
    // Add flag to explicitly prevent navigation after save
    const response = await axios.post(endpoint, {
      ...updatedAssessmentData,
      preventNavigation: true
    });
    
    // Just return the data without any redirecting information
    const { redirectUrl, ...responseData } = response.data;
    console.log(`Assessment saved successfully:`, responseData);
    return responseData;
  } catch (error) {
    console.error('Error saving assessment to backend:', error);
    throw new Error(`Failed to save to backend: ${error.message}`);
  }
};

/**
 * Publish an assessment to make it visible to students
 * @param {string} assessmentId - The ID of the assessment to publish
 * @param {boolean} makeVisibleToStudents - Whether to make the assessment visible to students (default: true)
 * @returns {Promise<Object>} The response from the backend
 */
export const publishAssessment = async (assessmentId, makeVisibleToStudents = true) => {
  try {
    // First, get the assessment from localStorage
    const savedAssessmentsString = localStorage.getItem('savedAssessments');
    if (!savedAssessmentsString) {
      throw new Error('No saved assessments found');
    }
    
    const savedAssessments = JSON.parse(savedAssessmentsString);
    const assessment = savedAssessments.find(a => a.id === assessmentId);
    
    if (!assessment) {
      throw new Error(`Assessment with ID ${assessmentId} not found`);
    }
    
    // Set the assessment as published - use explicit status values used in the API
    assessment.isPublished = true;
    assessment.status = 'published';
    assessment.assignToAllStudents = true;
    
    // Only set visibleToStudents if the caller explicitly wants it to be visible
    assessment.visibleToStudents = makeVisibleToStudents;
    
    // Add timestamp for when it was published
    assessment.publishedAt = new Date().toISOString();
    
    // Save the updated assessment
    return saveAssessment(assessment);
  } catch (error) {
    console.error('Error publishing assessment:', error);
    throw new Error(`Failed to publish assessment: ${error.message}`);
  }
};

/**
 * Set an assessment's visibility to students without changing its published status
 * @param {string} assessmentId - The ID of the assessment to modify
 * @param {boolean} visibleToStudents - Whether to make the assessment visible to students
 * @returns {Promise<Object>} The response from the backend
 */
export const setAssessmentVisibility = async (assessmentId, visibleToStudents) => {
  try {
    // First, get the assessment from localStorage
    const savedAssessmentsString = localStorage.getItem('savedAssessments');
    if (!savedAssessmentsString) {
      throw new Error('No saved assessments found');
    }
    
    const savedAssessments = JSON.parse(savedAssessmentsString);
    const assessment = savedAssessments.find(a => a.id === assessmentId);
    
    if (!assessment) {
      throw new Error(`Assessment with ID ${assessmentId} not found`);
    }
    
    // Update the visibility flag
    assessment.visibleToStudents = visibleToStudents;
    
    // Add timestamp for when visibility was changed
    assessment.visibilityUpdatedAt = new Date().toISOString();
    
    // Save the updated assessment
    return saveAssessment(assessment);
  } catch (error) {
    console.error('Error updating assessment visibility:', error);
    throw new Error(`Failed to update assessment visibility: ${error.message}`);
  }
};
