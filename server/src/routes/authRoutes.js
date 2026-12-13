import express from "express";
import User from "../models/User.js";
import {
  AUTH_COOKIE_NAME,
  createAuthToken,
  getAuthCookieOptions,
  requireAuth
} from "../middleware/authMiddleware.js";

const router = express.Router();

function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

router.post("/register", async (req, res, next) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!name || name.length < 2) {
      return res.status(400).json({ message: "Name must be at least 2 characters" });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Valid email is required" });
    }
    if (password.trim().length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 non-whitespace characters" });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: "An account with that email already exists" });
    }

    // Force member role regardless of client payload to prevent privilege escalation.
    const user = await User.create({
      name,
      email,
      password,
      role: "member"
    });

    const token = createAuthToken(user);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    return res.status(201).json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = createAuthToken(user);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/"
  });
  return res.json({ message: "Signed out" });
});

router.get("/me", requireAuth, (req, res) => {
  return res.json(sanitizeUser(req.user));
});

router.get("/users", requireAuth, async (_req, res, next) => {
  try {
    const users = await User.find({}).select("_id name role").sort({ name: 1 });
    return res.json(users);
  } catch (err) {
    next(err);
  }
});

export default router;
