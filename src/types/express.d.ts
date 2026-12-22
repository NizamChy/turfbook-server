import type { UserDoc } from '../models/User.js';

// Adds our own fields to Express's Request type.
declare global {
  namespace Express {
    interface Request {
      // Set by verifyToken. Only routes that run verifyToken read it.
      user: UserDoc;
      // Set by validate(): the parsed body or query. Each controller states
      // which shape it expects, e.g. `req.valid as LoginInput`.
      valid: unknown;
    }
  }
}

export {};
