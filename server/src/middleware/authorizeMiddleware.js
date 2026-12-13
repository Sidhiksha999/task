/**
 * Check whether a user can access a project (admin, owner, or listed member).
 */
export function canAccessProject(project, user) {
  if (!project || !user) return false;
  if (user.role === "admin") return true;
  if (String(project.owner) === String(user._id)) return true;
  return (project.members || []).some((m) => String(m) === String(user._id));
}

/**
 * Check whether a user can access a task (project access, assignee, or creator).
 */
export function canAccessTask(task, project, user) {
  if (canAccessProject(project, user)) return true;
  if (!task || !user) return false;
  return (
    String(task.assignee) === String(user._id) ||
    String(task.createdBy) === String(user._id)
  );
}

/**
 * Express middleware restricting access to users with one of the allowed roles.
 */
export function requireRole(...roles) {
  const allowed = new Set(roles);
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }
    if (!allowed.has(req.user.role)) {
      return res.status(403).json({ message: "Insufficient permissions" });
    }
    return next();
  };
}
