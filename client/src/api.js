import axios from "axios";

let onUnauthorized = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorized = typeof handler === "function" ? handler : null;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true
});

const AUTH_EXEMPT_PATHS = ["/auth/login", "/auth/register", "/auth/logout", "/auth/me"];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";
    const isAuthProbe = AUTH_EXEMPT_PATHS.some((path) => url.includes(path));

    if (status === 401 && !isAuthProbe && onUnauthorized) {
      onUnauthorized();
    }
    return Promise.reject(error);
  }
);

export default api;
