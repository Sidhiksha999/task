import mongoose from "mongoose";
import dotenv from "dotenv";
import app from "./app.js";
import { validateEnv } from "./config/env.js";

dotenv.config();

const envCheck = validateEnv();
if (!envCheck.valid) {
  console.error(
    `Missing required environment variables: ${envCheck.missing.join(", ")}. Copy server/.env.example to server/.env and fill in the required values.`
  );
  process.exit(1);
}
for (const warning of envCheck.warnings) {
  console.warn(`Config warning: ${warning}`);
}

const port = process.env.PORT || 5000;
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    app.listen(port, () => console.log(`TaskFlow API listening on ${port}`));
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });
