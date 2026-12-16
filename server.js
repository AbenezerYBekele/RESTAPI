const path = require('node:path');
const express = require('express');

const OPEN_TRIVIA_URL = 'https://opentdb.com/api.php';
const UPSTREAM_TIMEOUT_MS = 5000;

// Category slugs used in our URLs, mapped to Open Trivia DB category ids.
const CATEGORIES = {
  general: { id: 9, label: 'General Knowledge' },
  history: { id: 23, label: 'History' },
  politics: { id: 24, label: 'Politics' },
  mythology: { id: 20, label: 'Mythology' },
  geography: { id: 22, label: 'Geography' },
};

/** Fisher-Yates shuffle. Unlike sort(() => Math.random() - 0.5), every order is equally likely. */
function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Turns an Open Trivia DB result (URL-encoded with encode=url3986) into plain text for the client. */
function toQuestion(result) {
  const correctAnswer = decodeURIComponent(result.correct_answer);
  const incorrectAnswers = result.incorrect_answers.map(decodeURIComponent);
  return {
    question: decodeURIComponent(result.question),
    difficulty: decodeURIComponent(result.difficulty),
    answers: shuffle([...incorrectAnswers, correctAnswer]),
    correctAnswer,
  };
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl] Replaced in tests so they never call the real service.
 */
function createApp({ fetchImpl = fetch } = {}) {
  const app = express();

  // Serves Trivia/index.html at "/" plus client.js.
  app.use(express.static(path.join(__dirname, 'Trivia')));

  app.get('/api/categories', (req, res) => {
    res.json(Object.entries(CATEGORIES).map(([slug, { label }]) => ({ slug, label })));
  });

  app.get('/api/trivia/:category', async (req, res) => {
    const slug = req.params.category;
    if (!Object.hasOwn(CATEGORIES, slug)) {
      return res.status(404).json({ error: `Unknown category "${slug}".` });
    }

    const url = `${OPEN_TRIVIA_URL}?amount=10&category=${CATEGORIES[slug].id}&type=multiple&encode=url3986`;
    let body;
    try {
      const upstream = await fetchImpl(url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
      if (!upstream.ok) {
        throw new Error(`Open Trivia DB returned HTTP ${upstream.status}`);
      }
      body = await upstream.json();
    } catch (error) {
      console.error(`Fetching ${slug} questions failed:`, error.message);
      return res.status(502).json({ error: 'Could not reach the trivia service. Please try again.' });
    }

    // Open Trivia DB allows one request every 5 seconds per IP and reports it with response_code 5.
    if (body.response_code === 5) {
      return res
        .status(503)
        .set('Retry-After', '5')
        .json({ error: 'The trivia service is busy. Please wait a few seconds and try again.' });
    }

    if (body.response_code !== 0 || !Array.isArray(body.results) || body.results.length === 0) {
      console.error(`Open Trivia DB returned response_code ${body.response_code} for ${slug}`);
      return res.status(502).json({ error: 'The trivia service returned no questions. Please try again.' });
    }

    res.json({ category: slug, questions: body.results.map(toQuestion) });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, () => {
    console.log(`Trivia game running at http://localhost:${port}`);
  });
}

module.exports = { createApp, shuffle, CATEGORIES };
