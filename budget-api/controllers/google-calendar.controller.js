const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");

const CONFIG_PATH = path.join(__dirname, "../data/google_calendars.json");
const TOKEN_PATH = path.join(__dirname, "../data/google_calendar_tokens.json");
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
const GOOGLE_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars";
const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.readonly",
  "openid",
  "email",
  "profile",
].join(" ");

function pad2(n) {
  return String(n).padStart(2, "0");
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error(`[GOOGLE_CALENDAR] read ${path.basename(filePath)} failed:`, err);
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function readConfig() {
  const json = readJsonSafe(CONFIG_PATH, {});
  return {
    enabled: json?.enabled !== false,
    calendars: Array.isArray(json?.calendars) ? json.calendars : [],
  };
}

function getOAuthConfig() {
  const clientId = String(process.env.GOOGLE_OAUTH_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim();
  const redirectUri = String(
    process.env.GOOGLE_OAUTH_REDIRECT_URI ||
      process.env.GOOGLE_CALENDAR_REDIRECT_URI ||
      "http://localhost:3000/api/google-calendar/oauth/callback"
  ).trim();
  const tokenSecret = String(process.env.GOOGLE_OAUTH_TOKEN_SECRET || "").trim();
  const isPlaceholder = (value) => {
    const s = String(value || "").trim().toLowerCase();
    return !s || s.startsWith("your_") || s.includes("ใส่") || s.includes("placeholder");
  };

  return {
    clientId,
    clientSecret,
    redirectUri,
    tokenSecret,
    configured:
      !isPlaceholder(clientId) &&
      !isPlaceholder(clientSecret) &&
      !isPlaceholder(redirectUri) &&
      !isPlaceholder(tokenSecret),
  };
}

function getFrontendOrigin() {
  return String(process.env.FRONTEND_BASE_URL || process.env.APP_BASE_URL || "http://localhost:5173").trim();
}

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function fromBase64url(input) {
  return Buffer.from(input, "base64url").toString("utf8");
}

function hmac(value, secret) {
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

function makeState(userKey, secret) {
  const payload = base64url(JSON.stringify({
    userKey,
    ts: Date.now(),
    nonce: crypto.randomBytes(12).toString("hex"),
  }));
  return `${payload}.${hmac(payload, secret)}`;
}

function parseState(state, secret) {
  const [payload, sig] = String(state || "").split(".");
  if (!payload || !sig || hmac(payload, secret) !== sig) {
    throw new Error("Invalid OAuth state");
  }

  const parsed = JSON.parse(fromBase64url(payload));
  if (!parsed?.userKey) throw new Error("Missing OAuth user");
  if (Date.now() - Number(parsed.ts || 0) > 10 * 60 * 1000) {
    throw new Error("OAuth state expired");
  }
  return parsed;
}

function encryptJson(value, secret) {
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash("sha256").update(secret).digest();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

function decryptJson(value, secret) {
  const [ivB64, tagB64, encryptedB64] = String(value || "").split(".");
  if (!ivB64 || !tagB64 || !encryptedB64) return null;
  const key = crypto.createHash("sha256").update(secret).digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedB64, "base64url")),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString("utf8"));
}

function getUserKey(req) {
  const headerKey =
    req.headers["x-google-user-key"] ||
    req.headers["x-user-key"] ||
    req.headers["x-person-id"] ||
    req.headers["x-username"];
  const queryKey = req.query.userKey || req.query.personId || req.query.username;
  return String(queryKey || headerKey || "").trim();
}

function publicTokenRecord(record) {
  return {
    connected: !!record,
    email: record?.email || "",
    connectedAt: record?.connectedAt || "",
    updatedAt: record?.updatedAt || "",
  };
}

function loadTokenStore() {
  const store = readJsonSafe(TOKEN_PATH, { users: {} });
  return { users: store?.users && typeof store.users === "object" ? store.users : {} };
}

function saveTokenStore(store) {
  writeJsonSafe(TOKEN_PATH, store);
}

function toADYear(year) {
  const n = Number(year);
  if (!Number.isFinite(n)) return new Date().getFullYear();
  return n > 2400 ? n - 543 : n;
}

function addDaysISO(iso, days) {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function dateOnly(value) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function normalizeGoogleEvent(item, calendar) {
  const startDate = item?.start?.date || dateOnly(item?.start?.dateTime);
  const rawEndDate = item?.end?.date || dateOnly(item?.end?.dateTime) || startDate;
  const isAllDay = !!item?.start?.date;
  const inclusiveEndDate = isAllDay ? addDaysISO(rawEndDate, -1) || startDate : rawEndDate;

  return {
    EVENT_ID: `google:${calendar.id}:${item.id}`,
    PHASE_GROUP: "Google Calendar",
    PHASE_NAME: item.summary || "(ไม่มีชื่อ)",
    START_DATE: startDate,
    END_DATE: inclusiveEndDate || startDate,
    BUDGET_YEAR: null,
    STATUS_CODE: "GOOGLE",
    PRIORITY_LEVEL: null,
    EVENT_COLOR: calendar.color || "#f3f4f6",
    RESPONSIBLE_UNIT_CODE: "",
    RESPONSIBLE_UNIT_NAME: calendar.name || "Google Calendar",
    PUBLIC_FLAG: 1,
    REMARK: item.description || "",
    TAGS: ["google-calendar"],
    SOURCE: "google-calendar",
    GOOGLE_CALENDAR_ID: calendar.id,
    GOOGLE_CALENDAR_NAME: calendar.name || "Google Calendar",
    GOOGLE_EVENT_ID: item.id,
    GOOGLE_HTML_LINK: item.htmlLink || "",
    _isGoogleCalendar: true,
  };
}

async function exchangeCodeForTokens(code, oauth) {
  const params = new URLSearchParams({
    code,
    client_id: oauth.clientId,
    client_secret: oauth.clientSecret,
    redirect_uri: oauth.redirectUri,
    grant_type: "authorization_code",
  });

  const res = await axios.post(GOOGLE_TOKEN_URL, params, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 15000,
  });

  const now = Date.now();
  return {
    ...res.data,
    expires_at: now + Number(res.data?.expires_in || 0) * 1000,
  };
}

async function refreshAccessToken(tokens, oauth) {
  if (!tokens?.refresh_token) {
    const err = new Error("Google Calendar ต้องเชื่อมต่อใหม่");
    err.status = 401;
    throw err;
  }

  const params = new URLSearchParams({
    refresh_token: tokens.refresh_token,
    client_id: oauth.clientId,
    client_secret: oauth.clientSecret,
    grant_type: "refresh_token",
  });

  const res = await axios.post(GOOGLE_TOKEN_URL, params, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 15000,
  });

  return {
    ...tokens,
    ...res.data,
    refresh_token: res.data?.refresh_token || tokens.refresh_token,
    expires_at: Date.now() + Number(res.data?.expires_in || 0) * 1000,
  };
}

async function getUserInfo(accessToken) {
  try {
    const res = await axios.get(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 10000,
    });
    return res.data || {};
  } catch {
    return {};
  }
}

async function getValidTokens(userKey, oauth) {
  const store = loadTokenStore();
  const record = store.users[userKey];
  if (!record?.tokens) return null;

  let tokens = decryptJson(record.tokens, oauth.tokenSecret);
  if (!tokens) return null;

  if (Number(tokens.expires_at || 0) - Date.now() < 60 * 1000) {
    tokens = await refreshAccessToken(tokens, oauth);
    store.users[userKey] = {
      ...record,
      tokens: encryptJson(tokens, oauth.tokenSecret),
      updatedAt: new Date().toISOString(),
    };
    saveTokenStore(store);
  }

  return tokens;
}

async function fetchCalendarEvents(calendar, timeMin, timeMax, accessToken) {
  const calendarId = String(calendar?.id || "primary").trim() || "primary";
  const params = {
    timeMin,
    timeMax,
    singleEvents: true,
    orderBy: "startTime",
    maxResults: 2500,
  };

  const url = `${GOOGLE_EVENTS_URL}/${encodeURIComponent(calendarId)}/events`;
  const res = await axios.get(url, {
    params,
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 15000,
  });

  const items = Array.isArray(res?.data?.items) ? res.data.items : [];
  return items
    .filter((item) => item?.status !== "cancelled")
    .map((item) => normalizeGoogleEvent(item, calendar))
    .filter((event) => event.START_DATE);
}

exports.getOAuthUrl = (req, res) => {
  try {
    const oauth = getOAuthConfig();
    const userKey = getUserKey(req);
    if (!userKey) return res.status(400).json({ error: "ไม่พบรหัสผู้ใช้สำหรับเชื่อมต่อ Google Calendar" });
    if (!oauth.configured) {
      return res.status(400).json({
        error: "ยังไม่ได้ตั้งค่า GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI และ GOOGLE_OAUTH_TOKEN_SECRET",
      });
    }

    const params = new URLSearchParams({
      client_id: oauth.clientId,
      redirect_uri: oauth.redirectUri,
      response_type: "code",
      scope: GOOGLE_SCOPES,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state: makeState(userKey, oauth.tokenSecret),
    });

    res.json({ url: `${GOOGLE_AUTH_URL}?${params.toString()}` });
  } catch (err) {
    res.status(500).json({ error: err.message || "สร้าง URL เชื่อมต่อ Google Calendar ไม่สำเร็จ" });
  }
};

exports.oauthCallback = async (req, res) => {
  const closePage = (status, message) => {
    const safeStatus = String(status).replace(/[^\w-]/g, "");
    const safeMessage = String(message || "").replace(/[<>&"]/g, "");
    res.send(`<!doctype html>
<html><head><meta charset="utf-8"><title>Google Calendar</title></head>
<body>
<script>
  if (window.opener) {
    window.opener.postMessage({ type: "google-calendar-oauth", status: "${safeStatus}", message: "${safeMessage}" }, "*");
    window.close();
  } else {
    window.location.href = "${getFrontendOrigin()}/budgetcalendar?googleCalendar=${safeStatus}";
  }
</script>
<p>${safeMessage || "Google Calendar connected."}</p>
</body></html>`);
  };

  try {
    const oauth = getOAuthConfig();
    if (!oauth.configured) throw new Error("Google OAuth config is incomplete");
    if (req.query.error) throw new Error(String(req.query.error));

    const { userKey } = parseState(req.query.state, oauth.tokenSecret);
    const tokens = await exchangeCodeForTokens(req.query.code, oauth);
    const userInfo = await getUserInfo(tokens.access_token);

    const store = loadTokenStore();
    store.users[userKey] = {
      email: userInfo.email || "",
      name: userInfo.name || "",
      tokens: encryptJson(tokens, oauth.tokenSecret),
      connectedAt: store.users[userKey]?.connectedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveTokenStore(store);

    closePage("connected", "เชื่อมต่อ Google Calendar สำเร็จ");
  } catch (err) {
    console.error("[GOOGLE_CALENDAR] OAuth callback failed:", err);
    closePage("error", err.message || "เชื่อมต่อ Google Calendar ไม่สำเร็จ");
  }
};

exports.getStatus = (req, res) => {
  try {
    const oauth = getOAuthConfig();
    const userKey = getUserKey(req);
    const config = readConfig();
    const store = loadTokenStore();
    const record = userKey ? store.users[userKey] : null;

    res.json({
      enabled: config.enabled,
      configured: oauth.configured,
      ...publicTokenRecord(record),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "ตรวจสอบสถานะ Google Calendar ไม่สำเร็จ" });
  }
};

exports.disconnect = (req, res) => {
  try {
    const userKey = getUserKey(req);
    if (!userKey) return res.status(400).json({ error: "ไม่พบรหัสผู้ใช้" });
    const store = loadTokenStore();
    delete store.users[userKey];
    saveTokenStore(store);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || "ยกเลิกการเชื่อมต่อไม่สำเร็จ" });
  }
};

exports.getEvents = async (req, res) => {
  try {
    const oauth = getOAuthConfig();
    const config = readConfig();
    const userKey = getUserKey(req);

    if (!config.enabled || !oauth.configured) {
      return res.json({
        enabled: config.enabled,
        configured: oauth.configured,
        connected: false,
        events: [],
      });
    }

    if (!userKey) return res.status(400).json({ error: "ไม่พบรหัสผู้ใช้สำหรับ Google Calendar" });
    const tokens = await getValidTokens(userKey, oauth);
    if (!tokens?.access_token) {
      return res.json({
        enabled: true,
        configured: true,
        connected: false,
        events: [],
      });
    }

    const adYear = toADYear(req.query.year);
    const timeMin = `${adYear}-01-01T00:00:00Z`;
    const timeMax = `${adYear + 1}-01-01T00:00:00Z`;

    const configuredCalendars = config.calendars.filter((c) => c?.enabled !== false && String(c?.id || "").trim());
    const calendars = configuredCalendars.length
      ? configuredCalendars
      : [{ id: "primary", name: "Google Calendar", color: "#f3f4f6", enabled: true }];

    const results = await Promise.allSettled(
      calendars.map((calendar) => fetchCalendarEvents(calendar, timeMin, timeMax, tokens.access_token))
    );

    const events = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
    const errors = results
      .map((result, index) =>
        result.status === "rejected"
          ? {
              calendarId: calendars[index]?.id || "",
              message: result.reason?.response?.data?.error?.message || result.reason?.message || "load failed",
            }
          : null
      )
      .filter(Boolean);

    const store = loadTokenStore();
    res.json({
      enabled: true,
      configured: true,
      connected: true,
      ...publicTokenRecord(store.users[userKey]),
      calendars: calendars.map((c) => ({ id: c.id, name: c.name, color: c.color, enabled: true })),
      events,
      errors,
    });
  } catch (err) {
    console.error("[GOOGLE_CALENDAR] get events failed:", err);
    res.status(err.status || 500).json({ error: err.message || "โหลด Google Calendar ไม่สำเร็จ" });
  }
};
