import './style.css';
import QUESTIONS_DATA from './questions.js';

// ─── Constants ───────────────────────────────────────────────────────────────
const TOTAL = 100;
const QUIZ_DURATION = 60 * 60; // seconds
const LABELS = ['А', 'Б', 'В', 'Г'];

// ─── State ───────────────────────────────────────────────────────────────────
let questions = [];       // shuffled option order, sliced to 100
let userAnswers = [];     // null | string  (the text of chosen option)
let questionStatus = [];  // 'unanswered' | 'answered' | 'skipped'
let currentIndex = 0;
let timerInterval = null;
let timeLeft = QUIZ_DURATION;
let isReviewMode = false;

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const screens = {
    welcome: document.getElementById('welcome-screen'),
    quiz: document.getElementById('quiz-screen'),
    results: document.getElementById('results-screen'),
};
const timerEl = document.getElementById('header-timer');
const timerDisp = document.getElementById('timer-display');
const progressTxt = document.getElementById('progress-text');
const progressBar = document.getElementById('progress-bar');
const qBadge = document.getElementById('q-badge');
const qText = document.getElementById('question-text');
const optsList = document.getElementById('options-list');
const navGrid = document.getElementById('question-nav');
const qCard = document.getElementById('question-card');

// Results
const scoreNum = document.getElementById('score-num');
const scoreCircle = document.getElementById('score-circle');
const gradeBadge = document.getElementById('grade-badge');
const gradeMsg = document.getElementById('grade-msg');
const resCorrect = document.getElementById('res-correct');
const resWrong = document.getElementById('res-wrong');
const resPct = document.getElementById('res-pct');

// ─── Utility: Fisher-Yates shuffle ───────────────────────────────────────────
function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// ─── Utility: animate number ─────────────────────────────────────────────────
function animateNumber(el, from, to, ms = 1200) {
    const start = performance.now();
    const update = (now) => {
        const t = Math.min((now - start) / ms, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = Math.round(from + (to - from) * eased);
        if (t < 1) requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
}

// ─── Screen switching ─────────────────────────────────────────────────────────
function showScreen(name) {
    Object.entries(screens).forEach(([k, el]) => {
        el.classList.toggle('hidden', k !== name);
        if (k === name) {
            el.classList.remove('fade-in');
            void el.offsetWidth;
            el.classList.add('fade-in');
        }
    });
}

// ─── Prepare questions (shuffle answer options) ───────────────────────────────
function prepareQuestions() {
    // Take first 100, shuffle each question's options independently
    questions = QUESTIONS_DATA.slice(0, TOTAL).map(q => ({
        question: q.question,
        correct: q.correct,
        // Shuffle so the correct answer (always first in source data) is random
        options: shuffle(q.options),
    }));
    userAnswers = new Array(TOTAL).fill(null);
    questionStatus = new Array(TOTAL).fill('unanswered');
}

// ─── Timer ────────────────────────────────────────────────────────────────────
function startTimer() {
    updateTimerDisplay();
    timerEl.classList.remove('hidden');
    timerInterval = setInterval(() => {
        timeLeft--;
        updateTimerDisplay();
        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            finishQuiz(true); // forced by timer
        }
    }, 1000);
}

function updateTimerDisplay() {
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    timerDisp.textContent = `${m}:${s}`;
    timerEl.className = 'header-timer';
    if (timeLeft <= 300) timerEl.classList.add('danger');
    else if (timeLeft <= 600) timerEl.classList.add('warning');
}

// ─── Nav grid ─────────────────────────────────────────────────────────────────
function buildNavGrid() {
    navGrid.innerHTML = '';
    for (let i = 0; i < TOTAL; i++) {
        const btn = document.createElement('button');
        btn.className = 'nav-btn';
        btn.textContent = i + 1;
        btn.id = `nav-${i}`;
        btn.addEventListener('click', () => goto(i));
        navGrid.appendChild(btn);
    }
}

function refreshNavGrid() {
    for (let i = 0; i < TOTAL; i++) {
        const btn = document.getElementById(`nav-${i}`);
        if (!btn) continue;
        btn.className = 'nav-btn';
        if (i === currentIndex) btn.classList.add('current');
        else if (questionStatus[i] === 'answered') btn.classList.add('answered');
        else if (questionStatus[i] === 'skipped') btn.classList.add('skipped');
    }
}

// ─── Render question ──────────────────────────────────────────────────────────
function goto(index) {
    currentIndex = index;
    const q = questions[index];

    qBadge.textContent = `Вопрос ${index + 1}`;
    qText.textContent = q.question;
    progressTxt.textContent = `Вопрос ${index + 1} из ${TOTAL}`;
    progressBar.style.width = `${((index + 1) / TOTAL) * 100}%`;

    optsList.innerHTML = '';
    q.options.forEach((opt, i) => {
        const item = document.createElement('div');
        item.className = 'option-item';
        if (userAnswers[index] === opt) item.classList.add('selected');

        const marker = document.createElement('div');
        marker.className = 'option-marker';
        marker.textContent = LABELS[i] ?? i + 1;

        const textEl = document.createElement('div');
        textEl.className = 'option-text';
        textEl.textContent = opt;

        item.append(marker, textEl);
        item.addEventListener('click', () => selectOption(opt, item));
        optsList.appendChild(item);
    });

    document.getElementById('btn-prev').disabled = index === 0;
    document.getElementById('btn-next').disabled = index === TOTAL - 1;

    // Card animation
    qCard.classList.remove('fade-in');
    void qCard.offsetWidth;
    qCard.classList.add('fade-in');

    refreshNavGrid();
}

// ─── Select option ────────────────────────────────────────────────────────────
function selectOption(optText, itemEl) {
    if (isReviewMode) return;
    optsList.querySelectorAll('.option-item').forEach(el => el.classList.remove('selected'));
    itemEl.classList.add('selected');
    userAnswers[currentIndex] = optText;
    questionStatus[currentIndex] = 'answered';
    refreshNavGrid();
}

// ─── Navigation buttons ───────────────────────────────────────────────────────
document.getElementById('btn-prev').addEventListener('click', () => {
    if (currentIndex > 0) goto(currentIndex - 1);
});

document.getElementById('btn-next').addEventListener('click', () => {
    if (currentIndex < TOTAL - 1) goto(currentIndex + 1);
});

document.getElementById('btn-skip').addEventListener('click', () => {
    // Only mark as skipped if the user hasn't selected anything yet
    if (userAnswers[currentIndex] === null) {
        questionStatus[currentIndex] = 'skipped';
    }
    if (currentIndex < TOTAL - 1) goto(currentIndex + 1);
    else refreshNavGrid();
});

// ─── Finish quiz ─────────────────────────────────────────────────────────────
document.getElementById('btn-finish').addEventListener('click', () => {
    const unanswered = questionStatus.filter(s => s !== 'answered').length;
    let msg = 'Вы уверены, что хотите завершить тест?';
    if (unanswered > 0) {
        msg += `\n\n⚠️ Без ответа: ${unanswered} вопрос(ов)\nОни будут засчитаны как НЕВЕРНЫЕ.`;
    }
    if (confirm(msg)) finishQuiz(false);
});

/**
 * FIX: All questions without a correct answer → WRONG.
 * There is no "skipped" bucket in the final score — only correct / wrong.
 */
function finishQuiz(forced = false) {
    clearInterval(timerInterval);
    isReviewMode = false;

    if (forced) {
        alert('⏰ Время вышло! Тест завершён автоматически.');
    }

    let correct = 0;
    for (let i = 0; i < TOTAL; i++) {
        if (userAnswers[i] !== null && userAnswers[i] === questions[i].correct) {
            correct++;
        }
        // anything else (null / wrong answer / skipped) = wrong → no action needed
    }
    const wrong = TOTAL - correct;

    showResults(correct, wrong);
}

// ─── Show results ─────────────────────────────────────────────────────────────
function showResults(correct, wrong) {
    timerEl.classList.add('hidden');
    showScreen('results');

    const pct = Math.round((correct / TOTAL) * 100);

    let grade, gradeClass, msg;
    if (pct >= 90) {
        grade = '🏆 Отлично'; gradeClass = 'excellent';
        msg = 'Превосходный результат! Вы блестяще справились с заданиями.';
    } else if (pct >= 75) {
        grade = '👍 Хорошо'; gradeClass = 'good';
        msg = 'Хороший результат. Незначительные пробелы в знаниях.';
    } else if (pct >= 55) {
        grade = '📖 Удовлетворительно'; gradeClass = 'average';
        msg = 'Необходимо повторить материал по отдельным темам.';
    } else {
        grade = '⚠️ Требует улучшения'; gradeClass = 'poor';
        msg = 'Рекомендуется дополнительная подготовка по дисциплине.';
    }

    scoreCircle.className = `score-circle ${gradeClass}`;
    gradeBadge.textContent = grade;
    gradeBadge.className = `grade-badge ${gradeClass}`;
    gradeMsg.textContent = msg;

    resCorrect.textContent = correct;
    resWrong.textContent = wrong;
    resPct.textContent = `${pct}%`;

    scoreNum.textContent = '0';
    animateNumber(scoreNum, 0, correct);
}

// ─── Review answers ──────────────────────────────────────────────────────────
document.getElementById('btn-review').addEventListener('click', () => {
    isReviewMode = true;
    showScreen('quiz');
    renderReview(0);
});

function renderReview(index) {
    currentIndex = index;
    const q = questions[index];

    qBadge.textContent = `Вопрос ${index + 1} · Разбор`;
    qText.textContent = q.question;
    progressTxt.textContent = `Просмотр: ${index + 1} из ${TOTAL}`;
    progressBar.style.width = `${((index + 1) / TOTAL) * 100}%`;

    optsList.innerHTML = '';
    q.options.forEach((opt, i) => {
        const isCorrect = opt === q.correct;
        const isSelected = userAnswers[index] === opt;

        const item = document.createElement('div');
        item.className = 'option-item disabled';
        if (isCorrect) item.classList.add('correct');
        else if (isSelected) item.classList.add('incorrect');

        const marker = document.createElement('div');
        marker.className = 'option-marker';
        marker.textContent = isCorrect ? '✓' : isSelected ? '✗' : LABELS[i] ?? i + 1;

        const wrap = document.createElement('div');
        const textEl = document.createElement('div');
        textEl.className = 'option-text';
        textEl.textContent = opt;
        wrap.appendChild(textEl);

        if (isCorrect || isSelected) {
            const fb = document.createElement('div');
            fb.className = 'option-feedback';
            fb.textContent = isCorrect ? '✓ Правильный ответ' : '✗ Ваш ответ (неверно)';
            wrap.appendChild(fb);
        }

        item.append(marker, wrap);
        optsList.appendChild(item);
    });

    // Override action bar for review mode
    document.getElementById('action-bar').innerHTML = `
    <button class="btn btn-secondary" ${index === 0 ? 'disabled' : ''} 
      onclick="window.__quizReview(${index - 1})">← Назад</button>
    <button class="btn btn-primary"
      onclick="${index < TOTAL - 1 ? `window.__quizReview(${index + 1})` : 'window.__quizRestart()'}">
      ${index < TOTAL - 1 ? 'Вперёд →' : '🔄 Пересдать'}
    </button>
    <button class="btn btn-danger" style="margin-left:auto"
      onclick="window.__quizResults()">📊 К результатам</button>
  `;

    qCard.classList.remove('fade-in');
    void qCard.offsetWidth;
    qCard.classList.add('fade-in');
    refreshNavGrid();
}

// Expose helpers for inline onclick in review mode
window.__quizReview = (i) => renderReview(i);
window.__quizResults = () => { showScreen('results'); };
window.__quizRestart = () => restartQuiz();

// ─── Restart ──────────────────────────────────────────────────────────────────
document.getElementById('btn-restart').addEventListener('click', restartQuiz);

function restartQuiz() {
    clearInterval(timerInterval);
    isReviewMode = false;
    timeLeft = QUIZ_DURATION;
    timerEl.classList.add('hidden');
    timerDisp.textContent = '60:00';
    timerEl.className = 'header-timer hidden';
    showScreen('welcome');
}

// ─── Start quiz ───────────────────────────────────────────────────────────────
document.getElementById('btn-start-quiz').addEventListener('click', () => {
    prepareQuestions();
    buildNavGrid();
    showScreen('quiz');
    // Restore default action bar (in case review had overwritten it)
    document.getElementById('action-bar').innerHTML = `
    <button class="btn btn-secondary" id="btn-prev">← Назад</button>
    <button class="btn btn-warning"   id="btn-skip">⏭ Пропустить</button>
    <button class="btn btn-primary"   id="btn-next">Вперёд →</button>
    <button class="btn btn-danger"    id="btn-finish" style="margin-left:auto">🏁 Завершить</button>
  `;
    // Re-bind buttons that were just re-created
    document.getElementById('btn-prev').addEventListener('click', () => { if (currentIndex > 0) goto(currentIndex - 1); });
    document.getElementById('btn-next').addEventListener('click', () => { if (currentIndex < TOTAL - 1) goto(currentIndex + 1); });
    document.getElementById('btn-skip').addEventListener('click', () => {
        if (userAnswers[currentIndex] === null) questionStatus[currentIndex] = 'skipped';
        if (currentIndex < TOTAL - 1) goto(currentIndex + 1);
        else refreshNavGrid();
    });
    document.getElementById('btn-finish').addEventListener('click', () => {
        const unanswered = questionStatus.filter(s => s !== 'answered').length;
        let msg = 'Вы уверены, что хотите завершить тест?';
        if (unanswered > 0) {
            msg += `\n\n⚠️ Без ответа: ${unanswered} вопрос(ов)\nОни будут засчитаны как НЕВЕРНЫЕ.`;
        }
        if (confirm(msg)) finishQuiz(false);
    });

    goto(0);
    startTimer();
});
