import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Avatar,
  Button,
  Card,
  Col,
  Divider,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import {
  BulbOutlined,
  CheckCircleOutlined,
  CloudSyncOutlined,
  DatabaseOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  MessageOutlined,
  AudioOutlined,
  DeleteOutlined,
  EditOutlined,
  PauseCircleOutlined,
  PlusCircleOutlined,
  PoweroffOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  SoundOutlined,
  UploadOutlined,
  UserOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import BudgetAiSidebar from "../components/budget-ai/BudgetAiSidebar";
import { useAuth } from "../context/AuthContext";

const { Text, Title, Paragraph } = Typography;
const { TextArea } = Input;

const API_BASE = import.meta.env.VITE_BUDGET_AI_API_URL ?? "http://localhost:3010";

const analysisPromptOptions = [
  "ช่วยคิดวิเคราะห์",
  "ช่วยคิดเชิงลึก",
  "วิเคราะห์",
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
].map((value) => ({ label: value, value }));

const defaultAnalysisPrompt = "ช่วยคิดวิเคราะห์";
const analysisPromptValues = analysisPromptOptions.map((item) => item.value);

const quickPrompts = [
  "สรุปข้อมูลด้านงบประมาณจากเอกสารที่มีอยู่",
  "ช่วยอธิบายข้อมูลหรือเนื้อหาที่ซับซ้อนในเอกสาร",
  "มีเอกสารหรือรายการใดที่เกี่ยวข้องกับคำถามนี้บ้าง",
];

const starterMessages = [
  {
    id: "welcome",
    role: "assistant",
    content:
      "สวัสดีครับ ผมเป็นผู้ช่วย AI ด้านปลัดบัญชีและงบประมาณ สามารถตอบคำถามจากเอกสารใน budget-ai/upload และเลือกช่องทาง LLM ได้ทั้ง ChatGPT หรือ ThaiLLM",
    meta: "พร้อมรับคำถาม",
  },
];

const staticProviderOptions = [
  { label: "AUTO", value: "auto" },
  { label: "OPENAI", value: "openai" },
  { label: "THAILLM", value: "thaillm" },
  { label: "ANTHROPIC", value: "anthropic" },
];

const providerDisplayNames = {
  openai: "OPENAI",
  thaillm: "THAILLM",
  anthropic: "ANTHROPIC",
};

function providerStateText(provider) {
  if (!provider.enabled) return "OFF";
  return provider.ready ? "ON" : "NO KEY";
}

function applyAnalysisPromptPrefix(currentQuestion, nextPrompt) {
  const text = String(currentQuestion || "").trimStart();
  const previousPrompt = analysisPromptValues.find(
    (prompt) => text === prompt || text.startsWith(`${prompt} `) || text.startsWith(`${prompt}\n`)
  );
  const withoutPrevious = previousPrompt ? text.slice(previousPrompt.length).trimStart() : text;
  return [nextPrompt, withoutPrevious].filter(Boolean).join(" ");
}

function buildAiUser(user) {
  const id = user?.authz?.personId || user?.personId || user?.id || user?.username || user?.email || "";
  return {
    id: String(id || "").trim(),
    username: user?.authz?.username || user?.username || "",
    fullName: user?.authz?.fullName || user?.fullName || user?.biogName || "",
    unitGroupCode: user?.authz?.unitGroupCode || user?.unitGroupCode || "",
    role: user?.authz?.role || user?.role || "",
  };
}

function historyToMessages(turns = []) {
  if (!turns.length) return starterMessages;

  const restored = turns.flatMap((turn) => [
    {
      id: `${turn.id}_u`,
      role: "user",
      content: turn.question,
      meta: turn.createdAt ? new Date(turn.createdAt).toLocaleString("th-TH") : "",
    },
    {
      id: `${turn.id}_a`,
      role: "assistant",
      content: turn.answer,
      question: turn.question,
      visualization: turn.visualization || null,
      image: turn.image || null,
      diagram: turn.diagram || null,
      sources: turn.sources || [],
      meta: turn.model ? `ตอบโดย ${turn.providerLabel || turn.provider}: ${turn.model}` : "",
    },
  ]);

  return [starterMessages[0], ...restored];
}

function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function sourceLabel(source) {
  if (source.sourceType === "external") {
    return source.title || source.url || `External #${source.index}`;
  }
  return `${source.relativePath} #${source.index}`;
}

function cleanTextForSpeech(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_#>`~|]+/g, " ")
    .replace(/\[[^\]]+\]\([^)]+\)/g, " ")
    .replace(/\b(memory|image error|diagram error|openai|thaillm|anthropic|llm)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickThaiVoice() {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((voice) => String(voice.lang || "").toLowerCase() === "th-th") ||
    voices.find((voice) => String(voice.lang || "").toLowerCase().startsWith("th")) ||
    voices.find((voice) => /thai|thailand|ไทย/i.test(`${voice.name} ${voice.lang}`)) ||
    null
  );
}

function shortTopic(value, maxLength = 72) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}

function formatCompactNumber(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return "-";
  return new Intl.NumberFormat("th-TH", {
    notation: Math.abs(number) >= 100000 ? "compact" : "standard",
    maximumFractionDigits: 2,
  }).format(number);
}

function cleanMetricLabel(value) {
  return String(value || "")
    .replace(/^[\s*•\-–—]+/, "")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/\*\*/g, "")
    .trim();
}

function extractMetricsFromAnswer(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const metrics = [];

  for (const line of lines) {
    const match = line.match(
      /^(.{1,90}?)(?:[:：=]\s*|\s+)(-?\d[\d,]*(?:\.\d+)?)\s*(ล้านบาท|บาท|คน|นาย|เดือน|รายการ|ฉบับ|%|ร้อยละ)?(?:\s|$)/u
    );
    if (!match) continue;

    const label = cleanMetricLabel(match[1]);
    const number = Number(String(match[2]).replace(/,/g, ""));
    const unit = match[3] || "";
    if (!label || !Number.isFinite(number)) continue;
    if (!unit && number >= 2400 && number <= 2600) continue;

    metrics.push({
      label: shortTopic(label, 34),
      value: number,
      unit,
    });
  }

  return metrics.slice(0, 12);
}

function AnswerGraphic({ text }) {
  const metrics = extractMetricsFromAnswer(text);
  if (!metrics.length) return null;

  const grouped = metrics.reduce((acc, item) => {
    const key = item.unit || "value";
    acc[key] = acc[key] || [];
    acc[key].push(item);
    return acc;
  }, {});
  const chartGroup =
    Object.values(grouped)
      .filter((group) => group.length >= 2)
      .sort((a, b) => b.length - a.length)[0] || [];
  const chartUnit = chartGroup[0]?.unit || "";

  return (
    <div
      style={{
        marginTop: 12,
        padding: 10,
        border: "1px solid #e6f0ff",
        borderRadius: 8,
        background: "#f8fbff",
      }}
    >
      <Text strong style={{ display: "block", marginBottom: 8, fontSize: 13 }}>
        กราฟิกสรุปจากคำตอบ
      </Text>
      <Space wrap size={[6, 6]} style={{ marginBottom: chartGroup.length ? 10 : 0 }}>
        {metrics.slice(0, 4).map((item) => (
          <div
            key={`${item.label}_${item.unit}`}
            style={{
              minWidth: 118,
              padding: "6px 8px",
              border: "1px solid #dbeafe",
              borderRadius: 6,
              background: "#fff",
            }}
          >
            <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
              {item.label}
            </Text>
            <Text strong style={{ fontSize: 14 }}>
              {formatCompactNumber(item.value)} {item.unit}
            </Text>
          </div>
        ))}
      </Space>
      {chartGroup.length ? (
        <div style={{ width: "100%", height: Math.max(150, chartGroup.length * 34) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartGroup} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 12 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tickFormatter={formatCompactNumber} />
              <YAxis dataKey="label" type="category" width={100} tick={{ fontSize: 11 }} />
              <ChartTooltip
                formatter={(value) => [`${formatCompactNumber(value)} ${chartUnit}`, "ค่า"]}
                labelStyle={{ color: "#1f2937" }}
              />
              <Bar dataKey="value" fill="#0f62fe" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </div>
  );
}

function shouldShowDashboard(question) {
  return /(dashboard|แดชบอร์ด|ดาชบอร์ด|สร้างกราฟ|ทำกราฟ|แสดงกราฟ|กราฟ|chart|visualization|visualize|pie|bar|line|แท่ง|วงกลม|เส้น)/i.test(
    String(question || "")
  );
}

const CHART_COLORS = ["#0f62fe", "#52c41a", "#faad14", "#f5222d", "#722ed1", "#13c2c2", "#eb2f96", "#2f54eb"];

function normalizeChartData(data = []) {
  return data
    .map((item, index) => {
      const name = shortTopic(item.name || item.label || `Item ${index + 1}`, 32);
      return {
        name,
        label: name,
        value: Number(item.value),
      };
    })
    .filter((item) => Number.isFinite(item.value))
    .slice(0, 12);
}

function visualizationFromMetrics(metrics) {
  const grouped = metrics.reduce((acc, item) => {
    const key = item.unit || "value";
    acc[key] = acc[key] || [];
    acc[key].push(item);
    return acc;
  }, {});
  const chartGroup =
    Object.values(grouped)
      .filter((group) => group.length >= 2)
      .sort((a, b) => b.length - a.length)[0] || [];

  if (!chartGroup.length) return null;

  return {
    type: "bar",
    title: "Visualization",
    unit: chartGroup[0]?.unit || "",
    data: chartGroup.map((item) => ({
      name: item.label,
      label: item.label,
      value: item.value,
    })),
    metrics,
  };
}

function normalizeVisualization(text, visualization) {
  if (Array.isArray(visualization?.data) && visualization.data.length) {
    const data = normalizeChartData(visualization.data);
    if (data.length) {
      return {
        type: ["bar", "line", "pie"].includes(visualization.type) ? visualization.type : "bar",
        title: visualization.title || "Visualization",
        unit: visualization.unit || "",
        data,
        metrics: data,
      };
    }
  }

  const metrics = extractMetricsFromAnswer(text);
  if (!metrics.length) return null;
  return visualizationFromMetrics(metrics);
}

function AnswerChart({ text, visualization, enabled }) {
  if (!enabled) return null;

  const visual = normalizeVisualization(text, visualization);
  if (!visual?.data?.length) return null;

  const chartUnit = visual.unit || "";
  const metricCards = (visual.metrics || visual.data).slice(0, 4);
  const chartHeight =
    visual.type === "pie" ? 230 : visual.type === "line" ? 220 : Math.max(160, visual.data.length * 34);

  return (
    <div
      style={{
        marginTop: 12,
        padding: 10,
        border: "1px solid #e6f0ff",
        borderRadius: 8,
        background: "#f8fbff",
      }}
    >
      <Text strong style={{ display: "block", marginBottom: 8, fontSize: 13 }}>
        {visual.title}
      </Text>
      <Space wrap size={[6, 6]} style={{ marginBottom: 10 }}>
        {metricCards.map((item) => (
          <div
            key={`${item.label || item.name}_${item.value}`}
            style={{
              minWidth: 118,
              padding: "6px 8px",
              border: "1px solid #dbeafe",
              borderRadius: 6,
              background: "#fff",
            }}
          >
            <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
              {item.label || item.name}
            </Text>
            <Text strong style={{ fontSize: 14 }}>
              {formatCompactNumber(item.value)} {item.unit || chartUnit}
            </Text>
          </div>
        ))}
      </Space>
      <div style={{ width: "100%", height: chartHeight }}>
        {visual.type === "pie" ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 4, right: 12, bottom: 4, left: 12 }}>
              <Pie data={visual.data} dataKey="value" nameKey="name" outerRadius={76} label>
                {visual.data.map((entry, index) => (
                  <Cell key={`${entry.name}_${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <ChartTooltip
                formatter={(value) => [`${formatCompactNumber(value)} ${chartUnit}`, "Value"]}
                labelStyle={{ color: "#1f2937" }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        ) : visual.type === "line" ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={visual.data} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-12} textAnchor="end" height={54} />
              <YAxis tickFormatter={formatCompactNumber} tick={{ fontSize: 11 }} />
              <ChartTooltip
                formatter={(value) => [`${formatCompactNumber(value)} ${chartUnit}`, "Value"]}
                labelStyle={{ color: "#1f2937" }}
              />
              <Line type="monotone" dataKey="value" stroke="#0f62fe" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={visual.data} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 12 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tickFormatter={formatCompactNumber} />
              <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 11 }} />
              <ChartTooltip
                formatter={(value) => [`${formatCompactNumber(value)} ${chartUnit}`, "Value"]}
                labelStyle={{ color: "#1f2937" }}
              />
              <Bar dataKey="value" fill="#0f62fe" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function shouldGenerateDiagram(question) {
  return /(diagram|flow|mind map|mindmap|แผนภาพ|ผัง|ผังงาน|โฟลว์|มายด์แมป|แผนผังความคิด|ขั้นตอน)/i.test(
    String(question || "")
  );
}

function AnswerDiagram({ diagram, loading }) {
  const [svg, setSvg] = useState("");
  const [renderError, setRenderError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const code = String(diagram?.code || "").trim();

    if (!code) {
      setSvg("");
      setRenderError("");
      return () => {
        cancelled = true;
      };
    }

    const renderDiagram = async () => {
      try {
        const mermaidModule = await import("mermaid");
        const mermaid = mermaidModule.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "default",
        });
        const id = `budget_ai_diagram_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const result = await mermaid.render(id, code);
        if (!cancelled) {
          setSvg(result.svg);
          setRenderError("");
        }
      } catch (err) {
        if (!cancelled) {
          setSvg("");
          setRenderError(err.message || "Cannot render diagram");
        }
      }
    };

    renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [diagram?.code]);

  if (loading) {
    return (
      <div
        style={{
          marginTop: 12,
          padding: 10,
          border: "1px solid #e6f0ff",
          borderRadius: 8,
          background: "#f8fbff",
        }}
      >
        <Spin size="small" /> <Text type="secondary">Generating diagram...</Text>
      </div>
    );
  }

  if (!diagram?.code && !renderError) return null;

  return (
    <div
      style={{
        marginTop: 12,
        padding: 10,
        border: "1px solid #e6f0ff",
        borderRadius: 8,
        background: "#fff",
        overflowX: "auto",
      }}
    >
      <Text strong style={{ display: "block", marginBottom: 8, fontSize: 13 }}>
        {diagram?.title || "Diagram"}
      </Text>
      {renderError ? (
        <Text type="danger" style={{ fontSize: 12 }}>
          {renderError}
        </Text>
      ) : (
        <div
          style={{ minWidth: 280 }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </div>
  );
}

function shouldGenerateAnswerImage(question, answer) {
  const text = `${question || ""} ${answer || ""}`.toLowerCase();
  return /(image|infographic|graphic|รูป|รูปภาพ|อินโฟกราฟิก|กราฟิก)/i.test(text);
}

function inferImageKind(question) {
  const text = String(question || "").toLowerCase();
  if (/flow|โฟลว์|ผังงาน|ขั้นตอน/.test(text)) return "flow diagram";
  if (/mind map|mindmap|มายด์แมป|แผนผังความคิด/.test(text)) return "mind map";
  if (/diagram|แผนภาพ|ผัง/.test(text)) return "diagram";
  return "infographic";
}

function AnswerImage({ image, loading }) {
  if (loading) {
    return (
      <div
        style={{
          marginTop: 12,
          padding: 10,
          border: "1px solid #e6f0ff",
          borderRadius: 8,
          background: "#f8fbff",
        }}
      >
        <Spin size="small" /> <Text type="secondary">Generating image...</Text>
      </div>
    );
  }

  if (!image?.url) return null;

  return (
    <div style={{ marginTop: 12 }}>
      <img
        src={image.url}
        alt={image.prompt || "AI generated visual"}
        style={{
          display: "block",
          width: "100%",
          maxWidth: 520,
          borderRadius: 8,
          border: "1px solid #e7eaf0",
          background: "#fff",
        }}
      />
      {image.model ? (
        <Text type="secondary" style={{ display: "block", marginTop: 4, fontSize: 11 }}>
          Image: {image.model}
        </Text>
      ) : null}
    </div>
  );
}

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `เรียก API ไม่สำเร็จ (${response.status})`);
  }
  return data;
}

function ChatBubble({ message: chatMessage, onSpeak, isSpeaking, speechSupported, isSpeechLoading, openAiTtsEnabled }) {
  const isUser = chatMessage.role === "user";

  return (
    <div
      style={{
        display: "flex",
        justifyContent: isUser ? "flex-end" : "flex-start",
        gap: 10,
      }}
    >
      {!isUser ? (
        <Avatar
          icon={<RobotOutlined />}
          style={{ background: "#eef4ff", color: "#1554ad", flex: "0 0 auto" }}
        />
      ) : null}

      <div
        style={{
          maxWidth: "82%",
          border: isUser ? "1px solid #0f62fe" : "1px solid #e7eaf0",
          background: isUser ? "#0f62fe" : "#fff",
          color: isUser ? "#fff" : "#1f2937",
          borderRadius: 8,
          padding: "10px 12px",
          boxShadow: isUser ? "none" : "0 4px 14px rgba(20, 35, 60, 0.06)",
        }}
      >
        <Paragraph
          style={{
            margin: 0,
            color: isUser ? "#fff" : "#1f2937",
            whiteSpace: "pre-wrap",
          }}
        >
          {chatMessage.content}
        </Paragraph>
        {!isUser && speechSupported ? (
          <Space size={6} style={{ marginTop: 8 }}>
            <Tooltip title={isSpeaking ? "Stop reading" : "Read answer"}>
              <Button
                size="small"
                icon={isSpeaking ? <PauseCircleOutlined /> : <SoundOutlined />}
                loading={isSpeechLoading}
                onClick={() => onSpeak?.(chatMessage)}
                style={{ height: 28, paddingInline: 8, fontSize: 12 }}
              >
                {isSpeaking ? "หยุด" : openAiTtsEnabled ? "เสียง OpenAI" : "ฟัง"}
              </Button>
            </Tooltip>
          </Space>
        ) : null}
        {!isUser && chatMessage.ttsAudioUrl ? (
          <audio
            controls
            src={chatMessage.ttsAudioUrl}
            style={{
              display: "block",
              width: "100%",
              marginTop: 8,
            }}
          />
        ) : null}
        {!isUser ? (
          <AnswerChart
            text={chatMessage.content}
            visualization={chatMessage.visualization}
            enabled={shouldShowDashboard(chatMessage.question)}
          />
        ) : null}
        {!isUser ? <AnswerDiagram diagram={chatMessage.diagram} loading={chatMessage.diagramLoading} /> : null}
        {!isUser ? <AnswerImage image={chatMessage.image} loading={chatMessage.imageLoading} /> : null}
        {chatMessage.sources?.length ? (
          <Space wrap size={[6, 6]} style={{ marginTop: 10 }}>
            {chatMessage.sources.slice(0, 5).map((source) => (
              <Tooltip key={source.id} title={source.url || source.excerpt}>
                <Tag
                  color={source.sourceType === "external" ? "green" : "blue"}
                  style={{ marginInlineEnd: 0 }}
                >
                  {source.url ? (
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {sourceLabel(source)}
                    </a>
                  ) : (
                    sourceLabel(source)
                  )}
                </Tag>
              </Tooltip>
            ))}
          </Space>
        ) : null}
        {chatMessage.meta ? (
          <Text
            style={{
              display: "block",
              marginTop: 6,
              fontSize: 12,
              color: isUser ? "rgba(255,255,255,0.72)" : "#8c8c8c",
            }}
          >
            {chatMessage.meta}
          </Text>
        ) : null}
      </div>

      {isUser ? (
        <Avatar
          icon={<UserOutlined />}
          style={{ background: "#f0f5ff", color: "#0f62fe", flex: "0 0 auto" }}
        />
      ) : null}
    </div>
  );
}

export default function BudgetAiDataPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState(starterMessages);
  const [chatHistory, setChatHistory] = useState([]);
  const [activeHistoryId, setActiveHistoryId] = useState("");
  const [editingHistory, setEditingHistory] = useState(null);
  const [editingQuestion, setEditingQuestion] = useState("");
  const [savingHistory, setSavingHistory] = useState(false);
  const [deletingHistoryId, setDeletingHistoryId] = useState("");
  const [question, setQuestion] = useState(defaultAnalysisPrompt);
  const [analysisPrompt, setAnalysisPrompt] = useState(defaultAnalysisPrompt);
  const [mode, setMode] = useState("ถามตอบ");
  const [folder, setFolder] = useState("all");
  const [uploadFolder, setUploadFolder] = useState("general");
  const [provider, setProvider] = useState("auto");
  const [status, setStatus] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [uploadingDocuments, setUploadingDocuments] = useState(false);
  const [togglingProvider, setTogglingProvider] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState("");
  const [openAiTtsEnabled, setOpenAiTtsEnabled] = useState(false);
  const [externalSearchEnabled, setExternalSearchEnabled] = useState(false);
  const [ttsLoadingId, setTtsLoadingId] = useState("");
  const chatEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const ttsAudioRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceBaseQuestionRef = useRef("");

  const folderOptions = useMemo(() => {
    const folders = status?.folders || [];
    return [
      { label: "ทุกหมวดงาน", value: "all" },
      ...folders.map((name) => ({ label: name, value: name })),
    ];
  }, [status]);

  const providerOptions = useMemo(() => {
    const providerMap = new Map((status?.providers || []).map((item) => [item.id, item]));
    return staticProviderOptions.map((item) => {
      if (item.value === "auto") return item;
      const providerStatus = providerMap.get(item.value);
      const statusText = !providerStatus?.enabled
        ? "OFF"
        : providerStatus?.ready
          ? "READY"
          : "NO KEY";
      return {
        ...item,
        disabled: providerStatus ? !providerStatus.enabled : false,
        label: `${item.label} ${statusText}`,
      };
    });
  }, [status]);

  const readyProviders = (status?.providers || []).filter((item) => item.ready);
  const externalSearchReady = Boolean(status?.externalSearch?.enabled && status?.externalSearch?.ready);
  const aiUser = useMemo(() => buildAiUser(user), [user]);
  const aiUserKey = aiUser.id || aiUser.username || "";
  const aiUserReady = Boolean(aiUserKey);
  const canSend = question.trim().length > 0 && !sending && aiUserReady;
  const visibleDocuments = useMemo(() => {
    const documents = status?.documents || [];
    if (folder === "all") return documents;
    return documents.filter((doc) => doc.folder === folder);
  }, [folder, status]);
  const activeHistoryTurn = useMemo(
    () => chatHistory.find((turn) => turn.id === activeHistoryId) || null,
    [activeHistoryId, chatHistory]
  );

  const loadStatus = async () => {
    setLoadingStatus(true);
    setError("");
    try {
      const data = await requestJson("/api/budget-ai/status");
      setStatus(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingStatus(false);
    }
  };

  const loadHistory = async ({ restoreMessages = false } = {}) => {
    if (!aiUserReady) {
      setChatHistory([]);
      setActiveHistoryId("");
      setMessages(starterMessages);
      return;
    }

    try {
      const data = await requestJson("/api/budget-ai/history", {
        method: "POST",
        body: JSON.stringify({ user: aiUser, limit: 12 }),
      });
      const turns = data.turns || [];
      setChatHistory(turns);
      if (restoreMessages) {
        setMessages(historyToMessages(turns));
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const reloadDocuments = async () => {
    setLoadingStatus(true);
    setError("");
    try {
      const data = await requestJson("/api/budget-ai/reload", { method: "POST" });
      setStatus((prev) => ({
        ...(prev || {}),
        ...data,
        documents: prev?.documents || [],
      }));
      await loadStatus();
      message.success("โหลดเอกสาร AI ใหม่แล้ว");
    } catch (err) {
      setError(err.message);
      message.error(err.message);
    } finally {
      setLoadingStatus(false);
    }
  };

  const uploadDocuments = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length || uploadingDocuments) return;

    const targetUploadFolder = uploadFolder.trim() || (folder && folder !== "all" ? folder : "general");
    const selectedFolderAfterUpload = targetUploadFolder.split(/[\\/]+/).filter(Boolean)[0] || "general";
    setUploadingDocuments(true);
    setError("");

    try {
      let latestStatus = null;
      for (const file of files) {
        const response = await fetch(`${API_BASE}/api/budget-ai/upload`, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-File-Name": encodeURIComponent(file.name),
            "X-Folder": encodeURIComponent(targetUploadFolder),
          },
          body: file,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || `Upload failed (${response.status})`);
        }
        latestStatus = data;
      }

      if (latestStatus) {
        setStatus((prev) => ({
          ...(prev || {}),
          ...latestStatus,
        }));
      }

      if (folder === "all") {
        setFolder(selectedFolderAfterUpload);
      }

      message.success(`Uploaded ${files.length} file${files.length > 1 ? "s" : ""}`);
    } catch (err) {
      setError(err.message);
      message.error(err.message);
    } finally {
      setUploadingDocuments(false);
    }
  };

  const toggleProvider = async (providerId, enabled) => {
    setTogglingProvider(providerId);
    setError("");
    try {
      const data = await requestJson(`/api/budget-ai/providers/${providerId}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      });
      setStatus((prev) => ({
        ...(prev || {}),
        providers: data.providers || prev?.providers || [],
      }));
      if (!enabled && provider === providerId) {
        setProvider("auto");
      }
      if (enabled) {
        setProvider(providerId);
      }
      message.success(enabled ? "เปิดใช้งาน LLM แล้ว" : "ปิดใช้งาน LLM แล้ว");
    } catch (err) {
      setError(err.message);
      message.error(err.message);
    } finally {
      setTogglingProvider("");
    }
  };

  const startNewQuestion = () => {
    stopAnswerSpeech();
    setActiveHistoryId("");
    setAnalysisPrompt(defaultAnalysisPrompt);
    setQuestion(defaultAnalysisPrompt);
    setError("");
    setMessages(starterMessages);
  };

  const handleSend = async () => {
    const text = question.trim();
    if (!text || sending) return;

    if (!aiUserReady) {
      message.warning("กรุณาเข้าสู่ระบบก่อนถามคำถาม");
      return;
    }

    const userMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
      meta: folder === "all" ? "ถามจากทุกหมวดงาน" : `ถามจากหมวด ${folder}`,
    };

    setMessages((prev) => [...prev, userMessage]);
    setQuestion(defaultAnalysisPrompt);
    setSending(true);
    setError("");

    try {
      const data = await requestJson("/api/budget-ai/chat", {
        method: "POST",
        body: JSON.stringify({
          question: text,
          mode,
          folder,
          provider,
          user: aiUser,
          externalSearch: externalSearchEnabled,
        }),
      });
      const assistantId = `a_${Date.now()}`;
      const wantsDiagram = shouldGenerateDiagram(text);
      const wantsImage = shouldGenerateAnswerImage(text, data.answer);

      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          content: data.answer,
          question: text,
          visualization: data.visualization || null,
          diagram: data.diagram || null,
          diagramLoading: wantsDiagram && !data.diagram,
          image: null,
          imageLoading: wantsImage,
          sources: data.sources || [],
          meta: data.model
            ? `ตอบโดย ${data.providerLabel || data.provider}: ${data.model} • memory ${data.memoryCount || 0}${
                data.externalSearch?.used ? ` • web ${data.externalSearch.resultCount}` : ""
              }`
            : `ยังไม่ได้เชื่อม ${data.providerLabel || "LLM"}`,
        },
      ]);

      if (wantsDiagram && !data.diagram) {
        try {
          const diagramData = await requestJson("/api/budget-ai/diagram", {
            method: "POST",
            body: JSON.stringify({
              question: text,
              answer: data.answer,
              turnId: data.savedTurnId,
              user: aiUser,
            }),
          });

          setMessages((prev) =>
            prev.map((item) =>
              item.id === assistantId
                ? { ...item, diagram: diagramData.diagram || null, diagramLoading: false }
                : item
            )
          );
        } catch (diagramError) {
          setMessages((prev) =>
            prev.map((item) =>
              item.id === assistantId
                ? {
                    ...item,
                    diagramLoading: false,
                    meta: `${item.meta || ""} • diagram error: ${diagramError.message}`,
                  }
                : item
            )
          );
        }
      }

      if (wantsImage) {
        try {
          const imageData = await requestJson("/api/budget-ai/image", {
            method: "POST",
            body: JSON.stringify({
              question: text,
              answer: data.answer,
              kind: inferImageKind(text),
              turnId: data.savedTurnId,
              user: aiUser,
            }),
          });

          setMessages((prev) =>
            prev.map((item) =>
              item.id === assistantId
                ? { ...item, image: imageData.image || null, imageLoading: false }
                : item
            )
          );
        } catch (imageError) {
          setMessages((prev) =>
            prev.map((item) =>
              item.id === assistantId
                ? {
                    ...item,
                    imageLoading: false,
                    meta: `${item.meta || ""} • image error: ${imageError.message}`,
                  }
                : item
            )
          );
        }
      }

      loadHistory();
    } catch (err) {
      setError(err.message);
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "assistant",
          content: `ขออภัยครับ เรียก Budget AI service ไม่สำเร็จ: ${err.message}`,
          meta: "ตรวจสอบว่า budget-ai service เปิดอยู่หรือไม่",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const openHistoryTurn = (turn) => {
    if (!turn) return;

    setActiveHistoryId(turn.id);
    setFolder(turn.folder || "all");
    setMode(turn.mode || "ถามตอบ");
    if (turn.provider) setProvider(turn.provider);
    setQuestion(defaultAnalysisPrompt);
    setMessages(historyToMessages([turn]));
  };

  const startEditHistoryTurn = (turn) => {
    if (!turn) return;
    setEditingHistory(turn);
    setEditingQuestion(turn.question || "");
  };

  const saveHistoryQuestion = async () => {
    const nextQuestion = editingQuestion.trim();
    if (!editingHistory || !nextQuestion) {
      message.warning("กรุณาระบุคำถาม");
      return;
    }

    setSavingHistory(true);
    try {
      const data = await requestJson(`/api/budget-ai/history/${editingHistory.id}`, {
        method: "PATCH",
        body: JSON.stringify({ user: aiUser, question: nextQuestion }),
      });
      const updatedTurn = data.turn || { ...editingHistory, question: nextQuestion };
      setChatHistory((prev) => prev.map((item) => (item.id === updatedTurn.id ? updatedTurn : item)));
      if (activeHistoryId === updatedTurn.id) {
        setMessages(historyToMessages([updatedTurn]));
      }
      setEditingHistory(null);
      setEditingQuestion("");
      message.success("บันทึกคำถามแล้ว");
    } catch (err) {
      message.error(err.message);
    } finally {
      setSavingHistory(false);
    }
  };

  const deleteHistoryTurn = async (turn) => {
    if (!turn) return;

    setDeletingHistoryId(turn.id);
    try {
      await requestJson("/api/budget-ai/history/delete", {
        method: "POST",
        body: JSON.stringify({ user: aiUser, turnId: turn.id }),
      });
      setChatHistory((prev) => prev.filter((item) => item.id !== turn.id));
      if (activeHistoryId === turn.id) {
        setActiveHistoryId("");
        setMessages(starterMessages);
      }
      await loadHistory();
      message.success("ลบประวัติแล้ว");
    } catch (err) {
      message.error(err.message);
    } finally {
      setDeletingHistoryId("");
    }
  };

  const toggleVoiceInput = () => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      message.warning("เบราว์เซอร์นี้ยังไม่รองรับการถามด้วยเสียง");
      return;
    }

    if (listening) {
      recognition.stop();
      return;
    }

    try {
      voiceBaseQuestionRef.current = question.trim();
      recognition.start();
    } catch {
      message.warning("ยังเริ่มรับเสียงไม่ได้ ลองกดไมค์อีกครั้ง");
    }
  };

  const stopAnswerSpeech = () => {
    window.speechSynthesis?.cancel();
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
    }
    setSpeakingMessageId("");
    setTtsLoadingId("");
  };

  const speakWithBrowserText = (chatMessage, speechText) => {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return false;

    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = "th-TH";
    utterance.rate = 0.95;
    utterance.pitch = 1;

    const thaiVoice = pickThaiVoice();
    if (thaiVoice) {
      utterance.voice = thaiVoice;
      utterance.lang = thaiVoice.lang || "th-TH";
    } else {
      message.warning("เบราว์เซอร์นี้ยังไม่พบเสียงภาษาไทย อาจอ่านภาษาไทยไม่ชัด");
    }

    utterance.onend = () => setSpeakingMessageId("");
    utterance.onerror = () => setSpeakingMessageId("");
    setSpeakingMessageId(chatMessage.id);
    window.speechSynthesis.speak(utterance);
    return true;
  };

  const toggleAnswerSpeech = async (chatMessage) => {
    if (!chatMessage?.content) return;

    if (speakingMessageId === chatMessage.id) {
      stopAnswerSpeech();
      return;
    }

    stopAnswerSpeech();
    const speechText = cleanTextForSpeech(chatMessage.content);
    if (!speechText) return;

    if (openAiTtsEnabled) {
      if (!status?.hasOpenAiKey) {
        message.warning("ยังไม่ได้ตั้งค่า OPENAI_API_KEY สำหรับ OpenAI TTS");
        return;
      }

      setTtsLoadingId(chatMessage.id);
      try {
        const data = await requestJson("/api/budget-ai/tts", {
          method: "POST",
          body: JSON.stringify({ text: speechText }),
        });
        const audioUrl = data.audio?.audioUrl;
        if (!audioUrl) throw new Error("OpenAI TTS did not return audio");

        setMessages((prev) =>
          prev.map((item) =>
            item.id === chatMessage.id
              ? { ...item, ttsAudioUrl: audioUrl }
              : item
          )
        );

        const audio = new Audio(audioUrl);
        ttsAudioRef.current = audio;
        audio.onended = () => setSpeakingMessageId("");
        audio.onerror = () => {
          setSpeakingMessageId("");
          message.error("เล่นเสียง OpenAI TTS ไม่สำเร็จ");
        };
        setSpeakingMessageId(chatMessage.id);
        await audio.play().catch(() => {
          message.info("สร้างเสียงแล้ว กดปุ่ม play ในแถบเสียงใต้คำตอบเพื่อฟัง");
        });
      } catch (err) {
        setSpeakingMessageId("");
        const isQuotaError = /quota|billing|429/i.test(err.message || "");
        message.warning(
          isQuotaError
            ? "OpenAI TTS ใช้ไม่ได้เพราะ quota หรือ billing ไม่พอ จะใช้เสียงจากเบราว์เซอร์แทน"
            : `OpenAI TTS ใช้ไม่ได้: ${err.message} จะใช้เสียงจากเบราว์เซอร์แทน`
        );
        speakWithBrowserText(chatMessage, speechText);
      } finally {
        setTtsLoadingId("");
      }
      return;
    }

    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return;

    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = "th-TH";
    utterance.rate = 0.95;
    utterance.pitch = 1;

    const thaiVoice = pickThaiVoice();
    if (thaiVoice) {
      utterance.voice = thaiVoice;
      utterance.lang = thaiVoice.lang || "th-TH";
    } else {
      message.warning("เบราว์เซอร์นี้ยังไม่พบเสียงภาษาไทย อาจอ่านภาษาไทยไม่ชัด");
    }

    utterance.onend = () => setSpeakingMessageId("");
    utterance.onerror = () => setSpeakingMessageId("");
    setSpeakingMessageId(chatMessage.id);
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    loadStatus();
  }, []);

  useEffect(() => {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return undefined;

    setSpeechSupported(true);
    const refreshVoices = () => {
      window.speechSynthesis.getVoices();
    };

    refreshVoices();
    window.speechSynthesis.onvoiceschanged = refreshVoices;

    return () => {
      window.speechSynthesis.cancel();
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
      }
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return undefined;

    const recognition = new SpeechRecognition();
    recognition.lang = "th-TH";
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setListening(true);
      message.info("กำลังฟังคำถาม...");
    };

    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript;
      }
      const spokenText = transcript.trim();
      const baseText = voiceBaseQuestionRef.current;
      setQuestion([baseText, spokenText].filter(Boolean).join(" "));
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        message.warning("ต้องอนุญาตใช้ไมโครโฟนก่อนถามด้วยเสียง");
      } else {
        message.warning("รับเสียงไม่สำเร็จ ลองพูดใหม่อีกครั้ง");
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setVoiceSupported(true);

    return () => {
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        // SpeechRecognition may already be stopped during unmount.
      }
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (provider === "auto" || !status?.providers?.length) return;

    const selectedProvider = status.providers.find((item) => item.id === provider);
    if (selectedProvider && !selectedProvider.enabled) {
      setProvider("auto");
    }
  }, [provider, status]);

  useEffect(() => {
    if (!externalSearchReady && externalSearchEnabled) {
      setExternalSearchEnabled(false);
    }
  }, [externalSearchEnabled, externalSearchReady]);

  useEffect(() => {
    if (folder && folder !== "all") {
      setUploadFolder(folder);
    }
  }, [folder]);

  useEffect(() => {
    setMessages(starterMessages);
    setChatHistory([]);
    setActiveHistoryId("");
    loadHistory();
  }, [aiUserKey]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  return (
    <div style={{ minHeight: "calc(100vh - 132px)" }}>
      <style>
        {`
          .ai-chat-input textarea {
            resize: none;
          }

          .ai-sidebar-card .ant-card-body {
            padding: 14px;
          }

          .ai-provider-buttons .ant-btn-icon {
            margin-inline-end: 4px;
          }

          @media (max-width: 991px) {
            .ai-page-shell {
              height: auto !important;
            }
          }
        `}
      </style>

      <Row gutter={[16, 16]} className="ai-page-shell" style={{ minHeight: 720 }}>
        <Col xs={24} lg={17} xl={18}>
          <Card
            bordered
            styles={{ body: { padding: 0, height: "100%" } }}
            style={{ height: "100%", borderRadius: 8 }}
          >
            <div
              style={{
                padding: "18px 20px",
                borderBottom: "1px solid #edf0f5",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <Space align="start">
                <Avatar size={44} icon={<RobotOutlined />} style={{ background: "#0f62fe" }} />
                <div>
                  <Title level={4} style={{ margin: 0 }}>
                    AI ด้านปลัดบัญชีและงบประมาณ
                  </Title>
                  <Text type="secondary">
                    ถามตอบ วิเคราะห์ และร่างคำอธิบายจากเอกสารใน budget-ai/upload ผ่าน ChatGPT หรือ ThaiLLM
                  </Text>
                </div>
              </Space>

              <Space wrap style={{ justifyContent: "flex-end" }}>
                <Segmented
                  value={mode}
                  onChange={setMode}
                  options={["ถามตอบ", "วิเคราะห์", "ร่างรายงาน"]}
                />
                <Select
                  value={folder}
                  onChange={setFolder}
                  options={folderOptions}
                  style={{ minWidth: 150 }}
                  suffixIcon={<FolderOpenOutlined />}
                />
                <Tooltip title="เปิดเสียง OpenAI TTS เฉพาะเมื่อต้องการ เพราะมีค่าใช้จ่าย">
                  <Switch
                    checked={openAiTtsEnabled}
                    checkedChildren="TTS ON"
                    unCheckedChildren="TTS OFF"
                    onChange={(checked) => {
                      stopAnswerSpeech();
                      setOpenAiTtsEnabled(checked);
                      if (checked && !status?.hasOpenAiKey) {
                        message.warning("ยังไม่ได้ตั้งค่า OPENAI_API_KEY สำหรับ OpenAI TTS");
                      }
                    }}
                  />
                </Tooltip>
                <Tooltip
                  title={
                    externalSearchReady
                      ? "ค้นข้อมูลจากเว็บภายนอกเพิ่มเติม ควรหลีกเลี่ยงคำถามที่มีข้อมูลลับ"
                      : "ยังไม่ได้เปิด EXTERNAL_SEARCH_ENABLED หรือยังไม่ได้ตั้งค่า BRAVE_SEARCH_API_KEY"
                  }
                >
                  <Switch
                    checked={externalSearchEnabled}
                    checkedChildren="WEB ON"
                    unCheckedChildren="WEB OFF"
                    disabled={!externalSearchReady}
                    onChange={(checked) => {
                      if (checked && !externalSearchReady) {
                        message.warning("ยังไม่ได้ตั้งค่าการค้นข้อมูลภายนอกใน budget-ai");
                        return;
                      }
                      setExternalSearchEnabled(checked);
                    }}
                  />
                </Tooltip>
                <Select
                  value={provider}
                  onChange={setProvider}
                  options={providerOptions}
                  style={{ minWidth: 230 }}
                />
              </Space>
            </div>

            {error ? (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined />}
                message={error}
                style={{ borderRadius: 0 }}
              />
            ) : null}

            <div
              style={{
                padding: 20,
                minHeight: 470,
                maxHeight: "calc(100vh - 360px)",
                overflowY: "auto",
                background: "#f7f9fc",
              }}
            >
              {messages.length ? (
                <Space direction="vertical" size={14} style={{ width: "100%" }}>
                    {messages.map((item) => (
                      <ChatBubble
                        key={item.id}
                        message={item}
                        onSpeak={toggleAnswerSpeech}
                        isSpeaking={speakingMessageId === item.id}
                        speechSupported={speechSupported || openAiTtsEnabled}
                        isSpeechLoading={ttsLoadingId === item.id}
                        openAiTtsEnabled={openAiTtsEnabled}
                      />
                    ))}
                  {sending ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <Avatar icon={<RobotOutlined />} style={{ background: "#eef4ff", color: "#1554ad" }} />
                      <Card size="small" style={{ borderRadius: 8 }}>
                        <Space>
                          <Spin size="small" />
                          <Text type="secondary">กำลังค้นเอกสารและถาม LLM...</Text>
                        </Space>
                      </Card>
                    </div>
                  ) : null}
                  <div ref={chatEndRef} />
                </Space>
              ) : (
                <Empty description="ยังไม่มีบทสนทนา" />
              )}
            </div>

            <div style={{ padding: 16, borderTop: "1px solid #edf0f5" }}>
              <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
                <TextArea
                  className="ai-chat-input"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onPressEnter={(event) => {
                    if (!event.shiftKey) {
                      event.preventDefault();
                      handleSend();
                    }
                  }}
                  rows={4}
                  placeholder="พิมพ์คำถาม"
                />
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <Tooltip title="ถามคำถามใหม่">
                    <Button
                      icon={<PlusCircleOutlined />}
                      onClick={startNewQuestion}
                      disabled={sending}
                      style={{ height: 48, minWidth: 48 }}
                      aria-label="ถามคำถามใหม่"
                    />
                  </Tooltip>
                  <Tooltip
                    title={
                      voiceSupported
                        ? listening
                          ? "หยุดรับเสียง"
                          : "ถามด้วยเสียง"
                        : "เบราว์เซอร์นี้ยังไม่รองรับการถามด้วยเสียง"
                    }
                  >
                    <Button
                      danger={listening}
                      icon={<AudioOutlined />}
                      onClick={toggleVoiceInput}
                      disabled={!voiceSupported || sending}
                      style={{ height: 40, minWidth: 40 }}
                      aria-label={listening ? "หยุดรับเสียง" : "ถามด้วยเสียง"}
                    />
                  </Tooltip>
                </div>
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  onClick={handleSend}
                  loading={sending}
                  disabled={!canSend}
                  style={{ height: 48, minWidth: 104 }}
                >
                  ส่งคำถาม
                </Button>
              </div>

              <Space wrap style={{ marginTop: 10 }}>
                <Select
                  size="small"
                  value={analysisPrompt}
                  options={analysisPromptOptions}
                  onChange={(value) => {
                    setAnalysisPrompt(value);
                    setQuestion((prev) => applyAnalysisPromptPrefix(prev, value));
                  }}
                  style={{ minWidth: 150 }}
                />
                {quickPrompts.map((prompt) => (
                  <Button
                    key={prompt}
                    size="small"
                    icon={<BulbOutlined />}
                    onClick={() => setQuestion(applyAnalysisPromptPrefix(prompt, analysisPrompt))}
                  >
                    {prompt}
                  </Button>
                ))}
              </Space>

              <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
                Enter เพื่อส่งคำถาม, Shift + Enter เพื่อขึ้นบรรทัดใหม่
              </Text>

              <div style={{ marginTop: 12, borderTop: "1px solid #edf0f5", paddingTop: 10 }}>
                <Space align="center" style={{ marginBottom: 8 }}>
                  <MessageOutlined style={{ color: "#0f62fe" }} />
                  <Text strong style={{ fontSize: 13 }}>
                    ประวัติการถาม
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    คลิกเรื่องเดิมเพื่อถามต่อ
                  </Text>
                </Space>

                {chatHistory.length ? (
                  <>
                    <Space wrap size={[6, 6]}>
                    {chatHistory
                      .slice()
                      .reverse()
                      .map((turn) => (
                        <Tooltip
                          key={turn.id}
                          title={`${turn.question || "-"} • ${formatDate(turn.createdAt)}`}
                        >
                          <Button
                            size="small"
                            type={activeHistoryId === turn.id ? "primary" : "default"}
                            icon={<MessageOutlined />}
                            onClick={() => openHistoryTurn(turn)}
                            style={{
                              maxWidth: 280,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              textAlign: "left",
                            }}
                          >
                            {shortTopic(turn.question)}
                          </Button>
                        </Tooltip>
                      ))}
                    </Space>
                    {activeHistoryTurn ? (
                      <Space size={6} style={{ display: "flex", marginTop: 8 }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          เลือก: {shortTopic(activeHistoryTurn.question, 48)}
                        </Text>
                        <Button
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => startEditHistoryTurn(activeHistoryTurn)}
                        >
                          แก้ไข
                        </Button>
                        <Popconfirm
                          title="ลบประวัติคำถามนี้?"
                          description={shortTopic(activeHistoryTurn.question, 80)}
                          okText="ลบ"
                          cancelText="ยกเลิก"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => deleteHistoryTurn(activeHistoryTurn)}
                        >
                          <Button
                            danger
                            size="small"
                            icon={<DeleteOutlined />}
                            loading={deletingHistoryId === activeHistoryTurn.id}
                          >
                            ลบ
                          </Button>
                        </Popconfirm>
                      </Space>
                    ) : null}
                  </>
                ) : (
                  <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                    ยังไม่มีประวัติการถาม
                  </Text>
                )}
              </div>
            </div>
          </Card>
        </Col>

        <BudgetAiSidebar
          apiBase={API_BASE}
          loadingStatus={loadingStatus}
          readyProviders={readyProviders}
          status={status}
          togglingProvider={togglingProvider}
          toggleProvider={toggleProvider}
          fileInputRef={fileInputRef}
          uploadDocuments={uploadDocuments}
          uploadFolder={uploadFolder}
          setUploadFolder={setUploadFolder}
          reloadDocuments={reloadDocuments}
          uploadingDocuments={uploadingDocuments}
          folder={folder}
          setFolder={setFolder}
          visibleDocuments={visibleDocuments}
          formatDate={formatDate}
        />
      </Row>
      <Modal
        title="แก้ไขคำถามในประวัติ"
        open={Boolean(editingHistory)}
        okText="บันทึก"
        cancelText="ยกเลิก"
        confirmLoading={savingHistory}
        onOk={saveHistoryQuestion}
        onCancel={() => {
          setEditingHistory(null);
          setEditingQuestion("");
        }}
      >
        <TextArea
          value={editingQuestion}
          onChange={(event) => setEditingQuestion(event.target.value)}
          rows={4}
          autoFocus
        />
        <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
          การแก้ไขนี้เปลี่ยนข้อความคำถามในประวัติเดิมเท่านั้น หากต้องการถามใหม่ให้พิมพ์ในกล่องส่งคำถาม
        </Text>
      </Modal>
    </div>
  );
}
