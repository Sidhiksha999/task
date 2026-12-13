export function getAllowedOrigins(clientUrl = process.env.CLIENT_URL) {
  const raw = clientUrl || "http://localhost:5173";
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function validateEnv(env = process.env) {
  const required = ["MONGO_URI", "JWT_SECRET"];
  const missing = required.filter((key) => {
    const val = env[key];
    return typeof val !== "string" || val.trim().length === 0;
  });

  const warnings = [];
  if (env.JWT_SECRET === "replace-this-local-training-secret") {
    warnings.push("JWT_SECRET is still set to the example placeholder value.");
  }

  return {
    valid: missing.length === 0,
    missing,
    warnings
  };
}
