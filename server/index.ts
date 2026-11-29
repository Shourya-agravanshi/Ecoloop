import app from './app';

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`[EcoLoop Backend API] Listening on http://localhost:${PORT}`);
});
