import express from "express";
import Task from "../models/Task.js";
import Project from "../models/Project.js";
import Comment from "../models/Comment.js";
import User from "../models/User.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { canAccessProject, canAccessTask } from "../middleware/authorizeMiddleware.js";
import { isValidObjectId, validateObjectIdParam } from "../middleware/validateMiddleware.js";

const router = express.Router();

const VALID_STATUSES = new Set(["todo", "in-progress", "done"]);
const VALID_PRIORITIES = new Set(["low", "medium", "high"]);

router.use(requireAuth);

export { canAccessProject, canAccessTask };

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getAccessibleProjectIds(user) {
  const projects = await Project.find({
    $or: [{ owner: user._id }, { members: user._id }]
  }).select("_id");
  return projects.map((p) => p._id);
}

router.get("/", async (req, res, next) => {
  try {
    const clauses = [];
    if (req.user.role !== "admin") {
      const projectIds = await getAccessibleProjectIds(req.user);
      clauses.push({
        $or: [
          { project: { $in: projectIds } },
          { assignee: req.user._id },
          { createdBy: req.user._id }
        ]
      });
    }

    if (req.query?.status) {
      if (!VALID_STATUSES.has(req.query.status)) {
        return res.status(400).json({ message: "Invalid task status filter" });
      }
      clauses.push({ status: req.query.status });
    }
    if (req.query?.priority) {
      if (!VALID_PRIORITIES.has(req.query.priority)) {
        return res.status(400).json({ message: "Invalid task priority filter" });
      }
      clauses.push({ priority: req.query.priority });
    }
    if (req.query?.project) {
      if (!isValidObjectId(req.query.project)) {
        return res.status(400).json({ message: "Invalid project filter ID" });
      }
      clauses.push({ project: req.query.project });
    }
    if (typeof req.query?.search === "string" && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), "i");
      clauses.push({ $or: [{ title: regex }, { description: regex }] });
    }

    const filter = clauses.length === 0 ? {} : clauses.length === 1 ? clauses[0] : { $and: clauses };

    const tasks = await Task.find(filter)
      .populate("project", "name")
      .populate("assignee", "name role")
      .populate("createdBy", "name role")
      .sort({ createdAt: -1 });

    return res.json(tasks);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const projectId = req.body?.project;
    const status = req.body?.status ?? "todo";
    const priority = req.body?.priority ?? "medium";
    const assigneeId = req.body?.assignee || null;

    if (!title || title.length < 2) {
      return res.status(400).json({ message: "Task title must be at least 2 characters" });
    }
    if (!isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Valid project ID is required" });
    }
    if (!VALID_STATUSES.has(status)) {
      return res.status(400).json({ message: "Invalid task status" });
    }
    if (!VALID_PRIORITIES.has(priority)) {
      return res.status(400).json({ message: "Invalid task priority" });
    }

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }
    if (!canAccessProject(project, req.user)) {
      return res.status(403).json({ message: "Not authorized to add tasks to this project" });
    }

    if (assigneeId) {
      if (!isValidObjectId(assigneeId)) {
        return res.status(400).json({ message: "Invalid assignee ID" });
      }
      const assigneeUser = await User.findById(assigneeId).select("_id");
      if (!assigneeUser) {
        return res.status(404).json({ message: "Assignee user not found" });
      }
    }

    const created = await Task.create({
      title,
      description,
      status,
      priority,
      project: project._id,
      assignee: assigneeId,
      createdBy: req.user._id
    });

    const populated = await Task.findById(created._id)
      .populate("project", "name")
      .populate("assignee", "name role")
      .populate("createdBy", "name role");

    return res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
});

router.put("/:id", validateObjectIdParam("id", "task"), async (req, res, next) => {
  try {
    const { id } = req.params;

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    const project = await Project.findById(task.project);
    if (!canAccessTask(task, project, req.user)) {
      return res.status(403).json({ message: "Not authorized to update this task" });
    }

    if (req.body?.title !== undefined) {
      const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
      if (!title || title.length < 2) {
        return res.status(400).json({ message: "Task title must be at least 2 characters" });
      }
      task.title = title;
    }

    if (req.body?.description !== undefined) {
      task.description =
        typeof req.body.description === "string" ? req.body.description.trim() : "";
    }

    if (req.body?.status !== undefined) {
      if (!VALID_STATUSES.has(req.body.status)) {
        return res.status(400).json({ message: "Invalid task status" });
      }
      task.status = req.body.status;
    }

    if (req.body?.priority !== undefined) {
      if (!VALID_PRIORITIES.has(req.body.priority)) {
        return res.status(400).json({ message: "Invalid task priority" });
      }
      task.priority = req.body.priority;
    }

    if (req.body?.assignee !== undefined) {
      if (req.body.assignee === null || req.body.assignee === "") {
        task.assignee = null;
      } else {
        if (!isValidObjectId(req.body.assignee)) {
          return res.status(400).json({ message: "Invalid assignee ID" });
        }
        const assigneeUser = await User.findById(req.body.assignee).select("_id");
        if (!assigneeUser) {
          return res.status(404).json({ message: "Assignee user not found" });
        }
        task.assignee = assigneeUser._id;
      }
    }

    await task.save();

    const populated = await Task.findById(task._id)
      .populate("project", "name")
      .populate("assignee", "name role")
      .populate("createdBy", "name role");

    return res.json(populated);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", validateObjectIdParam("id", "task"), async (req, res, next) => {
  try {
    const { id } = req.params;

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    const project = await Project.findById(task.project);
    const isAdmin = req.user.role === "admin";
    const isCreator = String(task.createdBy) === String(req.user._id);
    const isProjectOwner = project && String(project.owner) === String(req.user._id);

    if (!isAdmin && !isCreator && !isProjectOwner) {
      return res.status(403).json({ message: "Not authorized to delete this task" });
    }

    await Comment.deleteMany({ task: task._id });
    await Task.deleteOne({ _id: task._id });

    return res.json({ message: "Task deleted", id });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/comments", validateObjectIdParam("id", "task"), async (req, res, next) => {
  try {
    const { id } = req.params;

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    const project = await Project.findById(task.project);
    if (!canAccessTask(task, project, req.user)) {
      return res.status(403).json({ message: "Not authorized to view comments for this task" });
    }

    const comments = await Comment.find({ task: task._id })
      .populate("author", "name role")
      .sort({ createdAt: 1 });

    return res.json(comments);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/comments", validateObjectIdParam("id", "task"), async (req, res, next) => {
  try {
    const { id } = req.params;

    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (!body) {
      return res.status(400).json({ message: "Comment body cannot be empty" });
    }

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    const project = await Project.findById(task.project);
    if (!canAccessTask(task, project, req.user)) {
      return res.status(403).json({ message: "Not authorized to comment on this task" });
    }

    const created = await Comment.create({
      task: task._id,
      author: req.user._id,
      body
    });

    const populated = await Comment.findById(created._id).populate("author", "name role");
    return res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
});

export default router;
