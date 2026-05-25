import express from "express";
import { pool } from "./db";

const router = express.Router();

// Proxy & import Redmine time entries as tasks
router.get("/import", async (req, res) => {
  const url = "https://ticket.gicjp.com/time_entries?query_id=7";

  try {
    // Use global fetch (Node 18+). If your Node version doesn't support it, install node-fetch.
    const resp = await fetch(url, { headers: { Accept: "application/json" } });

    if (!resp.ok) {
      const text = await resp.text();
      return res.status(resp.status).send(text);
    }

    const data = await resp.json();

    // Expecting Redmine structure with `time_entries` array
    const entries = Array.isArray(data.time_entries) ? data.time_entries : [];

    const inserted: any[] = [];

    for (const e of entries) {
      const title = e.issue && e.issue.subject ? String(e.issue.subject) : (e.comments ? String(e.comments).slice(0, 80) : "Redmine entry");
      const description = e.comments ? String(e.comments) : "";

      const result = await pool.query(
        `INSERT INTO tasks (title, description, completed) VALUES ($1, $2, $3) RETURNING *`,
        [title, description, false]
      );

      inserted.push(result.rows[0]);
    }

    res.json(inserted);
  } catch (error: any) {
    res.status(500).json({ error: error.message || String(error) });
  }
});

export default router;
