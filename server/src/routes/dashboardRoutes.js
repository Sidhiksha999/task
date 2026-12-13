import express from "express";
import Task from "../models/Task.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { getAccessibleProjectIds } from "./taskRoutes.js";

const router = express.Router();

router.use(requireAuth);

export function computeDashboardStats(tasks) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "done").length;
  const inProgress = tasks.filter((t) => t.status === "in-progress").length;
  const todo = tasks.filter((t) => t.status === "todo").length;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    inProgress,
    todo,
    completionRate
  };
}

router.get("/", async (req, res, next) => {
  try {
    let filter = {};
    if (req.user.role !== "admin") {
      const projectIds = await getAccessibleProjectIds(req.user);
      filter = {
        $or: [
          { project: { $in: projectIds } },
          { assignee: req.user._id },
          { createdBy: req.user._id }
        ]
      };
    }

    const tasks = await Task.find(filter).select("status");
    return res.json(computeDashboardStats(tasks));
  } catch (err) {
    next(err);
  }
});

export default router;
