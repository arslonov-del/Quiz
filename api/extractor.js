/**
 * Text Extractor Module
 * Supports: PDF, DOCX, TXT, MD
 */

const fs = require('fs');
const path = require('path');

/**
 * Extract plain text from an uploaded file
 * @param {string} filePath - Path to the uploaded file
 * @param {string} originalName - Original filename (for extension detection)
 * @returns {Promise<string>} Extracted text
 */
async function extractText(filePath, originalName) {
  const ext = path.extname(originalName).toLowerCase();

  switch (ext) {
    case '.pdf':
      return extractPDF(filePath);
    case '.docx':
      return extractDOCX(filePath);
    case '.xlsx':
    case '.xls':
      return extractExcel(filePath);
    case '.txt':
    case '.md':
      return extractPlainText(filePath);
    default:
      // Try plain text as fallback
      return extractPlainText(filePath);
  }
}

async function extractPDF(filePath) {
  try {
    const pdfParse = require('pdf-parse');
    const buffer = fs.readFileSync(filePath);
    const data = await pdfParse(buffer);
    return cleanText(data.text);
  } catch (err) {
    throw new Error('PDF faylni o\'qishda xatolik: ' + err.message);
  }
}

async function extractDOCX(filePath) {
  try {
    const mammoth = require('mammoth');
    const result = await mammoth.extractRawText({ path: filePath });
    return cleanText(result.value);
  } catch (err) {
    throw new Error('DOCX faylni o\'qishda xatolik: ' + err.message);
  }
}

async function extractExcel(filePath) {
  try {
    const xlsx = require('xlsx');
    const workbook = xlsx.readFile(filePath);
    let extractedData = '';

    for (const sheetName of workbook.SheetNames) {
      const worksheet = workbook.Sheets[sheetName];
      const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
      
      extractedData += `\n--- Sheet: ${sheetName} ---\n`;
      
      data.forEach(row => {
        if (row && row.length > 0) {
          extractedData += row.map(cell => cell != null ? String(cell).trim() : '').join(' | ') + '\n';
        }
      });
    }

    return cleanText(extractedData);
  } catch (err) {
    throw new Error('Excel faylini o\'qishda xatolik: ' + err.message);
  }
}

async function extractPlainText(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return cleanText(content);
  } catch (err) {
    throw new Error('Matn faylni o\'qishda xatolik: ' + err.message);
  }
}

/**
 * Clean and normalize extracted text
 */
function cleanText(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\t/g, ' ')
    .replace(/ {3,}/g, '  ')
    .trim();
}

module.exports = { extractText };
