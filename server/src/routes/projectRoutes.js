import express from "express";
import Project from "../models/Project.js";
import Task from "../models/Task.js";
import Comment from "../models/Comment.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { canAccessProject } from "../middleware/authorizeMiddleware.js";
import { isValidObjectId, validateObjectIdParam } from "../middleware/validateMiddleware.js";

const router = express.Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const filter =
      req.user.role === "admin"
        ? {}
        : { $or: [{ owner: req.user._id }, { members: req.user._id }] };

    const projects = await Project.find(filter)
      .populate("owner", "name email role")
      .populate("members", "name email role")
      .sort({ createdAt: -1 });

    return res.json(projects);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim() : "";

    if (!name || name.length < 2) {
      return res.status(400).json({ message: "Project name must be at least 2 characters" });
    }

    const memberSet = new Set([String(req.user._id)]);
    if (Array.isArray(req.body?.members)) {
      for (const memberId of req.body.members) {
        if (!isValidObjectId(memberId)) {
          return res.status(400).json({ message: "Invalid member ID" });
        }
        memberSet.add(String(memberId));
      }
    }

    const created = await Project.create({
      name,
      description,
      owner: req.user._id,
      members: Array.from(memberSet)
    });

    const populated = await Project.findById(created._id)
      .populate("owner", "name email role")
      .populate("members", "name email role");

    return res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", validateObjectIdParam("id", "project"), async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate("owner", "name role")
      .populate("members", "name role");

    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }
    if (!canAccessProject(project, req.user)) {
      return res.status(403).json({ message: "Not authorized to view this project" });
    }

    return res.json(project);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", validateObjectIdParam("id", "project"), async (req, res, next) => {
  try {
    const { id } = req.params;

    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const isOwner = String(project.owner) === String(req.user._id);
    if (req.user.role !== "admin" && !isOwner) {
      return res.status(403).json({ message: "Not authorized to delete this project" });
    }

    const tasks = await Task.find({ project: project._id }).select("_id");
    const taskIds = tasks.map((t) => t._id);
    if (taskIds.length) {
      await Comment.deleteMany({ task: { $in: taskIds } });
      await Task.deleteMany({ _id: { $in: taskIds } });
    }
    await Project.deleteOne({ _id: project._id });

    return res.json({ message: "Project deleted", id });
  } catch (err) {
    next(err);
  }
});

export default router;
