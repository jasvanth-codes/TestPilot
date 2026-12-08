const errorHandler = (err, req, res, _next) => {
  console.error('[Backend Error]:', err.message);
  const status = err.statusCode || 500;
  res.status(status).json({
    message: err.message || 'Internal server error'
  });
};

module.exports = { errorHandler };
