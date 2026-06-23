const path = require("path");
require("dotenv").config();

const rootDir = path.resolve(__dirname, "..");
const enabledProviders = (process.env.LLM_ENABLED_PROVIDERS || "openai,thaillm,anthropic")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

module.exports = {
  port: Number(process.env.PORT || 3010),
  defaultProvider: process.env.LLM_PROVIDER || "auto",
  enabledProviders,
  openAiModel: process.env.OPENAI_MODEL || "gpt-4.1-mini",
  thaiLlmBaseUrl: process.env.THAILLM_BASE_URL || "http://thaillm.or.th/api/v1",
  thaiLlmModel: process.env.THAILLM_MODEL || "openthaigpt-thaillm-8b-instruct-v7.2",
  anthropicBaseUrl: process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-haiku-4-5",
  anthropicVersion: process.env.ANTHROPIC_VERSION || "2023-06-01",
  uploadDir: path.resolve(rootDir, process.env.UPLOAD_DIR || "upload"),
  maxContextChunks: Number(process.env.MAX_CONTEXT_CHUNKS || 8),
  maxUploadTextChars: Number(process.env.MAX_UPLOAD_TEXT_CHARS || 120000),
  ocrCacheDir: path.resolve(rootDir, process.env.OCR_CACHE_DIR || "data/ocr-cache"),
  ocrLanguage: process.env.OCR_LANGUAGE || "tha+eng",
  ocrPdfMaxPages: Number(process.env.OCR_PDF_MAX_PAGES || 30),
  ocrPdfTextMinChars: Number(process.env.OCR_PDF_TEXT_MIN_CHARS || 80),
  ocrPdfRenderScale: Number(process.env.OCR_PDF_RENDER_SCALE || 1.8),
  externalSearchEnabled: String(process.env.EXTERNAL_SEARCH_ENABLED || "false").toLowerCase() === "true",
  externalSearchProvider: process.env.EXTERNAL_SEARCH_PROVIDER || "brave",
  externalSearchLimit: Number(process.env.EXTERNAL_SEARCH_LIMIT || 5),
  externalSearchAllowedDomains: (process.env.EXTERNAL_SEARCH_ALLOWED_DOMAINS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean),
};
