import type { Request, Response, NextFunction } from 'express';
import type { Role } from '../models/User.js';
import AppError from '../utils/AppError.js';

// Step 2: is this user allowed here?
// Runs after verifyToken. A valid token is not enough: a player with a valid
// token still gets 403 on an admin API.
//   router.get('/users', verifyToken, verifyRole('admin'), listUsers)
export default function verifyRole(...allowed: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!allowed.includes(req.user.role)) {
      throw new AppError(403, 'You do not have permission for this action');
    }
    next();
  };
}

export const verifyAdmin = verifyRole('admin');
export const verifyOwner = verifyRole('owner');
export const verifyPlayer = verifyRole('player');
