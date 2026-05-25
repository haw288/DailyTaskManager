import express from "express";
import dotenv from "dotenv";
import path from "path";
import { pool } from "./db";
import tasksRouter from "./tasks";
import redmineRouter from "./redmine";
import exportRouter from "./export";

dotenv.config();

const app = express();
const port = process.env.PORT ? Number(process.env.PORT) : 4000;

app.use(express.json());
app.use("/tasks", tasksRouter);
app.use("/redmine", redmineRouter);
app.use("/export", exportRouter);

// Serve static web UI from the public folder (works in dev and production)
const publicDir = path.join(__dirname, "..", "public");
app.use(express.static(publicDir));

// For any other route, serve the SPA index.html (lets the client handle routing)
app.get("*", (req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      completed BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
    )
  `);
}

async function start() {
  try {
    await initDb();
    app.listen(port, () => {
      console.log(`Server listening on http://localhost:${port}`);
    });
  } catch (error) {
    console.error("Failed to start server", error);
    process.exit(1);
  }
}

start();
