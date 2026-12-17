const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../RESTapi_Example');
const { listen } = require('./helpers');

const validQuestion = {
  category: '  Science ',
  question: ' What is H2O? ',
  correct_answer: 'Water',
  incorrect_answers: ['Salt', 'Air'],
};

describe('questions REST API', () => {
  let server;
  let api;

  beforeEach(async () => {
    server = await listen(createApp());
    api = (path, options = {}) =>
      fetch(`${server.baseUrl}${path}`, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...options.headers },
      });
  });

  afterEach(() => server.close());

  test('lists the seed questions and filters by category, ignoring case', async () => {
    const all = await (await api('/api/questions')).json();
    const history = await (await api('/api/questions?category=HISTORY')).json();

    assert.equal(all.length, 2);
    assert.deepEqual(history.map((q) => q.id), [2]);
  });

  test('rejects a repeated category parameter', async () => {
    const response = await api('/api/questions?category=a&category=b');
    assert.equal(response.status, 400);
  });

  test('gets one question, and 404s for unknown or malformed ids', async () => {
    assert.equal((await api('/api/questions/1')).status, 200);
    assert.equal((await api('/api/questions/999')).status, 404);
    assert.equal((await api('/api/questions/abc')).status, 404);
    assert.equal((await api('/api/questions/1.5')).status, 404);
  });

  test('creates a question with trimmed fields and a Location header', async () => {
    const response = await api('/api/questions', { method: 'POST', body: JSON.stringify(validQuestion) });
    const created = await response.json();

    assert.equal(response.status, 201);
    assert.equal(response.headers.get('location'), `/api/questions/${created.id}`);
    assert.deepEqual(created, {
      id: 3,
      category: 'science',
      question: 'What is H2O?',
      correct_answer: 'Water',
      incorrect_answers: ['Salt', 'Air'],
    });
  });

  const invalidBodies = {
    'missing fields': {},
    'blank question': { ...validQuestion, question: '   ' },
    'non-string category': { ...validQuestion, category: 42 },
    'empty incorrect answers': { ...validQuestion, incorrect_answers: [] },
    'non-string incorrect answer': { ...validQuestion, incorrect_answers: ['Salt', 7] },
    'correct answer listed as incorrect': { ...validQuestion, incorrect_answers: ['Water', 'Air'] },
    'array body': [validQuestion],
  };

  for (const [name, body] of Object.entries(invalidBodies)) {
    test(`rejects a question with ${name}`, async () => {
      const response = await api('/api/questions', { method: 'POST', body: JSON.stringify(body) });
      assert.equal(response.status, 400);
      assert.ok((await response.json()).errors.length > 0);
    });
  }

  test('answers malformed JSON with a JSON 400, not an HTML page', async () => {
    const response = await api('/api/questions', { method: 'POST', body: '{"category":' });
    assert.equal(response.status, 400);
    assert.match(response.headers.get('content-type'), /application\/json/);
  });

  test('replaces a question and keeps its id', async () => {
    const response = await api('/api/questions/1', { method: 'PUT', body: JSON.stringify(validQuestion) });
    const updated = await response.json();

    assert.equal(response.status, 200);
    assert.equal(updated.id, 1);
    assert.equal(updated.question, 'What is H2O?');
    assert.equal((await api('/api/questions/1', { method: 'PUT', body: '{}' })).status, 400);
    assert.equal((await api('/api/questions/999', { method: 'PUT', body: JSON.stringify(validQuestion) })).status, 404);
  });

  test('deletes a question', async () => {
    assert.equal((await api('/api/questions/1', { method: 'DELETE' })).status, 204);
    assert.equal((await api('/api/questions/1')).status, 404);
    assert.equal((await api('/api/questions/1', { method: 'DELETE' })).status, 404);
  });

  test('never reuses an id after the newest question is deleted', async () => {
    const first = await (await api('/api/questions', { method: 'POST', body: JSON.stringify(validQuestion) })).json();
    await api(`/api/questions/${first.id}`, { method: 'DELETE' });
    const second = await (await api('/api/questions', { method: 'POST', body: JSON.stringify(validQuestion) })).json();

    assert.notEqual(second.id, first.id);
  });

  test('answers unknown routes with JSON 404', async () => {
    const response = await api('/api/nope');
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Route not found' });
  });
});
