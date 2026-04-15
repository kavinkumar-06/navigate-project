/**
 * Shared mock + persisted instructor course list (same source as Course Management).
 */
export const mockCourses = [
  {
    id: '1',
    title: 'Data Structures and Algorithms',
    code: 'CS301',
    department: 'Computer Science',
    term: 'Fall 2025',
    enrollment: 45,
    assessmentCount: 3,
    description: 'Introduction to fundamental data structures and algorithms used in computer science.',
    students: [
      { id: '1', name: 'Alex Johnson', email: 'alex.j@example.com', avgScore: 88 },
      { id: '2', name: 'Jamie Smith', email: 'jamie.s@example.com', avgScore: 92 },
      { id: '3', name: 'Taylor Williams', email: 'taylor.w@example.com', avgScore: 76 }
    ],
    assessments: [
      { id: '1', title: 'Java Data Structures Assessment', syllabusTitle: 'Chapter 1-5', type: 'Exam', dueDate: '2025-10-15', avgScore: 82, submissions: 40, assignToAllStudents: true },
      { id: '2', title: 'Binary Trees Implementation', syllabusTitle: 'Chapter 6', type: 'Programming Assignment', dueDate: '2025-11-01', avgScore: 89, submissions: 42, assignToAllStudents: false },
      { id: '3', title: 'Final Exam', syllabusTitle: 'Chapter 1-10', type: 'Exam', dueDate: '2025-12-10', avgScore: 0, submissions: 0, assignToAllStudents: true }
    ],
    materials: [
      { id: '1', title: 'Introduction to Data Structures', type: 'Lecture Notes', week: 1, url: '#' },
      { id: '2', title: 'Array Implementation', type: 'Programming Example', week: 2, url: '#' },
      { id: '3', title: 'Linked Lists vs Arrays', type: 'Research Article', week: 3, url: '#' }
    ]
  },
  {
    id: '2',
    title: 'Introduction to Programming',
    code: 'CS101',
    department: 'Computer Science',
    term: 'Fall 2025',
    enrollment: 120,
    assessmentCount: 5,
    description: 'Fundamentals of programming using Python. No prior experience required.',
    students: [],
    assessments: [],
    materials: []
  },
  {
    id: '3',
    title: 'Web Development Fundamentals',
    code: 'CS240',
    department: 'Computer Science',
    term: 'Fall 2025',
    enrollment: 60,
    assessmentCount: 4,
    description: 'Introduction to web development including HTML, CSS, JavaScript, and responsive design.',
    students: [],
    assessments: [],
    materials: []
  }
];

/** Merge mock courses with any courses saved from Course Management (localStorage). */
export function getMergedInstructorCourses() {
  let allCourses = [...mockCourses];
  try {
    const savedCoursesString = localStorage.getItem('savedCourses');
    if (savedCoursesString) {
      const savedCourses = JSON.parse(savedCoursesString);
      savedCourses.forEach((savedCourse) => {
        if (!allCourses.some((c) => c.id === savedCourse.id)) {
          allCourses.push(savedCourse);
        }
      });
    }
  } catch (e) {
    console.error('getMergedInstructorCourses:', e);
  }
  return allCourses;
}
