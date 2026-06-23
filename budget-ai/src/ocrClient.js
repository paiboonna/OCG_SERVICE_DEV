const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const { createCanvas } = require("canvas");
const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
const Tesseract = require("tesseract.js");
const {
  ocrCacheDir,
  ocrLanguage,
  ocrPdfMaxPages,
  ocrPdfRenderScale,
} = require("./config");

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"]);

function isImageExtension(extension) {
  return IMAGE_EXTENSIONS.has(String(extension || "").toLowerCase());
}

function average(values) {
  const numbers = values.filter((value) => Number.isFinite(value));
  if (!numbers.length) return null;
  return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

async function fileHash(filePath, extra = "") {
  const buffer = await fs.readFile(filePath);
  return crypto
    .createHash("sha256")
    .update(buffer)
    .update(String(extra))
    .digest("hex");
}

async function readCache(cacheKey) {
  try {
    const text = await fs.readFile(path.join(ocrCacheDir, `${cacheKey}.json`), "utf8");
    return JSON.parse(text);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function writeCache(cacheKey, result) {
  await fs.mkdir(ocrCacheDir, { recursive: true });
  await fs.writeFile(path.join(ocrCacheDir, `${cacheKey}.json`), JSON.stringify(result, null, 2), "utf8");
}

async function recognizeImage(imageInput) {
  const result = await Tesseract.recognize(imageInput, ocrLanguage, {
    logger: () => {},
  });
  const text = String(result.data?.text || "").trim();
  const confidence = Number(result.data?.confidence);
  return {
    text,
    confidence: Number.isFinite(confidence) ? confidence : null,
  };
}

async function readImageWithOcr(filePath) {
  const cacheKey = await fileHash(filePath, `image:${ocrLanguage}`);
  const cached = await readCache(cacheKey);
  if (cached) {
    return {
      ...cached,
      metadata: {
        ...cached.metadata,
        ocrCacheHit: true,
      },
    };
  }

  const recognized = await recognizeImage(filePath);
  const result = {
    text: recognized.text,
    metadata: {
      ocrUsed: true,
      ocrType: "image",
      ocrLanguage,
      ocrConfidence: recognized.confidence,
      ocrCacheHit: false,
    },
  };

  await writeCache(cacheKey, result);
  return result;
}

async function renderPdfPageToPngBuffer(page, scale) {
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const context = canvas.getContext("2d");
  await page.render({
    canvasContext: context,
    viewport,
  }).promise;
  return canvas.toBuffer("image/png");
}

async function readPdfWithOcr(filePath) {
  const cacheKey = await fileHash(filePath, `pdf:${ocrLanguage}:${ocrPdfMaxPages}:${ocrPdfRenderScale}`);
  const cached = await readCache(cacheKey);
  if (cached) {
    return {
      ...cached,
      metadata: {
        ...cached.metadata,
        ocrCacheHit: true,
      },
    };
  }

  const data = new Uint8Array(await fs.readFile(filePath));
  const document = await pdfjs.getDocument({
    data,
    disableWorker: true,
    useSystemFonts: true,
  }).promise;

  const pageCount = document.numPages;
  const pagesToRead = Math.min(pageCount, Math.max(1, ocrPdfMaxPages));
  const parts = [];
  const confidences = [];

  try {
    for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const imageBuffer = await renderPdfPageToPngBuffer(page, ocrPdfRenderScale);
      const recognized = await recognizeImage(imageBuffer);
      if (recognized.confidence != null) confidences.push(recognized.confidence);
      parts.push(`# OCR Page ${pageNumber}\n${recognized.text}`);
      page.cleanup();
    }
  } finally {
    await document.destroy();
  }

  const result = {
    text: parts.join("\n\n").trim(),
    metadata: {
      ocrUsed: true,
      ocrType: "pdf",
      ocrLanguage,
      ocrConfidence: average(confidences),
      ocrPageCount: pageCount,
      ocrProcessedPages: pagesToRead,
      ocrTruncated: pageCount > pagesToRead,
      ocrCacheHit: false,
    },
  };

  await writeCache(cacheKey, result);
  return result;
}

module.exports = {
  IMAGE_EXTENSIONS,
  isImageExtension,
  readImageWithOcr,
  readPdfWithOcr,
};
