const express = require('express');
const cors = require('cors');

const MAX_INCORRECT_ANSWERS = 5;

const SEED_QUESTIONS = [
  { id: 1, category: 'general', question: 'What is 2+2?', correct_answer: '4', incorrect_answers: ['3', '5', '22'] },
  {
    id: 2,
    category: 'history',
    question: 'Who was the first president of the USA?',
    correct_answer: 'George Washington',
    incorrect_answers: ['Abraham Lincoln', 'Thomas Jefferson', 'John Adams'],
  },
];

const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;

/**
 * Checks a request body and returns either { value } with trimmed fields or { errors }.
 */
function validateQuestion(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Request body must be a JSON object.'] };
  }

  const { category, question, correct_answer: correctAnswer, incorrect_answers: incorrectAnswers } = body;
  const errors = [];

  if (!isNonEmptyString(category)) errors.push('category must be a non-empty string.');
  if (!isNonEmptyString(question)) errors.push('question must be a non-empty string.');
  if (!isNonEmptyString(correctAnswer)) errors.push('correct_answer must be a non-empty string.');
  if (
    !Array.isArray(incorrectAnswers) ||
    incorrectAnswers.length === 0 ||
    incorrectAnswers.length > MAX_INCORRECT_ANSWERS ||
    !incorrectAnswers.every(isNonEmptyString)
  ) {
    errors.push(`incorrect_answers must be an array of 1 to ${MAX_INCORRECT_ANSWERS} non-empty strings.`);
  } else if (isNonEmptyString(correctAnswer) && incorrectAnswers.some((a) => a.trim() === correctAnswer.trim())) {
    errors.push('incorrect_answers must not contain the correct answer.');
  }

  if (errors.length > 0) return { errors };

  return {
    value: {
      category: category.trim().toLowerCase(),
      question: question.trim(),
      correct_answer: correctAnswer.trim(),
      incorrect_answers: incorrectAnswers.map((a) => a.trim()),
    },
  };
}

/** Returns a positive integer id from the URL, or null. */
function parseId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * A CRUD API for custom trivia questions, kept in memory.
 * Each call returns a fresh app with its own data, which keeps tests independent.
 */
function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const questions = SEED_QUESTIONS.map((q) => ({ ...q, incorrect_answers: [...q.incorrect_answers] }));
  // A counter, so an id is never reused, even after the newest question is deleted.
  let nextId = Math.max(...questions.map((q) => q.id)) + 1;

  const notFound = (res) => res.status(404).json({ error: 'Question not found' });

  app.get('/api/questions', (req, res) => {
    const { category } = req.query;
    if (category === undefined) return res.json(questions);
    if (typeof category !== 'string') {
      return res.status(400).json({ errors: ['category must be given once, as text.'] });
    }
    res.json(questions.filter((q) => q.category === category.trim().toLowerCase()));
  });

  app.get('/api/questions/:id', (req, res) => {
    const question = questions.find((q) => q.id === parseId(req.params.id));
    return question ? res.json(question) : notFound(res);
  });

  app.post('/api/questions', (req, res) => {
    const { value, errors } = validateQuestion(req.body);
    if (errors) return res.status(400).json({ errors });

    const created = { id: nextId++, ...value };
    questions.push(created);
    res.status(201).location(`/api/questions/${created.id}`).json(created);
  });

  app.put('/api/questions/:id', (req, res) => {
    const index = questions.findIndex((q) => q.id === parseId(req.params.id));
    if (index === -1) return notFound(res);

    const { value, errors } = validateQuestion(req.body);
    if (errors) return res.status(400).json({ errors });

    questions[index] = { id: questions[index].id, ...value };
    res.json(questions[index]);
  });

  app.delete('/api/questions/:id', (req, res) => {
    const index = questions.findIndex((q) => q.id === parseId(req.params.id));
    if (index === -1) return notFound(res);

    questions.splice(index, 1);
    res.status(204).end();
  });

  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

  // Express answers malformed JSON with an HTML page by default; keep every error JSON.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ errors: ['Request body must be valid JSON.'] });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

if (require.main === module) {
  // Port 3001 by default, so it can run next to the trivia game on 3000.
  const port = Number(process.env.PORT) || 3001;
  createApp().listen(port, () => {
    console.log(`Trivia questions REST API running at http://localhost:${port}`);
  });
}

module.exports = { createApp, validateQuestion };
