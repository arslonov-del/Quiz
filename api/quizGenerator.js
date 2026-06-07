/**
 * Quiz Generator Module
 *
 * Supports three modes (set via .env AI_MODE):
 *   - "mock"   → Intelligent mock generation (no API key needed)
 *   - "openai" → OpenAI GPT-4 integration
 *   - "gemini" → Google Gemini integration
 */

const AI_MODE = process.env.AI_MODE || 'mock';

/**
 * Main entry point: generate quiz questions from text
 * @param {string} text - Extracted document text
 * @param {number} count - Number of questions to generate
 * @param {string} questionType - multiple_choice, true_false, short_answer
 * @param {string} difficulty - easy, medium, hard
 * @returns {Promise<Array>} Array of question objects
 */
async function generateQuiz(text, count, questionType = 'multiple_choice', difficulty = 'medium') {
  switch (AI_MODE) {
    case 'openai':
      return generateWithOpenAI(text, count, questionType, difficulty);
    case 'gemini':
      return generateWithGemini(text, count, questionType, difficulty);
    default:
      return generateMock(text, count, questionType);
  }
}

// ─── MOCK Generator ──────────────────────────────────────────────────────────
// Intelligently splits text into chunks and creates mock questions

async function generateMock(text, count, questionType) {
  // Simulate network/processing delay
  await sleep(1500 + Math.random() * 1000);

  const sentences = extractSentences(text);
  const questions = [];
  const usedIndices = new Set();

  for (let i = 0; i < count && i < sentences.length; i++) {
    let sentenceIdx;
    do {
      sentenceIdx = Math.floor(Math.random() * sentences.length);
    } while (usedIndices.has(sentenceIdx));
    usedIndices.add(sentenceIdx);

    const sentence = sentences[sentenceIdx];
    const question = createMockQuestion(sentence, sentences, i + 1, questionType);
    if (question) questions.push(question);
  }

  // If we couldn't generate enough, fill with generic questions
  while (questions.length < count) {
    questions.push(createGenericQuestion(questions.length + 1, text, questionType));
  }

  return questions.slice(0, count);
}

function extractSentences(text) {
  // Split by sentence endings, filter short/long ones
  return text
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 40 && s.length < 400)
    .filter(s => !/^\d+\./.test(s)) // skip numbered lists
    .filter(s => s.split(' ').length > 6); // at least 7 words
}

function createMockQuestion(sentence, allSentences, index, questionType) {
  // Find key nouns/concepts in the sentence
  const words = sentence.split(' ').filter(w => w.length > 4);
  if (words.length < 3) return null;

  // Pick a random key word to blank out
  const keyWordIdx = Math.floor(Math.random() * Math.min(words.length, 8));
  const keyWord = words[keyWordIdx].replace(/[.,;:!?()]/g, '');

  if (keyWord.length < 4) return null;

  const questionText = sentence.replace(
    new RegExp(`\\b${escapeRegex(keyWord)}\\b`, 'i'),
    '_______'
  );

  const explanation = `To'g'ri javob: "${keyWord}". Bu matnda "${sentence.substring(0, 80)}..." deb yozilgan.`;
  const sourceReference = `"...${sentence.substring(0, 60)}..."`;

  if (questionType === 'true_false') {
    const isTrue = Math.random() > 0.5;
    let statement = sentence;
    if (!isTrue) {
      const distractors = generateDistractors(keyWord, allSentences, 1);
      statement = sentence.replace(new RegExp(`\\b${escapeRegex(keyWord)}\\b`, 'i'), distractors[0]);
    }
    return {
      id: index,
      question: `Ushbu fikr to'g'rimi yoki noto'g'rimi?\n\n"${statement}"`,
      options: [
        { letter: 'A', text: "To'g'ri" },
        { letter: 'B', text: "Noto'g'ri" }
      ],
      correctAnswer: isTrue ? 'A' : 'B',
      explanation: isTrue ? `Fikr matnga mos. ${explanation}` : `Fikr xato. Matnda "${keyWord}" bo'lishi kerak.`,
      sourceReference
    };
  } else if (questionType === 'short_answer') {
    return {
      id: index,
      question: `Quyidagi gapdagi bo'shliqni to'ldiring:\n\n"${questionText}"`,
      options: [],
      correctAnswer: keyWord,
      explanation,
      sourceReference
    };
  }

  // Default: Multiple choice
  const distractors = generateDistractors(keyWord, allSentences, 3);
  const options = shuffle([keyWord, ...distractors]);
  const correctIndex = options.findIndex(o => o.toLowerCase() === keyWord.toLowerCase());

  return {
    id: index,
    question: `Quyidagi gap bo'shliqda qaysi so'z/ibora kerak?\n\n"${questionText}"`,
    options: options.map((opt, i) => ({ letter: String.fromCharCode(65 + i), text: opt })),
    correctAnswer: String.fromCharCode(65 + correctIndex),
    explanation,
    sourceReference
  };
}

function generateDistractors(correctWord, allSentences, needed) {
  const candidates = new Set();
  const text = allSentences.join(' ');
  const allWords = text
    .split(/\s+/)
    .map(w => w.replace(/[.,;:!?()]/g, ''))
    .filter(w => w.length >= 4 && w.length <= 20)
    .filter(w => w.toLowerCase() !== correctWord.toLowerCase());

  // Shuffle and pick unique ones
  const shuffled = shuffle([...new Set(allWords)]);
  for (const word of shuffled) {
    if (candidates.size >= needed) break;
    candidates.add(word);
  }

  while (candidates.size < needed) {
    candidates.add(generateFakeWord(correctWord, candidates.size));
  }

  return [...candidates].slice(0, needed);
}

function generateFakeWord(original, idx) {
  const suffixes = ['lar', 'ning', 'ga', 'dan', 'ni'];
  return original + suffixes[idx % suffixes.length];
}

function createGenericQuestion(index, text, questionType) {
  const paragraphs = text.split('\n\n').filter(p => p.length > 50);
  const para = paragraphs[Math.floor(Math.random() * paragraphs.length)] || text.substring(0, 200);

  if (questionType === 'true_false') {
    return {
      id: index,
      question: `Ushbu matnning asosiy mavzusi haqida fikr to'g'rimi?`,
      options: [{ letter: 'A', text: "To'g'ri" }, { letter: 'B', text: "Noto'g'ri" }],
      correctAnswer: 'A',
      explanation: 'Matnning bosh qismiga qarang.',
      sourceReference: 'Matnning bosh qismi'
    };
  } else if (questionType === 'short_answer') {
    return {
      id: index,
      question: `Ushbu matnning asosiy mavzusi qaysi? (qisqa javob yozing)`,
      options: [],
      correctAnswer: para.split(' ').slice(0, 4).join(' '),
      explanation: 'Matnning bosh qismiga qarang.',
      sourceReference: 'Matnning bosh qismi'
    };
  }

  return {
    id: index,
    question: `Ushbu matnning asosiy mavzusi qaysi?`,
    options: [
      { letter: 'A', text: para.split(' ').slice(0, 4).join(' ') },
      { letter: 'B', text: 'Bu matnga aloqasi yo\'q mavzu' },
      { letter: 'C', text: para.split(' ').slice(3, 7).join(' ') },
      { letter: 'D', text: 'Yuqoridagilarning barchasi' },
    ],
    correctAnswer: 'A',
    explanation: 'Matnning bosh qismiga qarang.',
    sourceReference: 'Matnning bosh qismi'
  };
}

// ─── OpenAI Generator ────────────────────────────────────────────────────────

async function generateWithOpenAI(text, count, questionType, difficulty) {
  const OpenAI = require('openai');
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const prompt = buildPrompt(text, count, questionType, difficulty);

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content:
          'Siz ta\'lim sohasidagi ekspertsiz. Berilgan matn asosida test savollari tuzasiz. Javoblaringizni faqat JSON formatida bering.',
      },
      { role: 'user', content: prompt },
    ],
    temperature: 0.7,
    response_format: { type: 'json_object' },
  });

  const parsed = JSON.parse(response.choices[0].message.content);
  return normalizeQuestions(parsed.questions || parsed, count);
}

// ─── Gemini Generator ────────────────────────────────────────────────────────

async function generateWithGemini(text, count, questionType, difficulty) {
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

  const prompt = buildPrompt(text, count, questionType, difficulty);
  const result = await model.generateContent(prompt);
  const responseText = result.response.text();

  // Extract JSON from response
  const jsonMatch = responseText.match(/```json\n?([\s\S]*?)\n?```/) ||
    responseText.match(/(\{[\s\S]*\})/);

  if (!jsonMatch) throw new Error('Gemini JSON javob qaytarmadi.');

  const parsed = JSON.parse(jsonMatch[1]);
  return normalizeQuestions(parsed.questions || parsed, count);
}

// ─── Shared Helpers ──────────────────────────────────────────────────────────

function buildPrompt(text, count, questionType, difficulty) {
  const truncated = text.substring(0, 12000); // Increased token limit safety
  
  let formatGuide = '';
  if (questionType === 'true_false') {
    formatGuide = `
      "options": [
        {"letter": "A", "text": "To'g'ri"},
        {"letter": "B", "text": "Noto'g'ri"}
      ]`;
  } else if (questionType === 'short_answer') {
    formatGuide = `
      "options": [] // Qisqa javob uchun options bo'sh qoladi`;
  } else {
    formatGuide = `
      "options": [
        {"letter": "A", "text": "Variant A"},
        {"letter": "B", "text": "Variant B"},
        {"letter": "C", "text": "Variant C"},
        {"letter": "D", "text": "Variant D"}
      ]`;
  }

  let difficultyGuide = 'Qiyinchilik darajasi o\'rtacha.';
  if (difficulty === 'easy') difficultyGuide = 'Savollar juda oson, to\'g\'ridan-to\'g\'ri matndan olingan bo\'lsin.';
  if (difficulty === 'hard') difficultyGuide = 'Savollar mantiqiy va analitik fikrlashni talab qilsin, chalg\'ituvchi javoblar qiyin bo\'lsin.';

  return `
Quyidagi matn asosida jami ${count} ta test savoli tuzing.
Savol turi: ${questionType} (multiple_choice, true_false yoki short_answer).
Qiyinchilik darajasi: ${difficulty}. ${difficultyGuide}
Diqqat: Savollar FAQAT va FAQAT berilgan matn asosida bo'lishi shart. Matndan tashqaridagi ma'lumotlarni qo'shmang (hallucination qilmang).

Matn:
"""
${truncated}
"""

Javobni aniq quyidagi JSON formatda bering (boshqa matn yozmang):
{
  "questions": [
    {
      "id": 1,
      "question": "Savol matni?",${formatGuide},
      "correctAnswer": "A (yoki qisqa javob o'zi)",
      "explanation": "Nega bu javob to'g'ri ekanligini tushuntiring.",
      "sourceReference": "Ushbu javob matnning aynan qaysi qismidan (iqtibos yoki abzas qisqacha) olinganini yozing."
    }
  ]
}
`;
}

function normalizeQuestions(questions, count) {
  return questions.slice(0, count).map((q, i) => ({
    id: i + 1,
    question: q.question || `Savol ${i + 1}`,
    options: (q.options || []).map((opt, j) => ({
      letter: opt.letter || String.fromCharCode(65 + j),
      text: opt.text || opt,
    })),
    correctAnswer: q.correctAnswer || 'A',
    explanation: q.explanation || '',
    sourceReference: q.sourceReference || 'Matnning tegishli qismi',
  }));
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { generateQuiz };
