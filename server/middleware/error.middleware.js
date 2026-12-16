import { env } from '../config/env.js';

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Endpoint not found.' });
}

export function errorHandler(err, _req, res, _next) {
  if (err?.code === 11000) {
    return res.status(409).json({ error: 'A duplicate record already exists.' });
  }
  if (err?.name === 'ValidationError' || err?.name === 'CastError') {
    return res.status(400).json({ error: err.message || 'Invalid input.' });
  }

  const status = err?.status || err?.statusCode || 500;
  if (env.nodeEnv !== 'test') {
    console.error(`[API Error ${status}]:`, err?.message || 'Unexpected error');
  }

  return res.status(status).json({
    error: status >= 500 && env.nodeEnv === 'production' ? 'Internal server error.' : err?.message || 'Internal server error.',
  });
}
