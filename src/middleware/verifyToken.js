import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

// Step 1 of every private API: who is calling?
// Reads the JWT from the httpOnly cookie, checks its signature and expiry,
// then loads the user so a blocked user or a changed role takes effect at once.
export default async function verifyToken(req, res, next) {
  const token = req.cookies?.token;
  if (!token) throw new AppError(401, 'Please log in first');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new AppError(401, 'Your session has expired, please log in again');
  }

  const user = await User.findById(payload.id);
  if (!user) throw new AppError(401, 'Account not found');
  if (user.isBlocked) throw new AppError(403, 'Your account has been blocked');

  req.user = user; // later middleware and controllers use this
  next();
}
