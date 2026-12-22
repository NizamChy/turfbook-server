// One place that turns every error into a JSON response.
// Express 5 forwards errors thrown in async handlers here automatically.
// eslint-disable-next-line no-unused-vars
export default function errorHandler(err, req, res, next) {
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

  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Server error' : message });
}
