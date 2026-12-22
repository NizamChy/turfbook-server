import mongoose from 'mongoose';

// On Vercel every request may start a fresh function, but a "warm" function
// keeps module state. We cache the connection promise so we connect once and
// reuse it instead of opening a new connection on every request.
let cached: Promise<typeof mongoose> | null = null;

export function connectDB() {
  if (!cached) {
    cached = mongoose
      .connect(process.env.MONGODB_URI as string, { dbName: process.env.DB_NAME || 'turfbook' })
      .catch((err) => {
        cached = null; // let the next request try again
        throw err;
      });
  }
  return cached;
}
