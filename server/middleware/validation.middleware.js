import { isValidObjectId, stripMongoOperators } from '../utils/sanitize.js';

export function sanitizeBody(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = stripMongoOperators(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const cleaned = stripMongoOperators(req.query);
    for (const key of Object.keys(req.query)) {
      if (!(key in cleaned)) delete req.query[key];
      else req.query[key] = cleaned[key];
    }
  }
  next();
}

export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        error: firstIssue?.message || 'Validation failed.',
      });
    }
    req.validatedBody = parsed.data;
    return next();
  };
}

export function validateObjectIdParam(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params?.[paramName];
    if (!isValidObjectId(value)) {
      return res.status(400).json({ error: `Invalid ${paramName} identifier.` });
    }
    return next();
  };
}
