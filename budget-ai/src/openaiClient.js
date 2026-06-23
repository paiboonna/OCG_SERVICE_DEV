const OpenAI = require("openai");
const { model } = require("./config");

function createClient() {
  if (!process.env.OPENAI_API_KEY) {
    return null;
  }

  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });
}

function buildPrompt({ question, mode, folder, contexts }) {
  const contextText = contexts
    .map(
      (item, index) =>
        `[${index + 1}] ${item.relativePath} (หมวด: ${item.folder}, ส่วนที่ ${item.index})\n${item.content}`
    )
    .join("\n\n");

  return [
    {
      role: "system",
      content:
        "คุณคือผู้ช่วย AI ด้านปลัดบัญชี การงบประมาณ แผนงาน และการควบคุมงบประมาณของหน่วยงานราชการไทย ตอบเป็นภาษาไทย สุภาพ กระชับ ใช้ข้อมูลจากบริบทที่ให้เป็นหลัก หากข้อมูลไม่พอให้บอกว่ายังไม่พบในเอกสาร และเสนอว่าควรตรวจเอกสารหรือข้อมูลใดต่อ ห้ามแต่งตัวเลขหรือข้ออ้างอิงขึ้นเอง",
    },
    {
      role: "user",
      content: `โหมดงาน: ${mode || "ถามตอบ"}\nหมวดเอกสารที่เลือก: ${
        folder || "ทั้งหมด"
      }\n\nบริบทจากเอกสาร:\n${contextText || "ยังไม่มีเอกสารที่ค้นพบ"}\n\nคำถาม:\n${question}`,
    },
  ];
}

async function askOpenAI({ question, mode, folder, contexts }) {
  const client = createClient();
  if (!client) {
    return {
      answer:
        "ยังไม่ได้ตั้งค่า OPENAI_API_KEY ใน budget-ai จึงยังเรียก ChatGPT ไม่ได้ครับ แต่ระบบอ่านเอกสารและเตรียมบริบทจากไฟล์ให้แล้ว",
      model: null,
    };
  }

  let completion;
  try {
    completion = await client.chat.completions.create({
      model,
      messages: buildPrompt({ question, mode, folder, contexts }),
      temperature: 0.2,
    });
  } catch (error) {
    if (error.status === 429) {
      return {
        answer:
          "เชื่อมต่อ OpenAI ได้แล้ว แต่บัญชีหรือโปรเจกต์ของ API key นี้มี quota ไม่พอหรือถูกจำกัดการใช้งานครับ กรุณาตรวจสอบ billing, usage limit หรือ project quota ใน OpenAI dashboard",
        model,
      };
    }

    if (error.status === 401) {
      return {
        answer:
          "OPENAI_API_KEY ถูกโหลดแล้ว แต่ OpenAI ปฏิเสธสิทธิ์การใช้งาน กรุณาตรวจสอบว่า key ถูกต้องและยังใช้งานได้",
        model,
      };
    }

    throw error;
  }

  return {
    answer: completion.choices?.[0]?.message?.content?.trim() || "ไม่พบคำตอบจากโมเดล",
    model,
  };
}

module.exports = {
  askOpenAI,
};
