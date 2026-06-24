import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-lms-jwt-key-2026';

export function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader) {
    const token = authHeader.split(' ')[1]; // Format: "Bearer <token>"

    if (!token) {
      return res.status(401).json({ error: 'Access token missing or malformed' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
      if (err) {
        return res.status(403).json({ error: 'Access token is invalid or expired' });
      }

      req.user = user; // contains id, email, role
      next();
    });
  } else {
    res.status(401).json({ error: 'Authorization header is missing' });
  }
}

export function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: User authentication required' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Forbidden: Requires role '${roles.join(' or ')}'` });
    }

    next();
  };
}
