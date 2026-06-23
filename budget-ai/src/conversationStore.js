const fs = require("fs/promises");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const storePath = path.join(dataDir, "conversations.json");

function normalizeUser(user = {}) {
  const id =
    user.id ||
    user.personId ||
    user.username ||
    user.email ||
    user.fullName ||
    "anonymous";

  return {
    id: String(id).trim() || "anonymous",
    username: String(user.username || "").trim(),
    fullName: String(user.fullName || "").trim(),
    unitGroupCode: String(user.unitGroupCode || "").trim(),
    role: String(user.role || "").trim(),
  };
}

function keyForUser(user = {}) {
  const normalized = normalizeUser(user);
  return normalized.id.replace(/[^\w@.-]+/g, "_").slice(0, 120) || "anonymous";
}

async function readStore() {
  try {
    const text = await fs.readFile(storePath, "utf8");
    return JSON.parse(text || "{}");
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

async function writeStore(data) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(storePath, JSON.stringify(data, null, 2), "utf8");
}

async function getHistory(user, limit = 20) {
  const store = await readStore();
  const userKey = keyForUser(user);
  const entry = store[userKey] || { user: normalizeUser(user), turns: [] };
  return {
    userKey,
    user: entry.user,
    turns: entry.turns.slice(-limit),
  };
}

async function getRecentMemory(user, limit = 6) {
  const history = await getHistory(user, limit);
  return history.turns.map((turn) => ({
    question: turn.question,
    answer: turn.answer,
    provider: turn.provider,
    createdAt: turn.createdAt,
  }));
}

async function saveTurn(user, turn) {
  const store = await readStore();
  const userKey = keyForUser(user);
  const entry = store[userKey] || {
    user: normalizeUser(user),
    turns: [],
  };

  entry.user = {
    ...entry.user,
    ...normalizeUser(user),
  };
  entry.updatedAt = new Date().toISOString();
  entry.turns.push({
    id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    question: String(turn.question || ""),
    answer: String(turn.answer || ""),
    provider: turn.provider || "",
    providerLabel: turn.providerLabel || "",
    model: turn.model || "",
    folder: turn.folder || "",
    mode: turn.mode || "",
    visualization: turn.visualization || null,
    image: turn.image || null,
    diagram: turn.diagram || null,
    sources: Array.isArray(turn.sources) ? turn.sources.slice(0, 8) : [],
  });

  entry.turns = entry.turns.slice(-100);
  store[userKey] = entry;
  await writeStore(store);
  return entry.turns[entry.turns.length - 1];
}

async function updateTurn(user, turnId, patch = {}) {
  const store = await readStore();
  const userKey = keyForUser(user);
  const entry = store[userKey];
  const turn = entry?.turns?.find((item) => item.id === turnId);

  if (!turn) {
    const error = new Error("Conversation turn not found");
    error.status = 404;
    throw error;
  }

  if (patch.question !== undefined) {
    const question = String(patch.question || "").trim();
    if (!question) {
      const error = new Error("Question cannot be empty");
      error.status = 400;
      throw error;
    }
    turn.question = question;
  }

  if (patch.image !== undefined) {
    turn.image = patch.image || null;
  }

  if (patch.diagram !== undefined) {
    turn.diagram = patch.diagram || null;
  }

  turn.updatedAt = new Date().toISOString();
  entry.updatedAt = turn.updatedAt;
  await writeStore(store);
  return turn;
}

async function deleteTurn(user, turnId) {
  const store = await readStore();
  const userKey = keyForUser(user);
  let entry = store[userKey];
  let targetUserKey = userKey;

  if (!entry?.turns?.some((item) => item.id === turnId)) {
    const match = Object.entries(store).find(([, value]) =>
      (value?.turns || []).some((item) => item.id === turnId)
    );
    if (match) {
      targetUserKey = match[0];
      entry = match[1];
    }
  }

  const turns = entry?.turns || [];
  const nextTurns = turns.filter((item) => item.id !== turnId);

  if (!entry || nextTurns.length === turns.length) {
    const error = new Error("Conversation turn not found");
    error.status = 404;
    throw error;
  }

  entry.turns = nextTurns;
  entry.updatedAt = new Date().toISOString();
  store[targetUserKey] = entry;
  await writeStore(store);
  return { deleted: true, turnId, userKey: targetUserKey };
}

module.exports = {
  deleteTurn,
  getHistory,
  getRecentMemory,
  keyForUser,
  normalizeUser,
  saveTurn,
  updateTurn,
};
