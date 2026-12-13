import mongoose from "mongoose";

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Strictly validate a 24-character hex MongoDB ObjectId string.
 */
export function isValidObjectId(value) {
  return (
    typeof value === "string" &&
    OBJECT_ID_HEX_REGEX.test(value) &&
    mongoose.isValidObjectId(value)
  );
}

/**
 * Express middleware validating a route parameter as a MongoDB ObjectId.
 */
export function validateObjectIdParam(paramName = "id", label = "resource") {
  return (req, res, next) => {
    const value = req.params?.[paramName];
    if (!isValidObjectId(value)) {
      return res.status(400).json({ message: `Invalid ${label} ID` });
    }
    return next();
  };
}
