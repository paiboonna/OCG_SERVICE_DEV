const express = require("express");
const cors = require("cors");
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const OpenAI = require("openai");
const { port, uploadDir, maxContextChunks } = require("./config");
const {
  askLlm,
  getAnthropicApiKeyInfo,
  getEnabledProviderIds,
  getProviderStatus,
  setProviderEnabled,
} = require("./llmClient");
const {
  deleteTurn,
  getHistory,
  getRecentMemory,
  normalizeUser,
  saveTurn,
  updateTurn,
} = require("./conversationStore");
const {
  addDocument,
  getStore,
  loadDocuments,
  searchChunks,
  SUPPORTED_EXTENSIONS,
} = require("./documentStore");
const {
  getExternalSearchStatus,
  searchExternal,
} = require("./externalSearchClient");

const app = express();
const publicDir = path.resolve(__dirname, "..", "public");
const generatedImagesDir = path.resolve(__dirname, "..", "data", "generated-images");
const generatedAudioDir = path.resolve(__dirname, "..", "data", "generated-audio");

app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(publicDir));
app.use("/generated-images", express.static(generatedImagesDir));
app.use("/generated-audio", express.static(generatedAudioDir));

app.get("/health", (req, res) => {
  const store = getStore();
  res.json({
    ok: true,
    loadedAt: store.loadedAt,
    documentCount: store.documents.length,
    chunkCount: store.chunks.length,
  });
});

app.get("/api/budget-ai/status", (req, res) => {
  const store = getStore();
  res.json({
    loadedAt: store.loadedAt,
    folders: store.folders,
    documents: store.documents.map(({ textLength, ...doc }) => doc),
    documentCount: store.documents.length,
    chunkCount: store.chunks.length,
    hasOpenAiKey: Boolean(process.env.OPENAI_API_KEY),
    hasThaiLlmKey: Boolean(process.env.THAILLM_API_KEY),
    hasAnthropicApiKey: Boolean(process.env.ANTHROPIC_API_KEY),
    hasAnthropicAdminAuth: Boolean(process.env.ANTHROPIC_API_KEY_ID && process.env.ANTHROPIC_OAUTH_TOKEN),
    providers: getProviderStatus(),
    externalSearch: getExternalSearchStatus(),
  });
});

app.get("/api/budget-ai/anthropic/api-key", async (req, res, next) => {
  try {
    const result = await getAnthropicApiKeyInfo();
    res.json(result);
  } catch (error) {
    next(error);
  }
});

function updateEnvValue(key, value) {
  const envPath = path.resolve(__dirname, "..", ".env");
  const text = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const lines = text ? text.split(/\r?\n/) : [];
  let found = false;
  const nextLines = lines.map((line) => {
    if (line.startsWith(`${key}=`)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });

  if (!found) {
    nextLines.push(`${key}=${value}`);
  }

  fs.writeFileSync(envPath, nextLines.join("\n"), "utf8");
}

app.patch("/api/budget-ai/providers/:providerId", (req, res, next) => {
  try {
    const providerId = String(req.params.providerId || "").trim();
    const enabled = Boolean(req.body?.enabled);
    const providers = setProviderEnabled(providerId, enabled);
    const enabledProviderValue = getEnabledProviderIds().join(",");

    process.env.LLM_ENABLED_PROVIDERS = enabledProviderValue;
    updateEnvValue("LLM_ENABLED_PROVIDERS", enabledProviderValue);

    res.json({
      providers,
      enabledProviders: enabledProviderValue,
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/budget-ai/history", async (req, res, next) => {
  try {
    const user = normalizeUser(req.body?.user || {});
    const limit = Number(req.body?.limit || 20);
    const history = await getHistory(user, limit);
    res.json(history);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/budget-ai/history/:turnId", async (req, res, next) => {
  try {
    const user = normalizeUser(req.body?.user || {});
    const turnId = String(req.params.turnId || "").trim();
    const turn = await updateTurn(user, turnId, {
      question: req.body?.question,
    });
    res.json({ turn });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/budget-ai/history/:turnId", async (req, res, next) => {
  try {
    const user = normalizeUser(req.body?.user || {});
    const turnId = String(req.params.turnId || "").trim();
    const result = await deleteTurn(user, turnId);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post("/api/budget-ai/history/delete", async (req, res, next) => {
  try {
    const user = normalizeUser(req.body?.user || {});
    const turnId = String(req.body?.turnId || "").trim();
    const result = await deleteTurn(user, turnId);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post("/api/budget-ai/history/:turnId/delete", async (req, res, next) => {
  try {
    const user = normalizeUser(req.body?.user || {});
    const turnId = String(req.params.turnId || "").trim();
    const result = await deleteTurn(user, turnId);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

function safePathPart(value, fallback) {
  const decoded = decodeURIComponent(String(value || "")).trim();
  const safe = decoded
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .replace(/\s+/g, " ")
    .replace(/^\.+/, "")
    .trim();
  return safe || fallback;
}

function safeFolderPath(value, fallback) {
  const decoded = decodeURIComponent(String(value || "")).trim();
  const parts = decoded
    .split(/[\\/]+/)
    .map((part) => safePathPart(part, ""))
    .filter(Boolean);
  return parts.length ? path.join(...parts) : fallback;
}

app.post(
  "/api/budget-ai/upload",
  express.raw({ type: "application/octet-stream", limit: "100mb" }),
  async (req, res, next) => {
    try {
      const fileName = safePathPart(req.headers["x-file-name"], `document-${Date.now()}.txt`);
      const folder = safeFolderPath(req.headers["x-folder"], "general");
      const extension = path.extname(fileName).toLowerCase();

      if (!SUPPORTED_EXTENSIONS.has(extension)) {
        const error = new Error(`Unsupported file type: ${extension || "no extension"}`);
        error.status = 400;
        throw error;
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        const error = new Error("Upload file is empty");
        error.status = 400;
        throw error;
      }

      const targetDir = path.resolve(uploadDir, folder);
      const targetPath = path.resolve(targetDir, fileName);

      if (!targetPath.startsWith(path.resolve(uploadDir) + path.sep)) {
        const error = new Error("Invalid upload path");
        error.status = 400;
        throw error;
      }

      await fsp.mkdir(targetDir, { recursive: true });
      await fsp.writeFile(targetPath, req.body);

      const { store, document, chunkCount } = await addDocument(uploadDir, targetPath);
      res.json({
        uploaded: document,
        uploadedChunkCount: chunkCount,
        loadedAt: store.loadedAt,
        folders: store.folders,
        documents: store.documents.map(({ textLength, ...doc }) => doc),
        documentCount: store.documents.length,
        chunkCount: store.chunks.length,
      });
    } catch (error) {
      next(error);
    }
  }
);

app.post("/api/budget-ai/reload", async (req, res, next) => {
  try {
    const store = await loadDocuments(uploadDir);
    res.json({
      loadedAt: store.loadedAt,
      folders: store.folders,
      documentCount: store.documents.length,
      chunkCount: store.chunks.length,
    });
  } catch (error) {
    next(error);
  }
});

function shortLabel(value, maxLength = 48) {
  const text = String(value || "").replace(/\s+/g, " ").replace(/\*\*/g, "").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3)}...`;
}

function inferVisualizationType(question, answer) {
  const text = `${question || ""} ${answer || ""}`.toLowerCase();
  if (/pie|วงกลม|สัดส่วน|เปอร์เซ็นต์|ร้อยละ|percent/.test(text)) return "pie";
  if (/line|เส้น|แนวโน้ม|trend|รายเดือน|รายปี|timeline|เวลา/.test(text)) return "line";
  if (/bar|แท่ง|กราฟ|chart|เปรียบเทียบ|เทียบ/.test(text)) return "bar";
  return "bar";
}

function extractVisualizationData(answer) {
  const lines = String(answer || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rows = [];

  for (const line of lines) {
    const match = line.match(/^(.{1,90}?)(?:[:：=]\s*|\s+)(-?\d[\d,]*(?:\.\d+)?)\s*([^\s,.;]*)/u);
    if (!match) continue;

    const name = shortLabel(
      match[1]
        .replace(/^[\s*•\-–—]+/, "")
        .replace(/^\d+[.)]\s*/, "")
    );
    const value = Number(String(match[2]).replace(/,/g, ""));
    const unit = String(match[3] || "").trim();

    if (!name || !Number.isFinite(value)) continue;
    if (!unit && value >= 2400 && value <= 2600) continue;

    rows.push({ name, value, unit });
  }

  return rows.slice(0, 12);
}

function shouldBuildDashboard(question) {
  return /(dashboard|แดชบอร์ด|ดาชบอร์ด|สร้างกราฟ|ทำกราฟ|แสดงกราฟ|กราฟ|chart|visualization|visualize|pie|bar|line|แท่ง|วงกลม|เส้น)/i.test(
    String(question || "")
  );
}

function buildVisualization({ question, answer }) {
  if (!shouldBuildDashboard(question)) return null;

  const data = extractVisualizationData(answer);
  if (!data.length) return null;

  const unitCounts = data.reduce((acc, item) => {
    const key = item.unit || "";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const unit = Object.entries(unitCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const chartData = data.filter((item) => (item.unit || "") === unit || data.length < 3).slice(0, 10);

  if (!chartData.length) return null;

  return {
    type: inferVisualizationType(question, answer),
    title: "กราฟิกสรุปจากคำตอบ",
    unit,
    data: chartData.map((item) => ({
      name: item.name,
      value: item.value,
    })),
  };
}

function sanitizeImagePrompt(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1800);
}

function sanitizeTtsText(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_#>`~|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 3800);
}

async function generateOpenAiSpeech({ text, voice }) {
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error("OPENAI_API_KEY is required for OpenAI TTS");
    error.status = 400;
    throw error;
  }

  const input = sanitizeTtsText(text);
  if (!input) {
    const error = new Error("Text is required for TTS");
    error.status = 400;
    throw error;
  }

  const model = process.env.OPENAI_TTS_MODEL || "tts-1";
  const selectedVoice = voice || process.env.OPENAI_TTS_VOICE || "alloy";
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await client.audio.speech.create({
    model,
    voice: selectedVoice,
    input,
    response_format: "mp3",
  });
  const audioBuffer = Buffer.from(await response.arrayBuffer());

  await fsp.mkdir(generatedAudioDir, { recursive: true });
  const fileName = `budget_ai_tts_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.mp3`;
  await fsp.writeFile(path.join(generatedAudioDir, fileName), audioBuffer);

  return {
    fileName,
    model,
    voice: selectedVoice,
    createdAt: new Date().toISOString(),
  };
}

function normalizeAudioPayload(audio, req) {
  if (!audio) return null;
  const fileName = audio.fileName || "";
  return {
    audioUrl: fileName ? `${req.protocol}://${req.get("host")}/generated-audio/${fileName}` : audio.audioUrl || "",
    model: audio.model || "",
    voice: audio.voice || "",
    createdAt: audio.createdAt || new Date().toISOString(),
  };
}

function buildImagePrompt({ question, answer, kind }) {
  const imageKind = sanitizeImagePrompt(kind || "infographic");
  const userQuestion = sanitizeImagePrompt(question);
  const answerSummary = sanitizeImagePrompt(answer);

  return [
    `Create a clean Thai-language ${imageKind} for a government budget assistant.`,
    "Style: professional public-sector infographic, white background, blue/green accents, readable Thai typography, clear hierarchy, no logos, no watermarks.",
    "Use only concise Thai labels. If exact numbers are unclear, visualize concepts rather than inventing numbers.",
    `User request: ${userQuestion}`,
    `Answer content to visualize: ${answerSummary}`,
  ].join("\n");
}

function shouldBuildDiagram(question) {
  return /(diagram|flow|mind map|mindmap|แผนภาพ|ผัง|ผังงาน|โฟลว์|มายด์แมป|แผนผังความคิด|ขั้นตอน)/i.test(
    String(question || "")
  );
}

function inferDiagramType(question) {
  const text = String(question || "").toLowerCase();
  if (/mind map|mindmap|มายด์แมป|แผนผังความคิด/.test(text)) return "mindmap";
  return "flowchart";
}

function mermaidLabel(value, maxLength = 54) {
  return shortLabel(value, maxLength)
    .replace(/["`{}[\]<>|]/g, "")
    .replace(/[:：]+$/g, "")
    .trim();
}

function extractDiagramItems(answer) {
  const lines = String(answer || "")
    .split(/\r?\n/)
    .map((line) => mermaidLabel(line.replace(/^[\s*•\-–—]+/, "").replace(/^\d+[.)]\s*/, "")))
    .filter((line) => line && line.length >= 3);

  const unique = [];
  for (const line of lines) {
    if (!unique.includes(line)) unique.push(line);
    if (unique.length >= 8) break;
  }

  return unique;
}

function buildMermaidDiagram({ question, answer }) {
  if (!shouldBuildDiagram(question)) return null;

  const type = inferDiagramType(question);
  const items = extractDiagramItems(answer);
  if (!items.length) return null;

  if (type === "mindmap") {
    const code = [
      "mindmap",
      "  root((สรุปข้อมูล))",
      ...items.map((item) => `    ${item}`),
    ].join("\n");

    return {
      type,
      title: "Mind map",
      code,
      createdAt: new Date().toISOString(),
    };
  }

  const code = [
    "flowchart TD",
    '  A["คำถาม"] --> B["สรุปคำตอบ"]',
    ...items.map((item, index) => {
      const nodeId = `N${index + 1}`;
      const prevNodeId = index === 0 ? "B" : `N${index}`;
      return `  ${prevNodeId} --> ${nodeId}["${item}"]`;
    }),
  ].join("\n");

  return {
    type,
    title: "Flow diagram",
    code,
    createdAt: new Date().toISOString(),
  };
}

function normalizeImagePayload(image, req) {
  if (!image) return null;

  const fileName = image.fileName || "";
  const url = fileName ? `${req.protocol}://${req.get("host")}/generated-images/${fileName}` : image.url || "";

  return {
    url,
    prompt: image.prompt || "",
    model: image.model || "",
    createdAt: image.createdAt || new Date().toISOString(),
  };
}

app.post("/api/budget-ai/diagram", async (req, res, next) => {
  try {
    const question = String(req.body?.question || "").trim();
    const answer = String(req.body?.answer || "").trim();
    const turnId = String(req.body?.turnId || "").trim();
    const user = normalizeUser(req.body?.user || {});

    if (!question && !answer) {
      return res.status(400).json({ error: "Question or answer is required for diagram generation" });
    }

    const diagram = buildMermaidDiagram({ question, answer });
    if (!diagram) {
      return res.status(400).json({ error: "Diagram could not be generated from this answer" });
    }

    if (turnId) {
      await updateTurn(user, turnId, { diagram });
    }

    res.json({ diagram });
  } catch (error) {
    next(error);
  }
});

app.post("/api/budget-ai/tts", async (req, res, next) => {
  try {
    const text = String(req.body?.text || "").trim();
    const voice = String(req.body?.voice || process.env.OPENAI_TTS_VOICE || "alloy").trim();

    const audio = await generateOpenAiSpeech({ text, voice });
    res.json({ audio: normalizeAudioPayload(audio, req) });
  } catch (error) {
    next(error);
  }
});

async function generateOpenAiImage({ prompt, size = "1024x1024" }) {
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error("OPENAI_API_KEY is required for image generation");
    error.status = 400;
    throw error;
  }

  const model = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const result = await client.images.generate({
    model,
    prompt,
    size,
    n: 1,
  });
  const b64 = result.data?.[0]?.b64_json;

  if (!b64) {
    const error = new Error("Image generation did not return image data");
    error.status = 502;
    throw error;
  }

  await fsp.mkdir(generatedImagesDir, { recursive: true });
  const fileName = `budget_ai_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`;
  await fsp.writeFile(path.join(generatedImagesDir, fileName), Buffer.from(b64, "base64"));

  return {
    fileName,
    prompt,
    model,
    createdAt: new Date().toISOString(),
  };
}

app.post("/api/budget-ai/image", async (req, res, next) => {
  try {
    const question = String(req.body?.question || "").trim();
    const answer = String(req.body?.answer || "").trim();
    const kind = String(req.body?.kind || "infographic").trim();
    const turnId = String(req.body?.turnId || "").trim();
    const user = normalizeUser(req.body?.user || {});

    if (!question && !answer) {
      return res.status(400).json({ error: "Question or answer is required for image generation" });
    }

    const prompt = buildImagePrompt({ question, answer, kind });
    const generated = await generateOpenAiImage({
      prompt,
      size: String(req.body?.size || "1024x1024"),
    });
    const image = normalizeImagePayload(generated, req);

    if (turnId) {
      await updateTurn(user, turnId, { image });
    }

    res.json({ image });
  } catch (error) {
    next(error);
  }
});

app.post("/api/budget-ai/chat", async (req, res, next) => {
  try {
    const question = String(req.body?.question || "").trim();
    const mode = String(req.body?.mode || "ถามตอบ").trim();
    const folder = String(req.body?.folder || "all").trim();
    const provider = String(req.body?.provider || "auto").trim();
    const user = normalizeUser(req.body?.user || {});
    const externalSearchRequested = Boolean(req.body?.externalSearch);

    if (!question) {
      return res.status(400).json({ error: "กรุณาระบุคำถาม" });
    }

    const internalContexts = searchChunks(question, {
      folder,
      limit: maxContextChunks,
    });
    const externalContexts = externalSearchRequested
      ? await searchExternal(question, { limit: Math.min(5, maxContextChunks) })
      : [];
    const contexts = [...internalContexts, ...externalContexts];
    const memory = await getRecentMemory(user, 6);
    const result = await askLlm({
      question,
      mode,
      folder,
      provider,
      contexts,
      memory,
    });
    const sources = contexts.map(({ content, tokens, ...source }) => ({
      ...source,
      excerpt: content.slice(0, 360),
    }));
    const visualization = buildVisualization({
      question,
      answer: result.answer,
    });
    const diagram = buildMermaidDiagram({
      question,
      answer: result.answer,
    });
    const savedTurn = await saveTurn(user, {
      question,
      answer: result.answer,
      provider: result.provider,
      providerLabel: result.providerLabel,
      model: result.model,
      folder,
      mode,
      visualization,
      diagram,
      sources,
      externalSearchUsed: externalSearchRequested,
    });

    res.json({
      answer: result.answer,
      model: result.model,
      provider: result.provider,
      providerLabel: result.providerLabel,
      visualization,
      diagram,
      memoryCount: memory.length,
      savedTurnId: savedTurn.id,
      loadedAt: getStore().loadedAt,
      sources,
      externalSearch: {
        requested: externalSearchRequested,
        used: externalSearchRequested && externalContexts.length > 0,
        resultCount: externalContexts.length,
        status: getExternalSearchStatus(),
      },
    });
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status || 500).json({
    error: error.message || "Budget AI service error",
  });
});

loadDocuments(uploadDir)
  .then((store) => {
    app.listen(port, () => {
      console.log(
        `Budget AI service running on http://localhost:${port} (${store.documents.length} docs, ${store.chunks.length} chunks)`
      );
    });
  })
  .catch((error) => {
    console.error("Cannot load documents", error);
    process.exit(1);
  });
