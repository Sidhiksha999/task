import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import api, { setUnauthorizedHandler } from "./api";

function AuthCard({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === "register";

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
  }

  async function submit(e) {
    e.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();
    if (isRegister && trimmedName.length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (isRegister && password.trim().length < 6) {
      setError("Password must be at least 6 non-whitespace characters.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const endpoint = isRegister ? "/auth/register" : "/auth/login";
      const payload = isRegister
        ? { name: trimmedName, email: trimmedEmail, password }
        : { email: trimmedEmail, password };

      const { data } = await api.post(endpoint, payload);
      if (!data?.user?._id) {
        setError("Unexpected server response. Please try again.");
        return;
      }
      onLogin(data.user);
    } catch (err) {
      if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else if (!err.response) {
        setError(
          `Unable to reach the API server (${api.defaults.baseURL}) from ${window.location.origin}. Ensure the backend is running and CLIENT_URL allows this origin.`
        );
      } else {
        setError(isRegister ? `Registration failed (HTTP ${err.response.status})` : `Login failed (HTTP ${err.response.status})`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-card">
      <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
        <button
          type="button"
          role="tab"
          aria-selected={!isRegister}
          className={!isRegister ? "" : "secondary"}
          onClick={() => switchMode("login")}
          disabled={submitting}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isRegister}
          className={isRegister ? "" : "secondary"}
          onClick={() => switchMode("register")}
          disabled={submitting}
        >
          Create account
        </button>
      </div>
      <h1>{isRegister ? "Join TaskFlow" : "Welcome to TaskFlow"}</h1>
      <p>{isRegister ? "Create an account to collaborate on projects." : "Sign in to manage your projects."}</p>
      <form onSubmit={submit}>
        {isRegister && (
          <label>
            Full name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              required
              disabled={submitting}
            />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={submitting}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={isRegister ? 6 : 1}
            required
            disabled={submitting}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={submitting}>
          {submitting ? (isRegister ? "Creating account..." : "Signing in...") : isRegister ? "Create account" : "Sign in"}
        </button>
      </form>
      <small>Training demo: admin@taskflow.local / Admin123!</small>
    </div>
  );
}

function Dashboard({ user }) {
  const [stats, setStats] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // New task state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [project, setProject] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState("medium");
  const [submittingTask, setSubmittingTask] = useState(false);

  // New project state
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [submittingProject, setSubmittingProject] = useState(false);
  const [busyProjectId, setBusyProjectId] = useState(null);

  // Task filters, edit & comments state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [busyTaskId, setBusyTaskId] = useState(null);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [openCommentsTaskId, setOpenCommentsTaskId] = useState(null);
  const [commentsByTask, setCommentsByTask] = useState({});
  const [loadingCommentsTaskId, setLoadingCommentsTaskId] = useState(null);
  const [commentDrafts, setCommentDrafts] = useState({});
  const [submittingCommentTaskId, setSubmittingCommentTaskId] = useState(null);

  const mountedRef = useRef(true);
  const refreshSeqRef = useRef(0);

  // Preserves historical Dashboard refresh optimization: only fetch projects/users when needed.
  const refreshDashboard = useCallback(async (includeWorkspaceMeta = false) => {
    const seq = ++refreshSeqRef.current;
    try {
      const requests = [api.get("/dashboard"), api.get("/tasks")];
      if (includeWorkspaceMeta) {
        requests.push(api.get("/projects"), api.get("/auth/users"));
      }

      const [statsRes, tasksRes, projectsRes, usersRes] = await Promise.all(requests);
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;

      setStats(statsRes.data);
      setTasks(tasksRes.data);
      if (projectsRes) {
        setProjects(projectsRes.data);
        setProject((prev) => {
          const stillExists = projectsRes.data.some((p) => p._id === prev);
          if (stillExists) return prev;
          return projectsRes.data.length ? projectsRes.data[0]._id : "";
        });
      }
      if (usersRes) {
        setUsers(usersRes.data);
      }
      setError("");
    } catch (err) {
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      setError(err.response?.data?.message || "Could not load dashboard");
    } finally {
      if (mountedRef.current && seq === refreshSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    refreshDashboard(true);
    return () => {
      mountedRef.current = false;
    };
  }, [refreshDashboard]);

  async function addTask(e) {
    e.preventDefault();
    if (submittingTask) return;
    if (!project) {
      setError("Please create or select a project before adding a task.");
      return;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setError("Task title must be at least 2 characters.");
      return;
    }

    setError("");
    setSubmittingTask(true);
    try {
      await api.post("/tasks", {
        title: trimmedTitle,
        description: description.trim(),
        project,
        assignee: assignee || null,
        priority
      });
      setTitle("");
      setDescription("");
      setAssignee("");
      setPriority("medium");
      await refreshDashboard(false);
    } catch (err) {
      setError(err.response?.data?.message || "Could not create task");
    } finally {
      setSubmittingTask(false);
    }
  }

  async function addProject(e) {
    e.preventDefault();
    if (submittingProject) return;
    const trimmedName = projectName.trim();
    if (trimmedName.length < 2) {
      setError("Project name must be at least 2 characters.");
      return;
    }

    setError("");
    setSubmittingProject(true);
    try {
      const { data: created } = await api.post("/projects", {
        name: trimmedName,
        description: projectDescription.trim()
      });
      setProjectName("");
      setProjectDescription("");
      if (created?._id) {
        setProject(created._id);
      }
      await refreshDashboard(true);
    } catch (err) {
      setError(err.response?.data?.message || "Could not create project");
    } finally {
      setSubmittingProject(false);
    }
  }

  async function removeProject(projectId) {
    if (busyProjectId === projectId) return;
    setError("");
    setBusyProjectId(projectId);
    try {
      await api.delete(`/projects/${projectId}`);
      if (projectFilter === projectId) {
        setProjectFilter("all");
      }
      await refreshDashboard(true);
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete project");
    } finally {
      setBusyProjectId(null);
    }
  }

  function startEditingTask(task) {
    setError("");
    setEditingTaskId(task._id);
    setEditTitle(task.title || "");
    setEditDescription(task.description || "");
  }

  function cancelEditingTask() {
    setEditingTaskId(null);
    setEditTitle("");
    setEditDescription("");
  }

  async function saveTaskEdit(e, taskId) {
    e.preventDefault();
    if (busyTaskId === taskId) return;
    const trimmedTitle = editTitle.trim();
    if (trimmedTitle.length < 2) {
      setError("Task title must be at least 2 characters.");
      return;
    }

    const updated = await updateTask(taskId, {
      title: trimmedTitle,
      description: editDescription.trim()
    });
    if (updated) {
      cancelEditingTask();
    }
  }

  async function updateTask(taskId, updates) {
    if (busyTaskId === taskId) return false;
    setError("");
    setBusyTaskId(taskId);
    try {
      await api.put(`/tasks/${taskId}`, updates);
      await refreshDashboard(false);
      return true;
    } catch (err) {
      setError(err.response?.data?.message || "Could not update task");
      return false;
    } finally {
      setBusyTaskId(null);
    }
  }

  async function completeTask(task) {
    if (task.status === "done") return;
    await updateTask(task._id, { status: "done" });
  }

  async function removeTask(id) {
    if (busyTaskId === id) return;
    setError("");
    setBusyTaskId(id);
    try {
      await api.delete(`/tasks/${id}`);
      if (openCommentsTaskId === id) {
        setOpenCommentsTaskId(null);
      }
      if (editingTaskId === id) {
        cancelEditingTask();
      }
      await refreshDashboard(false);
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete task");
    } finally {
      setBusyTaskId(null);
    }
  }

  async function toggleComments(taskId) {
    if (openCommentsTaskId === taskId) {
      setOpenCommentsTaskId(null);
      return;
    }

    setOpenCommentsTaskId(taskId);
    setLoadingCommentsTaskId(taskId);
    setError("");
    try {
      const { data } = await api.get(`/tasks/${taskId}/comments`);
      setCommentsByTask((prev) => ({ ...prev, [taskId]: data }));
    } catch (err) {
      setError(err.response?.data?.message || "Could not load comments");
    } finally {
      setLoadingCommentsTaskId(null);
    }
  }

  async function submitComment(e, taskId) {
    e.preventDefault();
    if (submittingCommentTaskId === taskId) return;
    const body = (commentDrafts[taskId] || "").trim();
    if (!body) {
      setError("Comment cannot be empty.");
      return;
    }

    setError("");
    setSubmittingCommentTaskId(taskId);
    try {
      const { data: created } = await api.post(`/tasks/${taskId}/comments`, { body });
      setCommentsByTask((prev) => ({
        ...prev,
        [taskId]: [...(prev[taskId] || []), created]
      }));
      setCommentDrafts((prev) => ({ ...prev, [taskId]: "" }));
    } catch (err) {
      setError(err.response?.data?.message || "Could not post comment");
    } finally {
      setSubmittingCommentTaskId(null);
    }
  }

  const taskCountByProject = useMemo(() => {
    const counts = {};
    for (const t of tasks) {
      const pid = t.project?._id || t.project;
      if (pid) counts[pid] = (counts[pid] || 0) + 1;
    }
    return counts;
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (priorityFilter !== "all" && (t.priority || "medium") !== priorityFilter) return false;
      const taskProjectId = t.project?._id || t.project || "";
      if (projectFilter !== "all" && taskProjectId !== projectFilter) return false;
      if (!query) return true;
      const titleMatch = (t.title || "").toLowerCase().includes(query);
      const descMatch = (t.description || "").toLowerCase().includes(query);
      return titleMatch || descMatch;
    });
  }, [tasks, search, statusFilter, priorityFilter, projectFilter]);

  if (loading) {
    return (
      <main className="container">
        <div className="loading-screen">Loading workspace...</div>
      </main>
    );
  }

  return (
    <main className="container">
      <section className="hero">
        <div>
          <p className="eyebrow">WORKSPACE OVERVIEW</p>
          <h1>Your work, in one place.</h1>
          <p>Plan projects, track tasks and keep your team moving.</p>
        </div>
        <div className="hero-mark">TF</div>
      </section>

      {error && <p className="error">{error}</p>}

      <section className="stats">
        <div className="stat">
          <span>Total tasks</span>
          <strong>{stats?.total ?? 0}</strong>
        </div>
        <div className="stat">
          <span>Completed</span>
          <strong>{stats?.completed ?? 0}</strong>
        </div>
        <div className="stat">
          <span>In progress</span>
          <strong>{stats?.inProgress ?? 0}</strong>
        </div>
        <div className="stat">
          <span>Completion</span>
          <strong>{stats?.completionRate ?? 0}%</strong>
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="eyebrow">TASK MANAGEMENT</p>
            <h2>Tasks</h2>
          </div>
          <div className="task-filters">
            <input
              className="search"
              placeholder="Search tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="todo">Todo</option>
              <option value="in-progress">In progress</option>
              <option value="done">Done</option>
            </select>
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="all">All priorities</option>
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
            <select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            >
              <option value="all">All projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form className="new-task" onSubmit={addTask}>
          <input
            placeholder="What needs to be done?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            minLength={2}
            required
            disabled={submittingTask}
          />
          <input
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={submittingTask}
          />
          <select
            aria-label="Task project"
            value={project}
            onChange={(e) => setProject(e.target.value)}
            disabled={submittingTask || !projects.length}
          >
            {projects.length === 0 ? (
              <option value="">No projects available</option>
            ) : (
              projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))
            )}
          </select>
          <select
            aria-label="Task assignee"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            disabled={submittingTask}
          >
            <option value="">Unassigned</option>
            {users.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Task priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            disabled={submittingTask}
          >
            <option value="low">Low priority</option>
            <option value="medium">Medium priority</option>
            <option value="high">High priority</option>
          </select>
          <button type="submit" disabled={submittingTask || !projects.length}>
            {submittingTask ? "Adding..." : "Add task"}
          </button>
        </form>

        <div className="task-list">
          {visibleTasks.map((task) => {
            const isBusy = busyTaskId === task._id;
            const isEditing = editingTaskId === task._id;
            const isCommentsOpen = openCommentsTaskId === task._id;
            const taskComments = commentsByTask[task._id] || [];

            return (
              <div className="task-group" key={task._id}>
                <article className="task">
                  <div>
                    {isEditing ? (
                      <form className="task-edit-form" onSubmit={(e) => saveTaskEdit(e, task._id)}>
                        <input
                          aria-label="Edit task title"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          minLength={2}
                          required
                          disabled={isBusy}
                        />
                        <input
                          aria-label="Edit task description"
                          placeholder="Task description (optional)"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          disabled={isBusy}
                        />
                        <div className="task-edit-actions">
                          <button type="submit" disabled={isBusy}>
                            {isBusy ? "Saving..." : "Save"}
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            onClick={cancelEditingTask}
                            disabled={isBusy}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <strong>{task.title}</strong>
                        {task.description && <p className="task-desc">{task.description}</p>}
                        <p>
                          {task.project?.name || "Project"} · {task.assignee?.name || "Unassigned"} ·{" "}
                          <span className={`priority ${task.priority || "medium"}`}>
                            {task.priority || "medium"}
                          </span>
                        </p>
                      </>
                    )}
                  </div>

                  <div className="task-controls">
                    <select
                      aria-label={`Assignee for ${task.title}`}
                      value={task.assignee?._id || ""}
                      onChange={(e) =>
                        updateTask(task._id, { assignee: e.target.value || null })
                      }
                      disabled={isBusy}
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Priority for ${task.title}`}
                      value={task.priority || "medium"}
                      onChange={(e) => updateTask(task._id, { priority: e.target.value })}
                      disabled={isBusy}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                    <select
                      aria-label={`Status for ${task.title}`}
                      className={`status-select ${task.status}`}
                      value={task.status}
                      onChange={(e) => updateTask(task._id, { status: e.target.value })}
                      disabled={isBusy}
                    >
                      <option value="todo">todo</option>
                      <option value="in-progress">in-progress</option>
                      <option value="done">done</option>
                    </select>
                  </div>

                  <div className="actions">
                    {!isEditing && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => startEditingTask(task)}
                        disabled={isBusy}
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => toggleComments(task._id)}
                      disabled={isBusy}
                    >
                      {isCommentsOpen ? "Hide comments" : "Comments"}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => completeTask(task)}
                      disabled={isBusy || task.status === "done"}
                    >
                      {task.status === "done" ? "Done" : "Complete"}
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => removeTask(task._id)}
                      disabled={isBusy}
                    >
                      {isBusy ? "Working..." : "Delete"}
                    </button>
                  </div>
                </article>

                {isCommentsOpen && (
                  <div className="comments-box">
                    {loadingCommentsTaskId === task._id ? (
                      <p className="comment-meta">Loading comments...</p>
                    ) : taskComments.length === 0 ? (
                      <p className="comment-meta">No comments yet.</p>
                    ) : (
                      <ul className="comment-list">
                        {taskComments.map((c) => (
                          <li key={c._id}>
                            <strong>{c.author?.name || "User"}:</strong> {c.body}
                            {c.createdAt && (
                              <span className="comment-time">
                                {" "}
                                · {new Date(c.createdAt).toLocaleString()}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    <form className="comment-form" onSubmit={(e) => submitComment(e, task._id)}>
                      <input
                        placeholder="Write a comment..."
                        value={commentDrafts[task._id] || ""}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({
                            ...prev,
                            [task._id]: e.target.value
                          }))
                        }
                        required
                        disabled={submittingCommentTaskId === task._id}
                      />
                      <button
                        type="submit"
                        disabled={submittingCommentTaskId === task._id}
                      >
                        {submittingCommentTaskId === task._id ? "Posting..." : "Post"}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
          {!visibleTasks.length && (
            <p className="empty">
              {tasks.length ? "No tasks match your current filters." : "No tasks found."}
            </p>
          )}
        </div>
      </section>

      <section className="panel projects">
        <p className="eyebrow">YOUR WORKSPACES</p>
        <h2>Projects</h2>
        <form className="new-project" onSubmit={addProject}>
          <input
            placeholder="New project name"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            minLength={2}
            required
            disabled={submittingProject}
          />
          <input
            placeholder="Description (optional)"
            value={projectDescription}
            onChange={(e) => setProjectDescription(e.target.value)}
            disabled={submittingProject}
          />
          <button type="submit" disabled={submittingProject}>
            {submittingProject ? "Creating..." : "Create project"}
          </button>
        </form>
        {projects.map((p) => {
          const canDeleteProject =
            user?.role === "admin" || String(p.owner?._id || p.owner) === String(user?._id);
          const isProjectBusy = busyProjectId === p._id;
          const memberNames = (p.members || []).map((m) => m.name).filter(Boolean);
          return (
            <div className="project-row" key={p._id}>
              <div>
                <strong>{p.name}</strong>
                <p>{p.description || "No description"}</p>
                <p>
                  {taskCountByProject[p._id] || 0} tasks · {p.members?.length || 1} members
                  {memberNames.length ? ` (${memberNames.join(", ")})` : ""}
                </p>
              </div>
              <div className="project-actions">
                <span>Owner: {p.owner?.name || "Owner"}</span>
                {canDeleteProject && (
                  <button
                    type="button"
                    className="danger"
                    onClick={() => removeProject(p._id)}
                    disabled={isProjectBusy}
                  >
                    {isProjectBusy ? "Deleting..." : "Delete"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!projects.length && <p className="empty">No projects yet.</p>}
      </section>
    </main>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      navigate("/");
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function restoreSession() {
      try {
        const { data } = await api.get("/auth/me", { signal: controller.signal });
        if (!cancelled && data?._id) {
          setUser(data);
        }
      } catch {
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  async function logout() {
    try {
      await api.post("/auth/logout");
    } catch {
      // Clear local UI state even if the network request fails.
    } finally {
      setUser(null);
      navigate("/");
    }
  }

  if (loading) return <div className="loading-screen">Loading TaskFlow...</div>;

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          <span>TF</span> TaskFlow
        </Link>
        <div className="top-actions">
          {user ? (
            <>
              <span className="user-label">
                {user.name} · {user.role}
              </span>
              <button type="button" className="secondary" onClick={logout}>
                Sign out
              </button>
            </>
          ) : (
            <span className="user-label">Codebase Detective Challenge</span>
          )}
        </div>
      </header>
      <Routes>
        <Route
          path="/"
          element={user ? <Dashboard user={user} /> : <AuthCard onLogin={setUser} />}
        />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </>
  );
}
