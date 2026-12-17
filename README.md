# Trivia Game & Example REST API

[![CI](https://github.com/AbenezerYBekele/RESTAPI/actions/workflows/ci.yml/badge.svg)](https://github.com/AbenezerYBekele/RESTAPI/actions/workflows/ci.yml)

Two small Node.js + Express projects in one repository:

1. **A trivia game.** A browser front end and an Express server that fetches questions from the [Open Trivia Database](https://opentdb.com/) for the category you pick.
2. **An example CRUD REST API** (`RESTapi_Example.js`) for managing your own trivia questions, with input validation. It is independent of the game.

<img width="324" height="392" alt="Screenshot 2026-07-06 220028" src="https://github.com/user-attachments/assets/e7a3979a-260a-4cfc-a172-0bc9d1225684" />
<img width="324" height="391" alt="Screenshot 2026-07-06 220118" src="https://github.com/user-attachments/assets/22956aee-f21d-41bd-9316-7abec5befe1b" />
<img width="319" height="379" alt="Screenshot 2026-07-06 220206" src="https://github.com/user-attachments/assets/155f474a-d9ee-43b5-91cf-967b8bb54e88" />

**Stack:** Node.js 20+ · Express 5 · vanilla JavaScript · `node:test` · GitHub Actions

## Getting started

```bash
git clone https://github.com/AbenezerYBekele/RESTAPI.git
cd RESTAPI
npm install
```

### Play the trivia game

```bash
npm start
```

Open http://localhost:3000, pick a category and press **Start Game**. After you submit, the game shows your score, the right answers, and which of your answers were wrong.

### Run the example CRUD API

```bash
npm run start:api
```

It listens on http://localhost:3001, so it can run next to the game. Try it with curl or Postman:

```bash
curl -X POST http://localhost:3001/api/questions \
  -H "Content-Type: application/json" \
  -d '{"category":"science","question":"What is H2O?","correct_answer":"Water","incorrect_answers":["Salt","Air"]}'
```

Both servers read the `PORT` environment variable if you need another port.

### Run the tests

```bash
npm test
```

## API reference

### Trivia game server (`server.js`)

| Method | Endpoint | Description |
| :-- | :-- | :-- |
| `GET` | `/api/categories` | The playable categories: `[{ slug, label }]` |
| `GET` | `/api/trivia/:category` | 10 questions: `{ category, questions: [{ question, difficulty, answers, correctAnswer }] }` |

Categories: `general`, `history`, `politics`, `mythology`, `geography`. An unknown category returns `404`. If the Open Trivia Database is unreachable, the server returns `502`. If it is rate-limiting (it allows one request every 5 seconds), the server returns `503` with a `Retry-After` header.

### Example CRUD API (`RESTapi_Example.js`)

| Method | Endpoint | Description |
| :-- | :-- | :-- |
| `GET` | `/api/questions` | All questions. Optional `?category=` filter (case-insensitive) |
| `GET` | `/api/questions/:id` | One question |
| `POST` | `/api/questions` | Create a question. Returns `201` and a `Location` header |
| `PUT` | `/api/questions/:id` | Replace a question |
| `DELETE` | `/api/questions/:id` | Delete a question. Returns `204` |

A question looks like `{ "category", "question", "correct_answer", "incorrect_answers": [1 to 5 strings] }`. Invalid input returns `400` with an `errors` array that explains each problem. Unknown ids return `404`. Every error, including malformed JSON, is returned as JSON.

Data is kept in memory, so it resets when the server restarts.

## How it works

- **The server cleans up the data.** It asks Open Trivia DB for URL-encoded text, decodes it, and shuffles the answers before sending them. The browser receives plain strings.
- **No HTML injection.** The front end builds the quiz with DOM methods and `textContent`, so text from the trivia service is always shown as text, never run as HTML.
- **Unbiased shuffling.** Answers are shuffled with Fisher-Yates. The common `array.sort(() => Math.random() - 0.5)` trick makes some orders more likely than others.
- **Ids are never reused.** The CRUD API uses a counter rather than "highest id + 1", so deleting the newest question and creating another can't give two different questions the same id.
- **Testable by design.** Both files export a `createApp()` function. The tests start a fresh app on a free port and replace the trivia service with a fake, so they never touch the network.

## Project structure

```
server.js              Trivia game server (Express) and static file hosting
Trivia/index.html      Game page
Trivia/client.js       Game logic in the browser
RESTapi_Example.js     Standalone CRUD API for custom questions
test/                  Tests for both servers (node:test)
```
