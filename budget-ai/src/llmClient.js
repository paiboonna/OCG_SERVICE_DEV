const OpenAI = require("openai");
const {
  defaultProvider,
  enabledProviders,
  anthropicBaseUrl,
  anthropicModel,
  anthropicVersion,
  openAiModel,
  thaiLlmBaseUrl,
  thaiLlmModel,
} = require("./config");

const PROVIDERS = {
  openai: {
    id: "openai",
    label: "OPENAI",
    keyEnv: "OPENAI_API_KEY",
    model: openAiModel,
  },
  thaillm: {
    id: "thaillm",
    label: "THAILLM",
    keyEnv: "THAILLM_API_KEY",
    model: thaiLlmModel,
    baseURL: thaiLlmBaseUrl,
  },
  anthropic: {
    id: "anthropic",
    label: "ANTHROPIC",
    keyEnv: "ANTHROPIC_API_KEY",
    model: anthropicModel,
    baseURL: anthropicBaseUrl,
  },
};

const activeProviderIds = new Set(enabledProviders);

function isProviderEnabled(providerId) {
  return activeProviderIds.has(providerId);
}

function getEnabledProviderIds() {
  return Object.keys(PROVIDERS).filter((providerId) => activeProviderIds.has(providerId));
}

function setProviderEnabled(providerId, enabled) {
  if (!PROVIDERS[providerId]) {
    const error = new Error(`Unknown LLM provider: ${providerId}`);
    error.status = 400;
    throw error;
  }

  if (enabled) {
    activeProviderIds.add(providerId);
  } else {
    activeProviderIds.delete(providerId);
  }

  return getProviderStatus();
}

function firstReadyProvider() {
  return Object.values(PROVIDERS).find(
    (provider) => isProviderEnabled(provider.id) && process.env[provider.keyEnv]
  );
}

function getProviderStatus() {
  return Object.values(PROVIDERS).map((provider) => ({
    id: provider.id,
    label: provider.label,
    model: provider.model,
    baseURL: provider.baseURL || null,
    enabled: isProviderEnabled(provider.id),
    ready: isProviderEnabled(provider.id) && Boolean(process.env[provider.keyEnv]),
  }));
}

function resolveProvider(requestedProvider) {
  const requested = requestedProvider || defaultProvider;

  if (requested === "auto") {
    return firstReadyProvider() || null;
  }

  if (PROVIDERS[requested] && isProviderEnabled(requested)) {
    return PROVIDERS[requested];
  }

  return firstReadyProvider() || null;
}

function createClient(provider) {
  const apiKey = process.env[provider.keyEnv];
  if (!apiKey) return null;

  if (provider.id === "thaillm" || provider.id === "anthropic") {
    return { provider, apiKey };
  }

  return new OpenAI({
    apiKey,
    baseURL: provider.baseURL,
  });
}

const ANALYSIS_KEYWORDS = [
  "วิเคราะห์",
  "คิดวิเคราะห์",
  "ช่วยคิด",
  "ช่วยคิดวิเคราะห์",
  "ช่วยคิดเชิงลึก",
  "วิเคราะห์สาเหตุ",
  "วิเคราะห์ผลกระทบ",
  "ประเมิน",
  "ข้อสังเกต",
  "ความเสี่ยง",
  "แนวโน้ม",
  "เปรียบเทียบ",
  "แนะนำ",
  "ข้อเสนอแนะ",
  "ควรทำอย่างไร",
  "จัดลำดับความสำคัญ",
  "ทางเลือกดำเนินการ",
  "ข้อดีข้อเสีย",
  "สิ่งที่ควรตรวจสอบต่อ",
  "สมมติฐาน",
  "ข้อจำกัดข้อมูล",
  "สรุปเชิงวิเคราะห์",
];

function isAnalysisQuestion(question) {
  const text = String(question || "").toLowerCase();
  return ANALYSIS_KEYWORDS.some((keyword) => text.includes(keyword.toLowerCase()));
}

function buildEvidenceInstruction(question) {
  if (isAnalysisQuestion(question)) {
    return [
      "ผู้ใช้ต้องการให้ช่วยคิดวิเคราะห์เพิ่มเติมจากเอกสาร",
      "ให้ใช้ข้อมูลจากเอกสารเป็นหลัก แล้วสามารถวิเคราะห์ ตีความ ประเมินความเสี่ยง หรือให้ข้อเสนอแนะเพิ่มเติมได้",
      "ต้องแยกคำตอบให้ชัดเจนระหว่าง 'ข้อมูลจากเอกสาร' กับ 'ข้อวิเคราะห์เพิ่มเติม'",
      "ถ้าข้อใดเป็นการวิเคราะห์ของ AI ให้ระบุว่าเป็นข้อวิเคราะห์ ไม่ใช่ข้อความที่พบตรง ๆ ในเอกสาร",
      "ห้ามแต่งตัวเลข ชื่อเอกสาร แหล่งอ้างอิง หรือข้อเท็จจริงที่ไม่มีในบริบทเอกสาร",
    ].join("\n");
  }

  return [
    "ผู้ใช้ไม่ได้ขอให้ช่วยคิดวิเคราะห์เพิ่มเติม",
    "ให้ตอบเฉพาะข้อมูลที่พบในบริบทเอกสารเท่านั้น",
    "ห้ามเดา ห้ามตีความเพิ่ม ห้ามให้ข้อเสนอแนะเอง และห้ามเติมข้อมูลนอกเอกสาร",
    "ถ้าเอกสารไม่มีข้อมูลพอ ให้ตอบว่าไม่พบข้อมูลในเอกสารที่มีอยู่ และบอกว่าควรตรวจสอบเอกสารหรือหมวดใดต่อ",
  ].join("\n");
}

function buildPrompt({ question, mode, folder, contexts, memory = [] }) {
  const contextText = contexts
    .map(
      (item, index) => {
        const sourceType = item.sourceType === "external" ? "external web" : "internal document";
        const url = item.url ? `, url: ${item.url}` : "";
        return `[${index + 1}] ${item.relativePath} (source: ${sourceType}, folder: ${item.folder}, chunk: ${item.index}${url})\n${item.content}`;
      }
    )
    .join("\n\n");

  const memoryText = memory
    .map(
      (item, index) =>
        `[${index + 1}] User: ${item.question}\nAssistant: ${String(item.answer || "").slice(0, 1200)}`
    )
    .join("\n\n");

  return [
    {
      role: "system",
      content: [
        "You are an AI assistant for Thai accounting, budgeting, planning, and budget control work.",
        "Always answer in Thai.",
        "Use the supplied document context as the main evidence.",
        "If external web context is supplied, clearly distinguish it from internal documents and include the source URL when using it.",
        "Use the user's recent conversation memory only to understand follow-up questions and preferences.",
        "Do not invent numbers or references.",
        "If the documents do not contain enough information, say that clearly and suggest what to check next.",
        "",
        buildEvidenceInstruction(question),
      ].join("\n"),
    },
    {
      role: "user",
      content: `โหมดงาน: ${mode || "ถามตอบ"}\nหมวดเอกสารที่เลือก: ${
        folder || "ทั้งหมด"
      }\n\nประวัติถามตอบล่าสุดของผู้ใช้นี้:\n${memoryText || "ยังไม่มีประวัติ"}\n\nบริบทจากเอกสาร:\n${contextText || "ยังไม่มีเอกสารที่ค้นพบ"}\n\nคำถาม:\n${question}`,
    },
  ];
}

async function askLlm({ question, mode, folder, contexts, memory, provider: requestedProvider }) {
  const provider = resolveProvider(requestedProvider);

  if (!provider) {
    return {
      answer: "ยังไม่ได้เปิดใช้งาน LLM provider ใด ๆ ครับ กรุณาเปิด OpenAI, ThaiLLM หรือ Anthropic ก่อนถามคำถาม",
      model: null,
      provider: null,
      providerLabel: "LLM",
    };
  }

  const client = createClient(provider);

  if (!client) {
    return {
      answer: `ยังไม่ได้ตั้งค่า ${provider.keyEnv} ใน budget-ai จึงยังเรียก ${provider.label} ไม่ได้ครับ แต่ระบบอ่านเอกสารและเตรียมบริบทจากไฟล์ให้แล้ว`,
      model: null,
      provider: provider.id,
      providerLabel: provider.label,
    };
  }

  try {
    if (provider.id === "thaillm") {
      return await askThaiLlm({ provider, apiKey: client.apiKey, question, mode, folder, contexts, memory });
    }

    if (provider.id === "anthropic") {
      return await askAnthropic({ provider, apiKey: client.apiKey, question, mode, folder, contexts, memory });
    }

    const completion = await client.chat.completions.create({
      model: provider.model,
      messages: buildPrompt({ question, mode, folder, contexts, memory }),
      temperature: 0.2,
      max_tokens: 2048,
    });

    return {
      answer: completion.choices?.[0]?.message?.content?.trim() || "ไม่พบคำตอบจากโมเดล",
      model: provider.model,
      provider: provider.id,
      providerLabel: provider.label,
    };
  } catch (error) {
    if (error.status === 429) {
      return {
        answer: `เชื่อมต่อ ${provider.label} ได้แล้ว แต่บัญชีหรือโปรเจกต์ของ API key นี้มี quota ไม่พอหรือถูกจำกัดการใช้งานครับ กรุณาตรวจสอบ billing, usage limit หรือ project quota`,
        model: provider.model,
        provider: provider.id,
        providerLabel: provider.label,
      };
    }

    if (error.status === 401 || error.status === 403) {
      return {
        answer: `${provider.keyEnv} ถูกโหลดแล้ว แต่ ${provider.label} ปฏิเสธสิทธิ์การใช้งาน กรุณาตรวจสอบว่า key ถูกต้องและยังใช้งานได้`,
        model: provider.model,
        provider: provider.id,
        providerLabel: provider.label,
      };
    }

    throw error;
  }
}

function cleanModelAnswer(value) {
  return String(value || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .trim();
}

async function askThaiLlm({ provider, apiKey, question, mode, folder, contexts, memory }) {
  const response = await fetch(`${provider.baseURL.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: provider.model,
      messages: buildPrompt({ question, mode, folder, contexts, memory }),
      temperature: 0.2,
      max_tokens: 2048,
    }),
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.error?.message || data?.message || text || response.statusText);
    error.status = response.status;
    throw error;
  }

  return {
    answer: cleanModelAnswer(data?.choices?.[0]?.message?.content) || "ไม่พบคำตอบจากโมเดล",
    model: provider.model,
    provider: provider.id,
    providerLabel: provider.label,
  };
}

function anthropicMessages({ question, mode, folder, contexts, memory }) {
  const prompt = buildPrompt({ question, mode, folder, contexts, memory });
  const system = prompt.find((item) => item.role === "system")?.content || "";
  const user = prompt.find((item) => item.role === "user")?.content || question;

  return {
    system,
    messages: [{ role: "user", content: user }],
  };
}

function extractAnthropicAnswer(data) {
  const content = data?.content || [];
  return content
    .map((item) => (item.type === "text" ? item.text : ""))
    .filter(Boolean)
    .join("\n")
    .trim();
}

async function askAnthropic({ provider, apiKey, question, mode, folder, contexts, memory }) {
  const body = anthropicMessages({ question, mode, folder, contexts, memory });
  const response = await fetch(`${provider.baseURL.replace(/\/$/, "")}/messages`, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": anthropicVersion,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: provider.model,
      max_tokens: 2048,
      temperature: 0.2,
      system: body.system,
      messages: body.messages,
    }),
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.error?.message || data?.message || text || response.statusText);
    error.status = response.status;
    throw error;
  }

  return {
    answer: extractAnthropicAnswer(data) || "ไม่พบคำตอบจากโมเดล",
    model: provider.model,
    provider: provider.id,
    providerLabel: provider.label,
  };
}

async function getAnthropicApiKeyInfo() {
  const apiKeyId = process.env.ANTHROPIC_API_KEY_ID;
  const oauthToken = process.env.ANTHROPIC_OAUTH_TOKEN;

  if (!apiKeyId || !oauthToken) {
    return {
      ready: false,
      message: "ต้องตั้งค่า ANTHROPIC_API_KEY_ID และ ANTHROPIC_OAUTH_TOKEN ก่อน",
    };
  }

  const response = await fetch(
    `${anthropicBaseUrl.replace(/\/$/, "")}/organizations/api_keys/${encodeURIComponent(apiKeyId)}`,
    {
      headers: {
        "anthropic-version": anthropicVersion,
        authorization: `Bearer ${oauthToken}`,
      },
    }
  );

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.error?.message || data?.message || text || response.statusText);
    error.status = response.status;
    throw error;
  }

  return {
    ready: true,
    data,
  };
}

module.exports = {
  askLlm,
  buildPrompt,
  getAnthropicApiKeyInfo,
  getEnabledProviderIds,
  getProviderStatus,
  isAnalysisQuestion,
  setProviderEnabled,
};
