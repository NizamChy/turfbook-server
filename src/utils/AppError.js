// An error that carries an HTTP status code. Controllers throw it and the
// error handler turns it into a JSON response.
export default class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
