/**
 * Return structured 404 JSON for unmatched /api routes.
 */
export function notFoundHandler(_req, res) {
  return res.status(404).json({ message: "API endpoint not found" });
}

/**
 * Map common Express/Mongoose errors to appropriate HTTP status codes and JSON payloads.
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ message: "Invalid JSON payload" });
  }
  if (err.name === "ValidationError") {
    const firstError = Object.values(err.errors || {})[0]?.message || err.message;
    return res.status(400).json({ message: firstError });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ message: "Invalid resource identifier" });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: "Duplicate resource value" });
  }
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ message: err.message });
  }

  console.error(err);
  return res.status(500).json({ message: "Internal server error" });
}
