// Loads our req.user / req.valid types. Vercel type-checks from api/index.ts
// and only sees files that are imported, so we point to it here.
/// <reference path="./types/express.d.ts" />
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { connectDB } from './config/db.js';
import routes from './routes/index.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

// The browser normally talks to this API through the Next.js proxy (same
// origin), so CORS only matters for local tools and direct calls.
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/', (req, res) => res.json({ name: 'TurfBook API', status: 'ok' }));

// Make sure the database is connected before any API route runs.
app.use('/api', async (req, res, next) => {
  await connectDB();
  next();
});
app.use('/api', routes);

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
app.use(errorHandler);

export default app;
