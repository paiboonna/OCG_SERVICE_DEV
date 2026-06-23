const fs = require("fs/promises");
const path = require("path");
const pdfParse = require("pdf-parse");
const ExcelJS = require("exceljs");
const WordExtractor = require("word-extractor");
const { maxUploadTextChars, ocrPdfTextMinChars } = require("./config");
const {
  IMAGE_EXTENSIONS,
  isImageExtension,
  readImageWithOcr,
  readPdfWithOcr,
} = require("./ocrClient");

const SUPPORTED_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".pdf",
  ".xlsx",
  ".xls",
  ".doc",
  ".docx",
  ...IMAGE_EXTENSIONS,
]);

let cache = {
  loadedAt: null,
  documents: [],
  chunks: [],
  folders: [],
};

function toRelativePath(uploadDir, filePath) {
  return path.relative(uploadDir, filePath).replace(/\\/g, "/");
}

function normalizeText(value) {
  return String(value || "")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tokenize(value) {
  const tokens = normalizeText(value)
    .toLowerCase()
    .split(/[^\p{L}\p{N}_]+/u)
    .filter((token) => token.length > 1);

  return [...new Set(tokens)];
}

function chunkText(text, chunkSize = 1600, overlap = 220) {
  const cleaned = normalizeText(text);
  if (!cleaned) return [];

  const chunks = [];
  let start = 0;

  while (start < cleaned.length) {
    const end = Math.min(start + chunkSize, cleaned.length);
    const slice = cleaned.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= cleaned.length) break;
    start = Math.max(0, end - overlap);
  }

  return chunks;
}

async function walkFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(fullPath)));
    } else {
      files.push(fullPath);
    }
  }

  return files;
}

async function listTopLevelFolders(uploadDir) {
  const entries = await fs.readdir(uploadDir, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

async function readTextFile(filePath) {
  return fs.readFile(filePath, "utf8");
}

async function readPdf(filePath) {
  const buffer = await fs.readFile(filePath);
  const result = await pdfParse(buffer);
  const text = result.text || "";

  if (normalizeText(text).length >= ocrPdfTextMinChars) {
    return {
      text,
      metadata: {
        ocrUsed: false,
        pdfTextLayerUsed: true,
        pdfPageCount: result.numpages || null,
      },
    };
  }

  const ocrResult = await readPdfWithOcr(filePath);
  return {
    ...ocrResult,
    metadata: {
      ...ocrResult.metadata,
      pdfTextLayerUsed: false,
      pdfTextLayerLength: normalizeText(text).length,
      pdfPageCount: result.numpages || ocrResult.metadata?.ocrPageCount || null,
    },
  };
}

async function readWorkbook(filePath) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const parts = [];

  workbook.eachSheet((worksheet) => {
    const rows = [];
    worksheet.eachRow((row) => {
      const values = row.values
        .slice(1)
        .map((value) => {
          if (value == null) return "";
          if (value instanceof Date) return value.toISOString().slice(0, 10);
          if (typeof value === "object") {
            return value.text || value.result || value.hyperlink || JSON.stringify(value);
          }
          return String(value);
        });
      rows.push(values.join(" | "));
    });

    parts.push(`# Sheet: ${worksheet.name}`);
    parts.push(rows.join("\n"));
  });

  return {
    text: parts.join("\n\n"),
    metadata: {},
  };
}

async function readWord(filePath) {
  const extractor = new WordExtractor();
  const document = await extractor.extract(filePath);
  const text = [
    document.getBody(),
    document.getHeaders(),
    document.getFooters(),
    document.getFootnotes(),
    document.getEndnotes(),
    document.getAnnotations(),
    document.getTextboxes(),
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    text,
    metadata: {},
  };
}

async function readDocument(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(extension)) {
    throw new Error(`Unsupported file type: ${extension || "no extension"}`);
  }
  if (isImageExtension(extension)) return readImageWithOcr(filePath);
  if (extension === ".pdf") return readPdf(filePath);
  if (extension === ".xlsx" || extension === ".xls") return readWorkbook(filePath);
  if (extension === ".doc" || extension === ".docx") return readWord(filePath);
  return {
    text: await readTextFile(filePath),
    metadata: {},
  };
}

function folderFromPath(uploadDir, filePath) {
  const relative = path.relative(uploadDir, filePath);
  const parts = relative.split(path.sep).filter(Boolean);
  return parts.length > 1 ? parts[0] : "general";
}

async function indexDocument(uploadDir, filePath) {
  const relativePath = toRelativePath(uploadDir, filePath);
  const folder = folderFromPath(uploadDir, filePath);

  try {
    const stats = await fs.stat(filePath);
    const readResult = await readDocument(filePath);
    const text = normalizeText(readResult.text).slice(0, maxUploadTextChars);
    const metadata = readResult.metadata || {};
    const document = {
      id: relativePath,
      folder,
      fileName: path.basename(filePath),
      relativePath,
      extension: path.extname(filePath).toLowerCase(),
      supported: true,
      size: stats.size,
      modifiedAt: stats.mtime.toISOString(),
      textLength: text.length,
      ...metadata,
    };

    const chunks = chunkText(text).map((content, index) => ({
      id: `${relativePath}#${index + 1}`,
      documentId: relativePath,
      folder,
      fileName: document.fileName,
      relativePath,
      index: index + 1,
      content,
      tokens: tokenize(`${relativePath} ${folder} ${content}`),
    }));

    return { document, chunks };
  } catch (error) {
    return {
      document: {
        id: relativePath,
        folder,
        fileName: path.basename(filePath),
        relativePath,
        extension: path.extname(filePath).toLowerCase(),
        supported: SUPPORTED_EXTENSIONS.has(path.extname(filePath).toLowerCase()),
        error: error.message,
      },
      chunks: [],
    };
  }
}

async function rebuildFolders(uploadDir, documents) {
  const topLevelFolders = await listTopLevelFolders(uploadDir);
  const folders = [...new Set([...topLevelFolders, ...documents.map((doc) => doc.folder)])].sort();
  return folders;
}

async function loadDocuments(uploadDir) {
  await fs.mkdir(uploadDir, { recursive: true });
  const filePaths = await walkFiles(uploadDir);
  const indexed = await Promise.all(filePaths.map((filePath) => indexDocument(uploadDir, filePath)));
  const documents = indexed.map((item) => item.document);
  const chunks = indexed.flatMap((item) => item.chunks);
  const folders = await rebuildFolders(uploadDir, documents);

  cache = {
    loadedAt: new Date().toISOString(),
    documents,
    chunks,
    folders,
  };

  return cache;
}

async function addDocument(uploadDir, filePath) {
  await fs.mkdir(uploadDir, { recursive: true });
  const indexed = await indexDocument(uploadDir, filePath);
  const documentId = indexed.document.id;
  const documents = [
    ...cache.documents.filter((doc) => doc.id !== documentId),
    indexed.document,
  ].sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  const chunks = [
    ...cache.chunks.filter((chunk) => chunk.documentId !== documentId),
    ...indexed.chunks,
  ];
  const folders = await rebuildFolders(uploadDir, documents);

  cache = {
    loadedAt: new Date().toISOString(),
    documents,
    chunks,
    folders,
  };

  return { store: cache, document: indexed.document, chunkCount: indexed.chunks.length };
}

function getStore() {
  return cache;
}

function searchChunks(question, options = {}) {
  const queryTokens = tokenize(question);
  const selectedFolder = options.folder && options.folder !== "all" ? options.folder : null;
  const candidateChunks = selectedFolder
    ? cache.chunks.filter((chunk) => chunk.folder === selectedFolder)
    : cache.chunks;

  const scored = candidateChunks
    .map((chunk) => {
      const matches = queryTokens.filter((token) => chunk.tokens.includes(token));
      const folderBoost = selectedFolder && chunk.folder === selectedFolder ? 2 : 0;
      const nameBoost = queryTokens.some((token) =>
        chunk.relativePath.toLowerCase().includes(token)
      )
        ? 2
        : 0;

      return {
        ...chunk,
        score: matches.length + folderBoost + nameBoost,
      };
    })
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score || a.relativePath.localeCompare(b.relativePath));

  if (scored.length) return scored.slice(0, options.limit || 8);

  return candidateChunks.slice(0, options.limit || 8).map((chunk) => ({
    ...chunk,
    score: 0,
  }));
}

module.exports = {
  addDocument,
  getStore,
  loadDocuments,
  searchChunks,
  SUPPORTED_EXTENSIONS,
};
