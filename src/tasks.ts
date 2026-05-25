import express from "express";
import { pool } from "./db";

const router = express.Router();

router.get("/", async (req, res) => {
  const result = await pool.query("SELECT * FROM tasks ORDER BY created_at DESC");
  res.json(result.rows);
});

router.post("/", async (req, res) => {
  const { title, description, completed } = req.body;

  if (!title) {
    return res.status(400).json({ error: "Title is required" });
  }

  const result = await pool.query(
    `INSERT INTO tasks (title, description, completed) VALUES ($1, $2, $3) RETURNING *`,
    [title, description || "", completed === true]
  );

  res.status(201).json(result.rows[0]);
});

router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { title, description, completed } = req.body;

  const result = await pool.query(
    `UPDATE tasks SET title = $1, description = $2, completed = $3 WHERE id = $4 RETURNING *`,
    [title, description || "", completed === true, id]
  );

  if (result.rowCount === 0) {
    return res.status(404).json({ error: "Task not found" });
  }

  res.json(result.rows[0]);
});

router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  const result = await pool.query("DELETE FROM tasks WHERE id = $1 RETURNING *", [id]);

  if (result.rowCount === 0) {
    return res.status(404).json({ error: "Task not found" });
  }

  res.json({ deleted: true });
});

export default router;
