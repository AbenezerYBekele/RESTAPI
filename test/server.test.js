const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createApp, shuffle } = require('../server');
const { listen } = require('./helpers');

const enc = encodeURIComponent;

/** An Open Trivia DB response, URL-encoded the way the server asks for it (encode=url3986). */
function openTriviaResponse(count = 10) {
  return {
    response_code: 0,
    results: Array.from({ length: count }, (_, i) => ({
      type: 'multiple',
      difficulty: 'easy',
      category: enc('History'),
      question: enc(`Who said "veni, vidi, vici" <${i}>?`),
      correct_answer: enc('Julius Caesar'),
      incorrect_answers: [enc('Nero'), enc('Augustus'), enc('Cicero & co')],
    })),
  };
}

function fakeFetch(handler) {
  const calls = [];
  const impl = async (url) => {
    calls.push(url);
    return handler(url);
  };
  return { impl, calls };
}

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });

async function startWith(handler) {
  const fake = fakeFetch(handler);
  const server = await listen(createApp({ fetchImpl: fake.impl }));
  return { ...server, calls: fake.calls };
}

describe('trivia server', () => {
  test('lists the categories', async () => {
    const server = await startWith(() => jsonResponse(openTriviaResponse()));
    try {
      const response = await fetch(`${server.baseUrl}/api/categories`);
      const categories = await response.json();
      assert.equal(response.status, 200);
      assert.deepEqual(
        categories.map((c) => c.slug),
        ['general', 'history', 'politics', 'mythology', 'geography'],
      );
    } finally {
      await server.close();
    }
  });

  test('returns decoded questions for the requested category', async () => {
    const server = await startWith(() => jsonResponse(openTriviaResponse()));
    try {
      const response = await fetch(`${server.baseUrl}/api/trivia/history`);
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.category, 'history');
      assert.equal(body.questions.length, 10);

      const [first] = body.questions;
      assert.equal(first.question, 'Who said "veni, vidi, vici" <0>?');
      assert.equal(first.correctAnswer, 'Julius Caesar');
      assert.deepEqual([...first.answers].sort(), ['Augustus', 'Cicero & co', 'Julius Caesar', 'Nero']);

      // The chosen category decides which Open Trivia DB category is requested.
      const url = new URL(server.calls[0]);
      assert.equal(url.searchParams.get('category'), '23');
      assert.equal(url.searchParams.get('encode'), 'url3986');
    } finally {
      await server.close();
    }
  });

  for (const slug of ['unknown', 'constructor', '__proto__']) {
    test(`rejects the unknown category "${slug}" without calling the trivia service`, async () => {
      const server = await startWith(() => jsonResponse(openTriviaResponse()));
      try {
        const response = await fetch(`${server.baseUrl}/api/trivia/${slug}`);
        assert.equal(response.status, 404);
        assert.equal(server.calls.length, 0);
      } finally {
        await server.close();
      }
    });
  }

  test('reports the trivia service rate limit as 503 with Retry-After', async () => {
    const server = await startWith(() => jsonResponse({ response_code: 5, results: [] }));
    try {
      const response = await fetch(`${server.baseUrl}/api/trivia/general`);
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('retry-after'), '5');
      assert.match((await response.json()).error, /busy/);
    } finally {
      await server.close();
    }
  });

  test('answers 502 when the trivia service is unreachable or fails', async () => {
    const failures = [
      () => {
        throw new TypeError('fetch failed');
      },
      () => jsonResponse({}, 500),
      () => jsonResponse({ response_code: 1, results: [] }),
    ];

    for (const failure of failures) {
      const server = await startWith(failure);
      try {
        const response = await fetch(`${server.baseUrl}/api/trivia/general`);
        assert.equal(response.status, 502);
        assert.ok((await response.json()).error);
      } finally {
        await server.close();
      }
    }
  });

  test('serves the game page at /', async () => {
    const server = await startWith(() => jsonResponse(openTriviaResponse()));
    try {
      const response = await fetch(`${server.baseUrl}/`);
      assert.equal(response.status, 200);
      assert.match(await response.text(), /<title>Trivia Game<\/title>/);
    } finally {
      await server.close();
    }
  });
});

describe('shuffle', () => {
  test('keeps every item and does not change the input', () => {
    const input = [1, 2, 3, 4];
    const output = shuffle(input);
    assert.deepEqual([...output].sort(), [1, 2, 3, 4]);
    assert.deepEqual(input, [1, 2, 3, 4]);
  });

  test('produces every order of three items about equally often', () => {
    const counts = new Map();
    const runs = 60000;
    for (let i = 0; i < runs; i++) {
      const key = shuffle(['a', 'b', 'c']).join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    assert.equal(counts.size, 6);
    for (const count of counts.values()) {
      // Each of the 6 orders is expected 10000 times; allow a generous 10% either way.
      assert.ok(count > 9000 && count < 11000, `count ${count} is far from 10000`);
    }
  });
});
