import app from './app.js';

// Local development only. On Vercel, api/index.js exports the app instead.
const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`TurfBook API on http://localhost:${port}`));
