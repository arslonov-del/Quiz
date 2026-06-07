require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const { extractText } = require('./api/extractor');
const { generateQuiz } = require('./api/quizGenerator');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── File Upload Config ──────────────────────────────────────────────────────
const ALLOWED_TYPES = {
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.ms-excel': '.xls',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'application/octet-stream': '.md', // .md files sometimes come as octet-stream
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname) || '.txt';
    cb(null, `upload-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ['.pdf', '.docx', '.xlsx', '.xls', '.txt', '.md'];
    if (allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Noto'g'ri fayl formati. Ruxsat etilgan formatlar: ${allowedExts.join(', ')}`));
    }
  },
});

// ─── Routes ──────────────────────────────────────────────────────────────────

// Upload & extract text
app.post('/api/upload', upload.single('document'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Fayl yuklanmadi.' });
  }

  try {
    const text = await extractText(req.file.path, req.file.originalname);

    // Clean up the uploaded file after extraction
    fs.unlink(req.file.path, () => {});

    if (!text || text.trim().length < 200) {
      return res.status(422).json({
        error: 'Iltimos, ko\'proq ma\'lumotga ega fayl yuklang.',
      });
    }

    res.json({
      success: true,
      textLength: text.length,
      preview: text.substring(0, 200) + '...',
      // We store text in memory for session; in production use Redis/DB
      textData: text,
    });
  } catch (err) {
    console.error('Upload error:', err);
    fs.unlink(req.file?.path, () => {});
    res.status(500).json({ error: err.message || 'Fayl o\'qishda xatolik yuz berdi.' });
  }
});

// Generate quiz questions
app.post('/api/generate-quiz', async (req, res) => {
  const { textData, questionCount = 10, questionType = 'multiple_choice', difficulty = 'medium' } = req.body;

  if (!textData) {
    return res.status(400).json({ error: 'Matn ma\'lumotlari topilmadi.' });
  }

  const count = Math.min(Math.max(parseInt(questionCount) || 10, 5), 30);

  try {
    const questions = await generateQuiz(textData, count, questionType, difficulty);
    res.json({ success: true, questions, total: questions.length });
  } catch (err) {
    console.error('Quiz generation error:', err);
    res.status(500).json({ error: err.message || 'Savollar yaratishda xatolik yuz berdi.' });
  }
});

// ─── Multer Error Handler ────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Fayl hajmi 10MB dan oshmasligi kerak.' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message });
  }
  next();
});

// ─── Serve SPA ───────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚀 AI Quiz Platform running at: http://localhost:${PORT}`);
  console.log(`📄 AI Mode: ${process.env.AI_MODE || 'mock'}`);
  console.log(`─────────────────────────────────────────\n`);
});
