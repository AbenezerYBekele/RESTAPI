// Trivia game front end. Talks to server.js:
//   GET /api/categories          -> [{ slug, label }]
//   GET /api/trivia/:category    -> { category, questions: [{ question, answers, correctAnswer }] }
// All text from the trivia service is inserted with textContent, never innerHTML.

const homeScreen = document.getElementById('homeScreen');
const quizScreen = document.getElementById('quizScreen');
const categorySelect = document.getElementById('categorySelect');
const startBtn = document.getElementById('startBtn');
const homeMessage = document.getElementById('homeMessage');
const quizTitle = document.getElementById('quizTitle');
const quizForm = document.getElementById('quizForm');
const quizContainer = document.getElementById('quizContainer');
const submitBtn = document.getElementById('submitBtn');
const resultDiv = document.getElementById('result');
const backBtn = document.getElementById('backBtn');

let questions = [];

async function getJson(url) {
  const response = await fetch(url);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || `Request failed (HTTP ${response.status}).`);
  }
  return body;
}

function showScreen(screen) {
  homeScreen.classList.toggle('hidden', screen !== homeScreen);
  quizScreen.classList.toggle('hidden', screen !== quizScreen);
}

async function loadCategories() {
  try {
    const categories = await getJson('/api/categories');
    categorySelect.replaceChildren(
      ...categories.map(({ slug, label }) => new Option(label, slug)),
    );
    categorySelect.disabled = false;
    startBtn.disabled = false;
  } catch (error) {
    homeMessage.textContent = `Could not load categories: ${error.message}`;
  }
}

function renderQuestions() {
  const fieldsets = questions.map((q, i) => {
    const fieldset = document.createElement('fieldset');
    fieldset.className = 'question';

    const legend = document.createElement('legend');
    legend.textContent = `Q${i + 1}: ${q.question}`;
    fieldset.append(legend);

    for (const answer of q.answers) {
      const label = document.createElement('label');
      label.className = 'answer';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `question${i}`;
      input.value = answer;
      label.append(input, ` ${answer}`);
      fieldset.append(label);
    }
    return fieldset;
  });

  quizContainer.replaceChildren(...fieldsets);
}

async function startQuiz() {
  const slug = categorySelect.value;
  const label = categorySelect.selectedOptions[0]?.textContent ?? slug;

  questions = [];
  quizTitle.textContent = label;
  quizContainer.textContent = 'Loading quiz…';
  resultDiv.textContent = '';
  submitBtn.disabled = true;
  showScreen(quizScreen);

  try {
    const data = await getJson(`/api/trivia/${encodeURIComponent(slug)}`);
    questions = data.questions;
    renderQuestions();
    submitBtn.disabled = false;
  } catch (error) {
    quizContainer.textContent = error.message;
  }
}

function submitQuiz(event) {
  event.preventDefault();
  let score = 0;

  questions.forEach((q, i) => {
    const selected = quizForm.querySelector(`input[name="question${i}"]:checked`);
    if (selected?.value === q.correctAnswer) {
      score++;
    }

    // Show the right answer, and mark a wrong choice.
    for (const input of quizForm.querySelectorAll(`input[name="question${i}"]`)) {
      input.disabled = true;
      const label = input.parentElement;
      label.classList.toggle('correct', input.value === q.correctAnswer);
      label.classList.toggle('incorrect', input.checked && input.value !== q.correctAnswer);
    }
  });

  submitBtn.disabled = true;
  resultDiv.textContent = `You scored ${score} out of ${questions.length}`;
}

startBtn.addEventListener('click', startQuiz);
quizForm.addEventListener('submit', submitQuiz);
backBtn.addEventListener('click', () => showScreen(homeScreen));

loadCategories();
