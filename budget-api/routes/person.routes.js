const express = require("express");
const router = express.Router();

// ✅ ใช้ fetch (Node 18+ มี global fetch) / fallback node-fetch ถ้ามีติดตั้ง
let _fetch = global.fetch;
if (!_fetch) {
  try {
    // eslint-disable-next-line global-require
    _fetch = require("node-fetch");
  } catch (e) {
    _fetch = null;
  }
}

const RDP_PERSON_SEARCH_URL =
  "https://asapi1.rtarf.mi.th/rdp-api-1.0.1/person/search-person-by-name";

/**
 * GET /api/person/search-by-name?name=xxxx
 * Header: Authorization: <token>   (✅ token ตรง ๆ ไม่ต้อง Bearer)
 */
router.get("/search-by-name", async (req, res) => {
  try {
    if (!_fetch) {
      return res.status(500).json({
        message:
          "Server ไม่มี fetch และไม่ได้ติดตั้ง node-fetch (แนะนำใช้ Node.js 18+ หรือ npm i node-fetch@2)",
      });
    }

    const token = String(req.headers.authorization || "").trim();
    if (!token) {
      return res.status(401).json({ message: "ไม่พบ token (Authorization header)" });
    }

    const name = String(req.query.name || "").trim();
    if (name.length < 2) return res.json([]);

    const url = `${RDP_PERSON_SEARCH_URL}?name=${encodeURIComponent(name)}`;

    const r = await _fetch(url, {
      method: "GET",
      headers: {
        Accept: "*/*",
        Authorization: token, // ✅ ไม่ใช้ Bearer
      },
    });

    const text = await r.text();

    // พยายาม parse JSON (บางครั้ง API ส่งเป็น text)
    let data;
    try {
      data = text ? JSON.parse(text) : [];
    } catch {
      data = [];
    }

    if (!r.ok) {
      return res.status(r.status).json({
        message:
          (data && (data.message || data.error)) ||
          `RDP search-person-by-name failed (HTTP ${r.status})`,
        raw: data,
      });
    }

    return res.json(Array.isArray(data) ? data : []);
  } catch (err) {
    return res.status(500).json({ message: err.message || "Internal Server Error" });
  }
});

module.exports = router;
