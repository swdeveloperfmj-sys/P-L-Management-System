export function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.path}` });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error.status || (error.name === 'ValidationError' || error.name === 'ZodError' ? 400 : 500);
  const payload = { success: false, message: status >= 500 ? (process.env.NODE_ENV === 'production' ? 'Unexpected server error.' : error.message) : error.message };
  if (error.details) payload.details = error.details;
  if (error.name === 'ValidationError') payload.details = Object.values(error.errors).map((item) => ({ field: item.path, message: item.message }));
  if (error.name === 'CastError') { payload.message = `Invalid ${error.path}.`; }
  res.status(status).json(payload);
}
