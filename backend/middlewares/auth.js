const jwt = require('jsonwebtoken');

module.exports = function(req, res, next) {
  // For testing purposes - bypass authentication with special header
  if (req.header('x-test-mode') === 'true') {
    req.user = {
      id: 'test-student-id',
      role: 'student',
      name: 'Test Student'
    };
    return next();
  }

  // Get token from header
  const token = req.header('x-auth-token');

  // Check if no token
  if (!token) {
    return res.status(401).json({ message: 'No token, authorization denied' });
  }

  // Verify token
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'default_secret');
    
    req.user = decoded.user;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};