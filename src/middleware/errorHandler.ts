import type { Request, Response, NextFunction } from 'express';

// The fields we look at on an error. Errors come from many places (our
// AppError, Mongoose, MongoDB), so every field is optional.
type ErrorLike = {
  status?: number;
  message?: string;
  code?: number;
  name?: string;
  keyPattern?: Record<string, number>;
};

// One place that turns every error into a JSON response.
// Express 5 forwards errors thrown in async handlers here automatically.
// Express knows this is an error handler because it takes 4 arguments.
export default function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction) {
  const err = (typeof error === 'object' && error !== null ? error : {}) as ErrorLike;
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';

  if (err.code === 11000) {
    status = 409;
    message = err.keyPattern?.slot
      ? 'This slot was just booked by someone else. Please pick another one.'
      : 'This already exists';
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid id';
  } else if (err.name === 'ValidationError') {
    status = 400;
  }

  if (status === 500) console.error(error);
  res.status(status).json({ message: status === 500 ? 'Server error' : message });
}
