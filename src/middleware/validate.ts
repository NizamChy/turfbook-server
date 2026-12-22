import type { Request, Response, NextFunction } from 'express';
import type { ZodType } from 'zod';
import AppError from '../utils/AppError.js';

// Server-side validation. Never trust the client: anyone can call the API
// with Postman and skip the form checks.
// validate(schema)          checks req.body
// validate(schema, 'query') checks req.query
export default function validate(schema: ZodType, source: 'body' | 'query' = 'body') {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const first = result.error.issues[0];
      const field = first.path.join('.');
      throw new AppError(400, field ? `${field}: ${first.message}` : first.message);
    }
    // Store the cleaned, typed values (strings turned into numbers etc.).
    // Express 5 makes req.query read-only, so we use req.valid instead.
    req.valid = result.data;
    next();
  };
}
