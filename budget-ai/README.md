# Budget AI

## Local Port

`budget-ai` uses port `3010`.

```text
http://localhost:3010
```

The main backend `budget-api` uses port `3000`.

## Supported Upload Files

`budget-ai` loads documents from `upload/*` and supports:

- `.txt`, `.md`, `.csv`, `.json`
- `.pdf`
- `.xlsx`, `.xls`
- `.doc`, `.docx`
- `.jpg`, `.jpeg`, `.png`, `.tif`, `.tiff`, `.webp` via OCR

Scanned/image-only PDFs are detected when the PDF text layer is too small, then processed with OCR.

Unsupported files are still shown in `/api/budget-ai/status` with an `error` field so new files do not disappear silently.

AI service สำหรับถามตอบข้อมูลด้านปลัดบัญชีและงบประมาณจากเอกสารใน `upload/*`

## การตั้งค่า

1. ติดตั้ง dependencies

```bash
npm install
```

2. สร้างไฟล์ `.env` จาก `.env.example` แล้วใส่ `OPENAI_API_KEY`

```env
PORT=3010
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-4.1-mini
UPLOAD_DIR=upload
OCR_LANGUAGE=tha+eng
OCR_PDF_MAX_PAGES=30
```

## External Search

External web search is disabled by default. To enable Brave Search for AI answers:

```env
EXTERNAL_SEARCH_ENABLED=true
EXTERNAL_SEARCH_PROVIDER=brave
EXTERNAL_SEARCH_LIMIT=5
BRAVE_SEARCH_API_KEY=your_brave_search_api_key
```

Optional domain allowlist:

```env
EXTERNAL_SEARCH_ALLOWED_DOMAINS=go.th,budgetbureau.go.th
```

When enabled, the UI can include external web sources in `/api/budget-ai/chat`.

3. เริ่ม service

```bash
npm run dev
```

## API

- `GET /api/budget-ai/status` ตรวจสถานะเอกสารและหมวดงาน
- `POST /api/budget-ai/reload` โหลดเอกสารจาก `upload` ใหม่
- `POST /api/budget-ai/chat` ถาม ChatGPT ด้วยบริบทจากเอกสาร

ตัวอย่าง body:

```json
{
  "question": "สรุปข้อมูล GF ปี 2569",
  "mode": "ถามตอบ",
  "folder": "plan"
}
```
