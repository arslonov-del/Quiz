/**
 * QuizAI — app.js
 * Full client-side controller for the 5-step quiz flow
 */

'use strict';

// ─── State ───────────────────────────────────────────────────────────────────
const state = {
  currentStep: 1,
  uploadedFile: null,
  extractedText: null,
  questionCount: 10,
  questionType: 'multiple_choice',
  difficulty: 'medium',
  timerEnabled: false,
  timerMinutes: 10,
  timerSeconds: 0,
  timerInterval: null,
  questions: [],
  userAnswers: {},     // { questionId: selectedLetter/text }
  currentQuestion: 0,
  correctCount: 0,
  wrongCount: 0,
};

// ─── DOM References ───────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const DOM = {
  // Steps
  steps: {
    upload:     $('step-upload'),
    processing: $('step-processing'),
    config:     $('step-config'),
    quiz:       $('step-quiz'),
    results:    $('step-results'),
  },

  // Upload
  dropzone:     $('dropzone'),
  fileInput:    $('file-input'),
  uploadError:  $('upload-error'),
  errorText:    $('error-text'),

  // Processing
  progressFill: $('progress-fill'),
  progressPct:  $('progress-pct'),
  procStatus:   $('processing-status'),
  procSteps:    [
    $('proc-step-1'), $('proc-step-2'),
    $('proc-step-3'), $('proc-step-4'),
  ],

  // Config
  fileNameDisplay: $('file-name-display'),
  fileMetaDisplay: $('file-meta-display'),
  chips:           document.querySelectorAll('.count-chips:not(#type-chips):not(#diff-chips):not(#timer-chips) .chip'),
  typeChips:       document.querySelectorAll('#type-chips .chip'),
  diffChips:       document.querySelectorAll('#diff-chips .chip'),
  timerToggle:     $('timer-toggle'),
  timerOptions:    $('timer-options'),
  timerChips:      document.querySelectorAll('#timer-chips .chip'),
  customCount:     $('custom-count'),
  startQuizBtn:    $('start-quiz-btn'),

  // Quiz
  quizCounter:     $('quiz-counter'),
  quizTimer:       $('quiz-timer'),
  timerDisplay:    $('timer-display'),
  questionNumber:  $('question-number'),
  questionText:    $('question-text'),
  optionsContainer:$('options-container'),
  explanationBox:  $('explanation-box'),
  explanationText: $('explanation-text'),
  sourceRefBadge:  $('source-ref'),
  sourceRefText:   document.querySelector('#source-ref span'),
  quizProgressFill:$('quiz-progress-fill'),
  correctCount:    $('correct-count'),
  wrongCount:      $('wrong-count'),
  prevBtn:         $('prev-btn'),
  nextBtn:         $('next-btn'),

  // Results
  resultsTrophy:   $('results-trophy'),
  resultsTitle:    $('results-title'),
  resultsSub:      $('results-sub'),
  scorePct:        $('score-pct'),
  ringProgress:    $('ring-progress'),
  resCorrect:      $('res-correct'),
  resWrong:        $('res-wrong'),
  resTotal:        $('res-total'),
  gradeBadge:      $('grade-badge'),
  gradeIcon:       $('grade-icon'),
  gradeText:       $('grade-text'),
  reviewList:      $('review-list'),
  retryBtn:        $('retry-btn'),
  newQuizBtn:      $('new-quiz-btn'),
  exportPdfBtn:    $('export-pdf-btn'),
  exportExcelBtn:  $('export-excel-btn'),

  // Overlay
  genOverlay:  $('gen-overlay'),
  genText:     $('gen-text'),
};

// ─── Step Navigation ──────────────────────────────────────────────────────────
function showStep(stepName) {
  Object.values(DOM.steps).forEach(el => {
    if (el) el.hidden = true;
  });
  const target = DOM.steps[stepName];
  if (target) {
    target.hidden = false;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  state.currentStep = { upload:1, processing:2, config:3, quiz:4, results:5 }[stepName] || 1;
}

// ─── Error Handling ───────────────────────────────────────────────────────────
function showError(message) {
  DOM.errorText.textContent = message;
  DOM.uploadError.hidden = false;
  setTimeout(() => { DOM.uploadError.hidden = true; }, 6000);
}

function hideError() {
  DOM.uploadError.hidden = true;
}

// ─── File Validation ──────────────────────────────────────────────────────────
const ALLOWED_EXTS = ['.pdf', '.docx', '.txt', '.md'];
const MAX_SIZE_MB  = 10;

function validateFile(file) {
  if (!file) return 'Fayl tanlanmadi.';

  const ext = '.' + file.name.split('.').pop().toLowerCase();
  if (!ALLOWED_EXTS.includes(ext)) {
    return `Noto'g'ri fayl formati "${ext}". Ruxsat etilgan: ${ALLOWED_EXTS.join(', ')}`;
  }

  if (file.size > MAX_SIZE_MB * 1024 * 1024) {
    return `Fayl hajmi ${MAX_SIZE_MB}MB dan oshmasligi kerak. Hozirgi: ${(file.size/1024/1024).toFixed(1)}MB`;
  }

  return null; // valid
}

// ─── Upload Flow ──────────────────────────────────────────────────────────────
async function handleFileSelected(file) {
  hideError();

  const validationError = validateFile(file);
  if (validationError) {
    showError(validationError);
    return;
  }

  state.uploadedFile = file;
  showStep('processing');
  await uploadAndProcess(file);
}

async function uploadAndProcess(file) {
  // Animate processing steps
  const steps = ['Fayl qabul qilindi', 'Matn ajratilmoqda', 'AI tahlil qilmoqda', 'Savollar tayyorlanmoqda'];
  const durations = [15, 40, 75, 95];

  let currentProcStep = 0;
  const stepInterval = setInterval(() => {
    if (currentProcStep < DOM.procSteps.length) {
      // Mark previous as done
      if (currentProcStep > 0) {
        DOM.procSteps[currentProcStep - 1].classList.remove('active');
        DOM.procSteps[currentProcStep - 1].classList.add('done');
      }
      DOM.procSteps[currentProcStep].classList.add('active');
      DOM.procStatus.textContent = steps[currentProcStep];
      currentProcStep++;
    }
  }, 600);

  // Animate progress bar smoothly
  animateProgress(0, 90, 2400);

  try {
    const formData = new FormData();
    formData.append('document', file);

    const response = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Fayl yuklashda xatolik yuz berdi.');
    }

    clearInterval(stepInterval);

    // Mark all steps done
    DOM.procSteps.forEach(s => {
      s.classList.remove('active');
      s.classList.add('done');
    });

    animateProgress(90, 100, 400);

    await sleep(600);

    // Store text data
    state.extractedText = data.textData;

    // Update config step info
    DOM.fileNameDisplay.textContent = file.name;
    DOM.fileMetaDisplay.textContent = `${data.textLength.toLocaleString()} belgi tahlil qilindi`;

    showStep('config');
    resetProcessingUI();

  } catch (err) {
    clearInterval(stepInterval);
    resetProcessingUI();
    showStep('upload');
    showError(err.message || 'Serverga ulanishda xatolik. Iltimos qayta urinib ko\'ring.');
    console.error('Upload error:', err);
  }
}

function resetProcessingUI() {
  DOM.procSteps.forEach(s => {
    s.classList.remove('active', 'done');
  });
  setProgress(0);
  DOM.procStatus.textContent = 'Fayl o\'qilmoqda';
}

// ─── Progress Animation ───────────────────────────────────────────────────────
let progressAnimFrame = null;

function animateProgress(from, to, durationMs) {
  if (progressAnimFrame) cancelAnimationFrame(progressAnimFrame);
  const start = performance.now();
  const diff = to - from;

  function frame(now) {
    const elapsed = now - start;
    const t = Math.min(elapsed / durationMs, 1);
    const eased = 1 - Math.pow(1 - t, 3); // ease-out-cubic
    setProgress(from + diff * eased);
    if (t < 1) progressAnimFrame = requestAnimationFrame(frame);
  }

  progressAnimFrame = requestAnimationFrame(frame);
}

function setProgress(pct) {
  const rounded = Math.round(pct);
  DOM.progressFill.style.width = pct + '%';
  DOM.progressPct.textContent = rounded + '%';
  const wrapper = $('progress-bar-wrapper');
  if (wrapper) wrapper.setAttribute('aria-valuenow', rounded);
}

// ─── Config Step ──────────────────────────────────────────────────────────────
function initConfigStep() {
  // Chip selection
  DOM.chips.forEach(chip => {
    chip.addEventListener('click', () => {
      DOM.chips.forEach(c => {
        c.classList.remove('chip--active');
        c.setAttribute('aria-checked', 'false');
      });
      chip.classList.add('chip--active');
      chip.setAttribute('aria-checked', 'true');
      state.questionCount = parseInt(chip.dataset.count);
      DOM.customCount.value = '';
    });
  });

  // Type chips
  DOM.typeChips.forEach(chip => {
    chip.addEventListener('click', () => {
      DOM.typeChips.forEach(c => c.classList.remove('chip--active'));
      chip.classList.add('chip--active');
      state.questionType = chip.dataset.type;
    });
  });

  // Diff chips
  DOM.diffChips.forEach(chip => {
    chip.addEventListener('click', () => {
      DOM.diffChips.forEach(c => c.classList.remove('chip--active'));
      chip.classList.add('chip--active');
      state.difficulty = chip.dataset.diff;
    });
  });

  // Timer toggle
  DOM.timerToggle.addEventListener('change', (e) => {
    state.timerEnabled = e.target.checked;
    DOM.timerOptions.hidden = !state.timerEnabled;
  });

  // Timer chips
  DOM.timerChips.forEach(chip => {
    chip.addEventListener('click', () => {
      DOM.timerChips.forEach(c => c.classList.remove('chip--active'));
      chip.classList.add('chip--active');
      state.timerMinutes = parseInt(chip.dataset.time);
    });
  });

  // Custom count input
  DOM.customCount.addEventListener('input', () => {
    const val = parseInt(DOM.customCount.value);
    if (val >= 5 && val <= 30) {
      DOM.chips.forEach(c => {
        c.classList.remove('chip--active');
        c.setAttribute('aria-checked', 'false');
      });
      state.questionCount = val;
    }
  });

  // Start button
  DOM.startQuizBtn.addEventListener('click', startQuizGeneration);
}

async function startQuizGeneration() {
  // Validate custom input
  const customVal = parseInt(DOM.customCount.value);
  if (DOM.customCount.value && (isNaN(customVal) || customVal < 5 || customVal > 30)) {
    DOM.customCount.style.borderColor = 'var(--clr-wrong)';
    setTimeout(() => { DOM.customCount.style.borderColor = ''; }, 2000);
    return;
  }

  if (DOM.customCount.value && !isNaN(customVal)) {
    state.questionCount = customVal;
  }

  // Show overlay
  DOM.genOverlay.hidden = false;
  DOM.genText.textContent = `${state.questionCount} ta savol yaratilmoqda...`;

  try {
    const response = await fetch('/api/generate-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        textData: state.extractedText,
        questionCount: state.questionCount,
        questionType: state.questionType,
        difficulty: state.difficulty,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Savollar yaratishda xatolik.');
    }

    state.questions = data.questions;
    state.userAnswers = {};
    state.currentQuestion = 0;
    state.correctCount = 0;
    state.wrongCount = 0;

    DOM.genOverlay.hidden = true;
    initQuizStep();
    showStep('quiz');

  } catch (err) {
    DOM.genOverlay.hidden = true;
    alert('Xatolik: ' + (err.message || 'Savollar yaratib bo\'lmadi.'));
    console.error('Quiz generation error:', err);
  }
}

// ─── Quiz Step ────────────────────────────────────────────────────────────────
function initQuizStep() {
  updateQuizDisplay();

  DOM.nextBtn.addEventListener('click', handleNext);
  DOM.prevBtn.addEventListener('click', handlePrev);

  // Keyboard navigation
  document.addEventListener('keydown', handleQuizKeyboard);

  // Start timer if enabled
  if (state.timerEnabled) {
    state.timerSeconds = state.timerMinutes * 60;
    DOM.quizTimer.hidden = false;
    updateTimerDisplay();
    state.timerInterval = setInterval(timerTick, 1000);
  } else {
    DOM.quizTimer.hidden = true;
  }
}

function timerTick() {
  state.timerSeconds--;
  updateTimerDisplay();
  if (state.timerSeconds <= 0) {
    clearInterval(state.timerInterval);
    document.removeEventListener('keydown', handleQuizKeyboard);
    showResults();
  }
}

function updateTimerDisplay() {
  const m = Math.floor(state.timerSeconds / 60);
  const s = state.timerSeconds % 60;
  DOM.timerDisplay.textContent = `${m}:${s.toString().padStart(2, '0')}`;
  
  if (state.timerSeconds <= 60) {
    DOM.quizTimer.style.color = 'var(--clr-wrong)';
  } else {
    DOM.quizTimer.style.color = '';
  }
}

function handleQuizKeyboard(e) {
  if (state.currentStep !== 4) return;

  const keyMap = { 'a': 0, 'b': 1, 'c': 2, 'd': 3, 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
  if (e.key in keyMap) {
    const optionBtns = DOM.optionsContainer.querySelectorAll('.option-btn:not(:disabled)');
    const idx = keyMap[e.key];
    if (optionBtns[idx]) optionBtns[idx].click();
  }

  if (e.key === 'ArrowRight' || e.key === 'Enter') {
    if (!DOM.nextBtn.disabled) DOM.nextBtn.click();
  }
  if (e.key === 'ArrowLeft') {
    if (!DOM.prevBtn.disabled) DOM.prevBtn.click();
  }
}

function updateQuizDisplay() {
  const q = state.questions[state.currentQuestion];
  const total = state.questions.length;
  const idx = state.currentQuestion;

  // Counter & progress
  DOM.quizCounter.textContent = `${idx + 1} / ${total}`;
  DOM.questionNumber.textContent = String(idx + 1).padStart(2, '0');
  DOM.quizProgressFill.style.width = ((idx) / total * 100) + '%';
  const qWrapper = $('quiz-progress-wrapper');
  if (qWrapper) qWrapper.setAttribute('aria-valuenow', Math.round(idx / total * 100));

  // Question text
  DOM.questionText.textContent = q.question;

  // Score
  DOM.correctCount.textContent = state.correctCount;
  DOM.wrongCount.textContent = state.wrongCount;

  // Render options
  renderOptions(q);

  // Nav buttons
  DOM.prevBtn.disabled = idx === 0;

  const alreadyAnswered = state.userAnswers[q.id] !== undefined;
  if (alreadyAnswered) {
    DOM.nextBtn.disabled = false;
    DOM.nextBtn.textContent = idx === total - 1 ? 'Natijani ko\'rish' : 'Keyingisi';
    showAnswerFeedback(q, state.userAnswers[q.id]);
  } else {
    DOM.nextBtn.disabled = true;
    DOM.nextBtn.innerHTML = `Keyingisi <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z" clip-rule="evenodd"/></svg>`;
    DOM.explanationBox.hidden = true;
  }
}

function renderOptions(question) {
  DOM.optionsContainer.innerHTML = '';

  if (state.questionType === 'short_answer') {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'short-answer-input';
    input.placeholder = 'Javobingizni kiriting...';
    input.dataset.qid = question.id;
    
    // Check if already answered
    if (state.userAnswers[question.id] !== undefined) {
      input.value = state.userAnswers[question.id];
      input.disabled = true;
    }
    
    const submitBtn = document.createElement('button');
    submitBtn.className = 'btn btn-primary btn-sm';
    submitBtn.textContent = 'Javobni tasdiqlash';
    submitBtn.style.marginTop = '12px';
    
    if (state.userAnswers[question.id] !== undefined) {
      submitBtn.disabled = true;
    }

    submitBtn.addEventListener('click', () => {
      if (!input.value.trim()) return;
      handleAnswerSelect(question, input.value.trim());
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && input.value.trim()) {
        handleAnswerSelect(question, input.value.trim());
      }
    });

    DOM.optionsContainer.appendChild(input);
    DOM.optionsContainer.appendChild(submitBtn);
    if (!input.disabled) input.focus();
    return;
  }

  question.options.forEach(option => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.dataset.letter = option.letter;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');
    btn.setAttribute('aria-label', `${option.letter}: ${option.text}`);

    btn.innerHTML = `
      <span class="option-letter" aria-hidden="true">${option.letter}</span>
      <span class="option-text">${escapeHtml(option.text)}</span>
    `;

    btn.addEventListener('click', () => handleAnswerSelect(question, option.letter));
    DOM.optionsContainer.appendChild(btn);
  });
}

function handleAnswerSelect(question, selectedLetterOrText) {
  // Already answered
  if (state.userAnswers[question.id] !== undefined) return;

  state.userAnswers[question.id] = selectedLetterOrText;

  let isCorrect = false;
  if (state.questionType === 'short_answer') {
    isCorrect = selectedLetterOrText.toLowerCase().trim() === question.correctAnswer.toLowerCase().trim();
  } else {
    isCorrect = selectedLetterOrText === question.correctAnswer;
  }

  if (isCorrect) {
    state.correctCount++;
  } else {
    state.wrongCount++;
  }

  showAnswerFeedback(question, selectedLetterOrText);

  // Enable next button
  const isLast = state.currentQuestion === state.questions.length - 1;
  DOM.nextBtn.disabled = false;
  DOM.nextBtn.innerHTML = isLast
    ? `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clip-rule="evenodd"/></svg> Natijani ko'rish`
    : `Keyingisi <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z" clip-rule="evenodd"/></svg>`;

  // Update score display
  DOM.correctCount.textContent = state.correctCount;
  DOM.wrongCount.textContent = state.wrongCount;
}

function showAnswerFeedback(question, selectedLetterOrText) {
  if (state.questionType === 'short_answer') {
    const input = DOM.optionsContainer.querySelector('input');
    const submitBtn = DOM.optionsContainer.querySelector('button');
    if (input) input.disabled = true;
    if (submitBtn) submitBtn.disabled = true;
    
    const isCorrect = selectedLetterOrText.toLowerCase().trim() === question.correctAnswer.toLowerCase().trim();
    if (input) {
      input.classList.add(isCorrect ? 'correct' : 'wrong');
    }
  } else {
    const optionBtns = DOM.optionsContainer.querySelectorAll('.option-btn');
    optionBtns.forEach(btn => {
      btn.disabled = true;
      const letter = btn.dataset.letter;

      if (letter === question.correctAnswer) {
        btn.classList.add('correct');
        btn.setAttribute('aria-checked', letter === selectedLetterOrText ? 'true' : 'false');
      } else if (letter === selectedLetterOrText && selectedLetterOrText !== question.correctAnswer) {
        btn.classList.add('wrong');
        btn.setAttribute('aria-checked', 'true');
      }
    });
  }

  // Show explanation
  if (question.explanation) {
    DOM.explanationText.textContent = question.explanation;
    if (question.sourceReference) {
      DOM.sourceRefText.textContent = question.sourceReference;
      DOM.sourceRefBadge.hidden = false;
    } else {
      DOM.sourceRefBadge.hidden = true;
    }
    DOM.explanationBox.hidden = false;
  }
}

function handleNext() {
  const isLast = state.currentQuestion === state.questions.length - 1;

  if (isLast) {
    // Animate progress to 100%
    DOM.quizProgressFill.style.width = '100%';
    setTimeout(() => {
      document.removeEventListener('keydown', handleQuizKeyboard);
      showResults();
    }, 300);
  } else {
    state.currentQuestion++;
    // Card flip animation
    animateCardChange();
    updateQuizDisplay();
  }
}

function handlePrev() {
  if (state.currentQuestion > 0) {
    state.currentQuestion--;
    animateCardChange();
    updateQuizDisplay();
  }
}

function animateCardChange() {
  const card = $('question-card');
  card.style.opacity = '0';
  card.style.transform = 'translateY(8px)';
  setTimeout(() => {
    card.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    card.style.opacity = '1';
    card.style.transform = 'translateY(0)';
  }, 20);
}

// ─── Results Step ─────────────────────────────────────────────────────────────
function showResults() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }

  showStep('results');

  const total   = state.questions.length;
  const correct = state.correctCount;
  const wrong   = state.wrongCount;
  const pct     = total > 0 ? Math.round((correct / total) * 100) : 0;

  // Update stats
  DOM.resCorrect.textContent = correct;
  DOM.resWrong.textContent   = wrong;
  DOM.resTotal.textContent   = total;

  // Animated score ring
  animateScoreRing(pct);
  animateCounter(DOM.scorePct, 0, pct, 1200, v => v + '%');

  // Grade
  const grade = getGrade(pct);
  DOM.resultsTrophy.textContent = grade.trophy;
  DOM.resultsTitle.textContent  = grade.title;
  DOM.resultsSub.textContent    = `${correct} ta to'g'ri, ${wrong} ta noto'g'ri`;
  DOM.gradeIcon.textContent     = grade.icon;
  DOM.gradeText.textContent     = grade.text;
  DOM.gradeBadge.style.background = grade.bg;
  DOM.gradeBadge.style.borderColor = grade.border;

  // Build review list
  buildReviewList();

  // Retry / new quiz
  DOM.retryBtn.onclick = () => {
    state.userAnswers = {};
    state.currentQuestion = 0;
    state.correctCount = 0;
    state.wrongCount = 0;
    DOM.nextBtn.removeEventListener('click', handleNext);
    DOM.prevBtn.removeEventListener('click', handlePrev);
    DOM.nextBtn.addEventListener('click', handleNext);
    DOM.prevBtn.addEventListener('click', handlePrev);
    document.addEventListener('keydown', handleQuizKeyboard);
    initQuizStep();
    showStep('quiz');
  };

  DOM.newQuizBtn.onclick = () => {
    resetFullApp();
  };

  DOM.exportPdfBtn.onclick = exportResultsPDF;
  DOM.exportExcelBtn.onclick = exportResultsExcel;
}

function animateScoreRing(pct) {
  const circumference = 2 * Math.PI * 68; // r=68
  const offset = circumference * (1 - pct / 100);

  // Inject SVG gradient
  const svg = DOM.ringProgress.closest('svg');
  if (!svg.querySelector('#ringGrad')) {
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = `
      <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#6366f1"/>
        <stop offset="100%" stop-color="#a855f7"/>
      </linearGradient>`;
    svg.prepend(defs);
  }

  DOM.ringProgress.setAttribute('stroke-dasharray', circumference);
  DOM.ringProgress.setAttribute('stroke-dashoffset', circumference);

  requestAnimationFrame(() => {
    setTimeout(() => {
      DOM.ringProgress.style.strokeDashoffset = offset;
    }, 100);
  });
}

function animateCounter(el, from, to, duration, formatter = v => v) {
  const start = performance.now();
  function frame(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatter(Math.round(from + (to - from) * eased));
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function getGrade(pct) {
  if (pct >= 90) return {
    trophy: '🏆', icon: '🌟', title: 'Mukammal natija!',
    text: 'Siz mutaxassislik darajasiga erishdingiz!',
    bg: 'rgba(234,179,8,0.1)', border: 'rgba(234,179,8,0.3)',
  };
  if (pct >= 75) return {
    trophy: '🎉', icon: '⭐', title: 'Ajoyib natija!',
    text: 'Bilimingiz yuqori darajada, davom eting!',
    bg: 'rgba(99,102,241,0.1)', border: 'rgba(99,102,241,0.3)',
  };
  if (pct >= 60) return {
    trophy: '👍', icon: '✨', title: 'Yaxshi natija!',
    text: 'Siz materialni yaxshi o\'zlashtirgansiz.',
    bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.25)',
  };
  if (pct >= 40) return {
    trophy: '📚', icon: '💪', title: 'O\'rta natija',
    text: 'Ko\'proq takrorlash tavsiya etiladi.',
    bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)',
  };
  return {
    trophy: '📖', icon: '🔄', title: 'Yana o\'qing',
    text: 'Materialni qayta o\'rganib, test bering.',
    bg: 'rgba(244,63,94,0.08)', border: 'rgba(244,63,94,0.25)',
  };
}

function buildReviewList() {
  DOM.reviewList.innerHTML = '';

  state.questions.forEach((q, i) => {
    const userAnswer = state.userAnswers[q.id];
    let isCorrect = false;
    let correctText = '';
    let userText = userAnswer || '—';

    if (state.questionType === 'short_answer') {
      isCorrect = (userAnswer || '').toLowerCase().trim() === q.correctAnswer.toLowerCase().trim();
      correctText = q.correctAnswer;
    } else {
      isCorrect = userAnswer === q.correctAnswer;
      const correctOpt = q.options.find(o => o.letter === q.correctAnswer);
      const userOpt    = q.options.find(o => o.letter === userAnswer);
      correctText = correctOpt?.text || q.correctAnswer;
      if (userAnswer) userText = userOpt?.text || userAnswer;
    }

    const item = document.createElement('div');
    item.className = `review-item ${isCorrect ? 'review--correct' : 'review--wrong'}`;
    item.setAttribute('role', 'listitem');

    const shortQ = q.question.length > 80
      ? q.question.substring(0, 80) + '...'
      : q.question;

    item.innerHTML = `
      <span class="review-icon" aria-hidden="true">${isCorrect ? '✓' : '✕'}</span>
      <div class="review-body">
        <p class="review-q">${i + 1}. ${escapeHtml(shortQ)}</p>
        <p class="review-answer">
          ${isCorrect
            ? `<span class="rv-correct">✓ ${escapeHtml(correctText)}</span>`
            : `Sizning javob: <span class="rv-wrong">${escapeHtml(userText)}</span>
               · To'g'ri: <span class="rv-correct">${escapeHtml(correctText)}</span>`
          }
        </p>
        ${q.sourceReference ? `<p class="review-source">📝 Manba: ${escapeHtml(q.sourceReference)}</p>` : ''}
      </div>
    `;

    DOM.reviewList.appendChild(item);
  });
}

// ─── Export Logic ─────────────────────────────────────────────────────────────
function exportResultsPDF() {
  if (!window.jspdf) {
    alert("Kechirasiz, PDF yaratish kutubxonasi yuklanmadi. Internet aloqasini tekshiring.");
    return;
  }
  
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(22);
  doc.text("QuizAI Natijalari", 14, 20);
  
  doc.setFontSize(12);
  doc.text(`Fayl: ${state.uploadedFile?.name || 'Hujjat'}`, 14, 30);
  doc.text(`Umumiy natija: ${state.correctCount} / ${state.questions.length} (${Math.round((state.correctCount / state.questions.length) * 100)}%)`, 14, 38);
  doc.text(`Sana: ${new Date().toLocaleDateString()}`, 14, 46);

  // Table Data
  const tableData = state.questions.map((q, i) => {
    let uAns = state.userAnswers[q.id] || '—';
    let cAns = q.correctAnswer;
    
    if (state.questionType !== 'short_answer') {
      const uOpt = q.options.find(o => o.letter === uAns);
      const cOpt = q.options.find(o => o.letter === cAns);
      if (uOpt) uAns = uOpt.text;
      if (cOpt) cAns = cOpt.text;
    }
    
    return [
      i + 1,
      q.question,
      uAns,
      cAns,
      (uAns.toLowerCase().trim() === cAns.toLowerCase().trim() || uAns === q.correctAnswer) ? 'To\'g\'ri' : 'Xato'
    ];
  });

  doc.autoTable({
    startY: 55,
    head: [['#', 'Savol', 'Sizning javobingiz', 'To\'g\'ri javob', 'Natija']],
    body: tableData,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 10, cellPadding: 4 },
    columnStyles: { 1: { cellWidth: 70 } }
  });

  doc.save('QuizAI_Natijalar.pdf');
}

function exportResultsExcel() {
  if (!window.XLSX) {
    alert("Kechirasiz, Excel yaratish kutubxonasi yuklanmadi. Internet aloqasini tekshiring.");
    return;
  }

  const rows = [
    ['QuizAI Natijalari'],
    ['Fayl:', state.uploadedFile?.name || 'Hujjat'],
    ['Umumiy natija:', `${state.correctCount} / ${state.questions.length}`],
    ['Foiz:', `${Math.round((state.correctCount / state.questions.length) * 100)}%`],
    ['Sana:', new Date().toLocaleDateString()],
    [],
    ['#', 'Savol', 'Sizning javobingiz', 'To\'g\'ri javob', 'Natija', 'Izoh', 'Manba']
  ];

  state.questions.forEach((q, i) => {
    let uAns = state.userAnswers[q.id] || '—';
    let cAns = q.correctAnswer;
    
    if (state.questionType !== 'short_answer') {
      const uOpt = q.options.find(o => o.letter === uAns);
      const cOpt = q.options.find(o => o.letter === cAns);
      if (uOpt) uAns = uOpt.text;
      if (cOpt) cAns = cOpt.text;
    }
    
    rows.push([
      i + 1,
      q.question,
      uAns,
      cAns,
      (uAns.toLowerCase().trim() === cAns.toLowerCase().trim() || uAns === q.correctAnswer) ? 'To\'g\'ri' : 'Xato',
      q.explanation || '',
      q.sourceReference || ''
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Natijalar");
  
  XLSX.writeFile(wb, 'QuizAI_Natijalar.xlsx');
}

// ─── Reset ────────────────────────────────────────────────────────────────────
function resetFullApp() {
  state.uploadedFile   = null;
  state.extractedText  = null;
  state.questionCount  = 10;
  state.questions      = [];
  state.userAnswers    = {};
  state.currentQuestion = 0;
  state.correctCount   = 0;
  state.wrongCount     = 0;

  // Reset chips
  DOM.chips.forEach(c => {
    if (c.parentElement && (c.parentElement.id === 'type-chips' || c.parentElement.id === 'diff-chips' || c.parentElement.id === 'timer-chips')) return;
    c.classList.remove('chip--active');
    c.setAttribute('aria-checked', 'false');
    if (c.dataset.count === '10') {
      c.classList.add('chip--active');
      c.setAttribute('aria-checked', 'true');
    }
  });
  DOM.customCount.value = '';
  
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }

  // Reset quiz events
  DOM.nextBtn.replaceWith(DOM.nextBtn.cloneNode(true));
  DOM.prevBtn.replaceWith(DOM.prevBtn.cloneNode(true));
  document.removeEventListener('keydown', handleQuizKeyboard);

  // Re-bind nav refs after cloning
  const newNext = $('next-btn');
  const newPrev = $('prev-btn');
  newNext.addEventListener('click', handleNext);
  newPrev.addEventListener('click', handlePrev);
  // Update DOM refs
  DOM.nextBtn = newNext;
  DOM.prevBtn = newPrev;

  DOM.fileInput.value = '';
  DOM.uploadError.hidden = true;
  resetProcessingUI();

  showStep('upload');
}

// ─── Dropzone Event Bindings ──────────────────────────────────────────────────
function initDropzone() {
  const dz = DOM.dropzone;

  // Keyboard accessible
  dz.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      DOM.fileInput.click();
    }
  });

  // Click on dropzone (not on the label/input)
  dz.addEventListener('click', e => {
    if (e.target === dz || e.target.closest('.dropzone-icon') || e.target.closest('.dropzone-text p')) {
      DOM.fileInput.click();
    }
  });

  // File input change
  DOM.fileInput.addEventListener('change', e => {
    if (e.target.files?.[0]) handleFileSelected(e.target.files[0]);
  });

  // Drag & Drop
  dz.addEventListener('dragenter', e => {
    e.preventDefault();
    dz.classList.add('drag-over');
  });

  dz.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    dz.classList.add('drag-over');
  });

  dz.addEventListener('dragleave', e => {
    if (!dz.contains(e.relatedTarget)) {
      dz.classList.remove('drag-over');
    }
  });

  dz.addEventListener('drop', e => {
    e.preventDefault();
    dz.classList.remove('drag-over');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileSelected(file);
  });

  // Global drag prevention (avoid browser file open)
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => {
    if (!dz.contains(e.target)) e.preventDefault();
  });
}

// ─── Utilities ────────────────────────────────────────────────────────────────
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init() {
  initDropzone();
  initConfigStep();

  // Initial state
  showStep('upload');

  console.log('%c QuizAI 🚀 ', 'background:#6366f1;color:white;padding:4px 8px;border-radius:4px;font-weight:bold;');
}

document.addEventListener('DOMContentLoaded', init);
