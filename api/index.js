// Vercel runs this file as a serverless function. An Express app is itself a
// (req, res) handler, so exporting it is enough.
import app from '../src/app.js';

export default app;
