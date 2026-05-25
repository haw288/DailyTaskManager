# Daily Task Manager

A simple task management API built with Node.js, Express, TypeScript, and PostgreSQL.

## Setup

1. Copy `.env.example` to `.env`.
2. Update `DATABASE_URL` with your PostgreSQL credentials.
3. Install dependencies:

```bash
npm install
```

4. Start in development mode:

```bash
npm run dev
```

5. The server runs on `http://localhost:4000` by default.

## API Endpoints

- `GET /tasks` - List all tasks
- `POST /tasks` - Create a new task
- `PUT /tasks/:id` - Update a task
- `DELETE /tasks/:id` - Remove a task

## Task JSON Example

```json
{
  "title": "Buy groceries",
  "description": "Milk, bread, eggs",
  "completed": false
}
```
