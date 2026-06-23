# สถาปัตยกรรมระบบ Budget AI

เอกสารนี้อธิบายโครงสร้างสถาปัตยกรรมของระบบ Budget AI ซึ่งประกอบด้วย `budget-ui` สำหรับผู้ใช้งาน และ `budget-ai` สำหรับประมวลผลเอกสาร ค้นบริบท และเชื่อมต่อ LLM provider

## 1. Architecture Overview

ระบบ Budget AI เป็นสถาปัตยกรรมแบบ web application + AI service โดยแยกหน้าจอผู้ใช้ออกจากบริการ AI ชัดเจน

### 1.1 ภาพสถาปัตยกรรมรวม

แผนผังนี้แสดงภาพรวมระบบตั้งแต่ผู้ใช้งาน หน้าจอ UI, AI service, document store, library ที่ใช้ และ LLM provider ภายนอก

```mermaid
flowchart TB
    user(["ผู้ใช้งาน<br/>เจ้าหน้าที่/ผู้บริหาร"])
    browser["Web Browser"]

    subgraph UI["Presentation Layer: budget-ui"]
        vite["Vite Dev/Build"]
        react["React 19 + React DOM"]
        router["React Router DOM"]
        antd["Ant Design UI"]
        charts["Recharts / Ant Design Plots"]
        mermaidUi["Mermaid Diagram Renderer"]
        exportLib["xlsx / xlsx-js-style / jsPDF / html2canvas"]
        aiPage["BudgetAiDataPage.jsx<br/>AI Chat Screen"]
        sidebar["BudgetAiSidebar.jsx<br/>Status / Upload / Provider"]
    end

    subgraph API["Application Layer: budget-ai"]
        express["Express 5 API Server<br/>server.js"]
        cors["cors"]
        dotenv["dotenv"]
        config["config.js"]
        docstore["documentStore.js<br/>Document Reader + Chunk Search"]
        convstore["conversationStore.js<br/>Conversation History"]
        llmclient["llmClient.js<br/>LLM Orchestration"]
        visual["Visualization / Diagram / Image / TTS Builder"]
    end

    subgraph Parser["Document Processing Libraries"]
        pdf["pdf-parse<br/>PDF"]
        excel["exceljs<br/>Excel .xlsx/.xls"]
        word["word-extractor<br/>Word .doc/.docx"]
        text["Native fs<br/>txt/md/csv/json"]
    end

    subgraph Storage["Storage Layer"]
        upload[("budget-ai/upload<br/>Knowledge Documents")]
        history[("budget-ai/data/conversations.json<br/>Chat History")]
        images[("budget-ai/data/generated-images<br/>Generated Images")]
        audio[("budget-ai/data/generated-audio<br/>Generated Audio")]
    end

    subgraph LLM["External LLM Providers"]
        openai["OpenAI<br/>gpt-4.1-mini<br/>Image + TTS"]
        thaillm["ThaiLLM<br/>openthaigpt-thaillm-8b-instruct-v7.2"]
        anthropic["Anthropic<br/>claude-haiku-4-5"]
    end

    user --> browser --> aiPage
    aiPage --> react
    aiPage --> router
    aiPage --> antd
    aiPage --> charts
    aiPage --> mermaidUi
    aiPage --> sidebar
    vite --> react

    aiPage -->|REST API<br/>VITE_BUDGET_AI_API_URL| express
    sidebar -->|status/upload/reload/provider| express

    express --> cors
    express --> dotenv
    express --> config
    express --> docstore
    express --> convstore
    express --> llmclient
    express --> visual

    docstore --> upload
    docstore --> pdf
    docstore --> excel
    docstore --> word
    docstore --> text
    convstore --> history
    visual --> images
    visual --> audio

    llmclient --> openai
    llmclient --> thaillm
    llmclient --> anthropic
    visual --> openai
```

### 1.2 Layered Architecture

```mermaid
flowchart TB
    L1["Presentation Layer<br/>budget-ui<br/>React, Ant Design, Recharts, Mermaid"]
    L2["API / Orchestration Layer<br/>budget-ai/server.js<br/>Express, CORS, REST API"]
    L3["AI Processing Layer<br/>documentStore, llmClient, conversationStore"]
    L4["Storage Layer<br/>upload documents, conversations.json, generated files"]
    L5["External AI Layer<br/>OpenAI, ThaiLLM, Anthropic"]

    L1 --> L2
    L2 --> L3
    L3 --> L4
    L3 --> L5
```

```mermaid
flowchart LR
    user[ผู้ใช้งาน] --> browser[Web Browser]
    browser --> ui[budget-ui<br/>React + Vite]
    ui --> ai[budget-ai<br/>Express AI Service]
    ui --> api[budget-api<br/>Main Backend/Auth]
    ai --> docs[(Document Storage<br/>budget-ai/upload)]
    ai --> history[(Conversation Store<br/>budget-ai/data/conversations.json)]
    ai --> generated[(Generated Files<br/>Images / Audio)]
    ai --> openai[OpenAI]
    ai --> thaillm[ThaiLLM]
    ai --> anthropic[Anthropic]
```

### 1.3 Technology Stack Summary

| Layer | Technology / Library | ใช้ทำอะไร |
| --- | --- | --- |
| UI Framework | `React 19`, `react-dom` | สร้างหน้าจอเว็บ |
| Build Tool | `Vite 7` | dev server และ build frontend |
| Routing | `react-router-dom` | route `/budget-ai-data` และหน้าอื่น ๆ |
| UI Components | `antd`, `@ant-design/icons` | layout, button, card, modal, select, upload UI |
| Chart | `recharts`, `@ant-design/plots` | แสดงกราฟจากคำตอบ AI |
| Diagram | `mermaid` | render flowchart/mindmap จากคำตอบ |
| Export/Data | `xlsx`, `xlsx-js-style`, `jspdf`, `html2canvas` | export/import Excel/PDF ในฝั่ง UI |
| API Server | `express` | REST API ของ `budget-ai` |
| CORS/Env | `cors`, `dotenv` | เปิดการเชื่อมต่อ UI และอ่านค่า `.env` |
| PDF Parser | `pdf-parse` | อ่านไฟล์ PDF |
| PDF Renderer | `pdfjs-dist`, `canvas` | แปลงหน้า PDF scan เป็นภาพสำหรับ OCR |
| Excel Parser | `exceljs` | อ่านไฟล์ Excel |
| Word Parser | `word-extractor` | อ่านไฟล์ Word |
| OCR | `tesseract.js` | อ่านข้อความจากไฟล์รูปภาพและ PDF ที่ทำจากภาพ |
| LLM SDK | `openai` | เรียก OpenAI chat, image และ TTS |

## 2. System Context

| Actor/System | บทบาท |
| --- | --- |
| ผู้ใช้งาน | ถามคำถาม อัปโหลดเอกสาร เลือกหมวดข้อมูล เลือก AI provider และดูคำตอบ |
| `budget-ui` | หน้าจอเว็บสำหรับใช้งาน Budget AI |
| `budget-ai` | AI service สำหรับ document retrieval, LLM orchestration, history, diagram, image และ TTS |
| `budget-api` | backend หลักของระบบ สำหรับ login, authz และข้อมูลระบบงบประมาณอื่น |
| Document Storage | เอกสารอ้างอิงที่ AI ใช้ค้นบริบท |
| LLM Provider | OpenAI, ThaiLLM, Anthropic |

## 3. Container Architecture

```mermaid
flowchart TB
    subgraph Client["Client Layer"]
        browser["Web Browser"]
    end

    subgraph Frontend["Frontend Layer: budget-ui"]
        route["Route: /budget-ai-data"]
        page["BudgetAiDataPage.jsx"]
        sidebar["BudgetAiSidebar.jsx"]
        auth["AuthContext / ProtectedRoute"]
    end

    subgraph Service["AI Service Layer: budget-ai"]
        express["server.js<br/>Express API"]
        config["config.js"]
        docstore["documentStore.js"]
        llm["llmClient.js"]
        conv["conversationStore.js"]
    end

    subgraph Storage["File Storage"]
        upload["upload/*<br/>PDF / Excel / Word / CSV / JSON"]
        convfile["data/conversations.json"]
        img["data/generated-images"]
        audio["data/generated-audio"]
    end

    subgraph External["External AI Providers"]
        openai["OpenAI API"]
        thaillm["ThaiLLM API"]
        anthropic["Anthropic API"]
    end

    browser --> route
    route --> auth
    auth --> page
    page --> sidebar
    page --> express
    sidebar --> express

    express --> config
    express --> docstore
    express --> llm
    express --> conv

    docstore --> upload
    conv --> convfile
    express --> img
    express --> audio

    llm --> openai
    llm --> thaillm
    llm --> anthropic
```

## 4. Component Architecture

### 4.1 Frontend Components

| Component | Path | หน้าที่ |
| --- | --- | --- |
| AI Page | `budget-ui/src/pages/BudgetAiDataPage.jsx` | หน้าหลักของ AI chat, ส่งคำถาม, แสดงคำตอบ, source, chart, diagram, image และเสียง |
| AI Sidebar | `budget-ui/src/components/budget-ai/BudgetAiSidebar.jsx` | แสดงสถานะ AI, provider, จำนวนเอกสาร/chunk, upload, reload และรายการเอกสาร |
| Routing | `budget-ui/src/App.jsx` | กำหนด route `/budget-ai-data` |
| Auth | `budget-ui/src/context/AuthContext.jsx` | ส่งข้อมูลผู้ใช้ไปให้ AI เพื่อแยก history ตามผู้ใช้ |

### 4.2 Backend Components

| Component | Path | หน้าที่ |
| --- | --- | --- |
| API Gateway | `budget-ai/src/server.js` | เปิด REST API, รับคำถาม, upload, reload, history, image, diagram, TTS |
| Config | `budget-ai/src/config.js` | อ่าน env และกำหนดค่า port, model, upload dir, provider |
| Document Store | `budget-ai/src/documentStore.js` | อ่านเอกสาร, แปลงเป็น text, สร้าง chunk, ค้นบริบท |
| LLM Client | `budget-ai/src/llmClient.js` | เลือก provider, สร้าง prompt, เรียก OpenAI/ThaiLLM/Anthropic |
| Conversation Store | `budget-ai/src/conversationStore.js` | เก็บและอ่านประวัติสนทนาตามผู้ใช้ |

## 5. AI Request Flow

```mermaid
sequenceDiagram
    actor User as ผู้ใช้งาน
    participant UI as budget-ui
    participant AI as budget-ai/server.js
    participant DS as documentStore
    participant CS as conversationStore
    participant LLM as llmClient
    participant Provider as LLM Provider

    User->>UI: พิมพ์คำถามและเลือก folder/provider
    UI->>AI: POST /api/budget-ai/chat
    AI->>DS: searchChunks(question, folder)
    DS-->>AI: context chunks + sources
    AI->>CS: getRecentMemory(user)
    CS-->>AI: recent conversation memory
    AI->>LLM: askLlm(question, contexts, memory, provider)
    LLM->>Provider: ส่ง prompt ไปยัง OpenAI/ThaiLLM/Anthropic
    Provider-->>LLM: answer
    LLM-->>AI: answer + model + provider
    AI->>AI: buildVisualization / buildMermaidDiagram
    AI->>CS: saveTurn(user, result)
    AI-->>UI: answer, sources, visualization, diagram, savedTurnId
    UI-->>User: แสดงคำตอบและแหล่งอ้างอิง
```

## 6. Document Ingestion Flow

```mermaid
sequenceDiagram
    actor User as ผู้ใช้งาน
    participant UI as budget-ui Sidebar
    participant AI as budget-ai/server.js
    participant FS as upload folder
    participant DS as documentStore

    User->>UI: เลือกไฟล์และ folder
    UI->>AI: POST /api/budget-ai/upload<br/>x-file-name, x-folder
    AI->>AI: ตรวจชนิดไฟล์และ sanitize path
    AI->>FS: บันทึกไฟล์ลง upload/folder
    AI->>DS: addDocument(uploadDir, targetPath)
    DS->>DS: อ่านไฟล์ แปลง text แบ่ง chunk สร้าง token
    DS-->>AI: document + chunkCount + folders
    AI-->>UI: สถานะเอกสารล่าสุด
```

## 7. Runtime Data Flow

```mermaid
flowchart LR
    q[คำถามผู้ใช้] --> retrieve[ค้นหา context chunks]
    retrieve --> prompt[ประกอบ Prompt]
    memory[ประวัติสนทนาล่าสุด] --> prompt
    prompt --> provider[LLM Provider]
    provider --> answer[คำตอบ]
    answer --> enrich[สร้างผลลัพธ์เสริม]
    enrich --> chart[Visualization Metadata]
    enrich --> diagram[Mermaid Diagram]
    enrich --> image[Generated Image]
    enrich --> tts[Generated Audio]
    answer --> save[บันทึก History]
    save --> response[ส่งผลลัพธ์กลับ UI]
    chart --> response
    diagram --> response
    image --> response
    tts --> response
```

## 8. API Architecture

| กลุ่ม API | Endpoint | หน้าที่ |
| --- | --- | --- |
| Health | `GET /health` | ตรวจ service, document count, chunk count |
| Status | `GET /api/budget-ai/status` | สถานะเอกสาร, folder, provider, key readiness |
| Provider | `PATCH /api/budget-ai/providers/:providerId` | เปิด/ปิด LLM provider |
| Chat | `POST /api/budget-ai/chat` | ถามตอบ AI จากเอกสาร |
| History | `POST /api/budget-ai/history` | ดึงประวัติถามตอบ |
| History | `PATCH /api/budget-ai/history/:turnId` | แก้ไขคำถามในประวัติ |
| History | `DELETE /api/budget-ai/history/:turnId` | ลบประวัติ |
| Document | `POST /api/budget-ai/upload` | อัปโหลดเอกสาร |
| Document | `POST /api/budget-ai/reload` | โหลดเอกสารทั้งหมดใหม่ |
| Diagram | `POST /api/budget-ai/diagram` | สร้าง Mermaid diagram |
| Image | `POST /api/budget-ai/image` | สร้าง infographic image |
| Audio | `POST /api/budget-ai/tts` | สร้างเสียง mp3 |

## 9. Storage Architecture

```text
budget-ai/
  upload/
    control/
    general/
    kpi/
    ocgdss/
    plan/
    red/
  data/
    conversations.json
    generated-images/
    generated-audio/
```

| Storage | ประเภท | ใช้โดย |
| --- | --- | --- |
| `upload/*` | เอกสารต้นทาง | `documentStore` |
| `data/conversations.json` | JSON file store | `conversationStore` |
| `data/generated-images` | PNG output | `/api/budget-ai/image` |
| `data/generated-audio` | MP3 output | `/api/budget-ai/tts` |

## 10. Image Document Processing Architecture

### 10.1 สถานะหลังพัฒนา OCR

ระบบ `budget-ai` รองรับการนำเอกสารรูปภาพและ PDF scan มาใช้เป็น knowledge document แล้ว โดยแปลงภาพเป็นข้อความด้วย OCR ก่อนเข้าสู่ pipeline เดิม

| จุดตรวจสอบ | สถานะปัจจุบัน |
| --- | --- |
| UI upload accept | รองรับ `.txt`, `.md`, `.csv`, `.json`, `.pdf`, `.xlsx`, `.xls`, `.doc`, `.docx`, `.jpg`, `.jpeg`, `.png`, `.tif`, `.tiff`, `.webp` |
| Backend supported extensions | เพิ่ม `.jpg`, `.jpeg`, `.png`, `.tif`, `.tiff`, `.webp` ใน `SUPPORTED_EXTENSIONS` แล้ว |
| OCR library | ใช้ `tesseract.js` |
| PDF scan fallback | ใช้ `pdf-parse` ก่อน หาก text layer น้อยกว่า threshold จะ render หน้า PDF ด้วย `pdfjs-dist` + `canvas` แล้ว OCR |
| OCR cache | เก็บผล OCR ใน `budget-ai/data/ocr-cache` |
| ผลลัพธ์หาก upload รูป | backend OCR รูป สร้าง text chunk และค้นหาได้เหมือนเอกสารชนิดอื่น |

ไฟล์ที่เกี่ยวข้อง

```text
budget-ui/src/components/budget-ai/BudgetAiSidebar.jsx
budget-ai/src/documentStore.js
budget-ai/src/ocrClient.js
budget-ai/src/server.js
```

### 10.2 ถ้าเอกสารเป็นรูป ควรประมวลผลอย่างไร

เอกสารรูปภาพต้องมีขั้นตอน OCR หรือ Vision-to-Text ก่อน แล้วจึงเข้าสู่ flow เดิมของระบบ ได้แก่ normalize text, chunk, tokenize, search และส่ง context เข้า LLM

```mermaid
flowchart TB
    upload["ผู้ใช้อัปโหลดไฟล์รูป<br/>jpg/png/tiff/webp"]
    validate["ตรวจชนิดไฟล์และขนาดไฟล์"]
    preprocess["Image Pre-processing<br/>ปรับ contrast, rotate, crop, deskew"]
    ocr["OCR / Vision Model<br/>แปลงภาพเป็นข้อความ"]
    confidence{"ตรวจ confidence<br/>และ text length"}
    saveText["บันทึก extracted text<br/>พร้อม metadata"]
    chunk["แบ่งข้อความเป็น chunks"]
    index["สร้าง token index"]
    search["ค้น context ด้วยคำถามผู้ใช้"]
    llm["ส่ง context เข้า LLM"]
    answer["ตอบคำถามพร้อม source"]

    upload --> validate --> preprocess --> ocr --> confidence
    confidence -->|ผ่าน| saveText --> chunk --> index --> search --> llm --> answer
    confidence -->|ไม่ผ่าน| manual["แจ้งผู้ใช้ว่า OCR อ่านไม่ได้ชัด<br/>แนะนำอัปโหลดไฟล์คุณภาพสูงขึ้น"]
```

### 10.3 ตำแหน่งที่ควรเพิ่มในสถาปัตยกรรม

```mermaid
flowchart LR
    ui["budget-ui<br/>Upload Image"]
    api["budget-ai/server.js<br/>/api/budget-ai/upload"]
    docstore["documentStore.js"]
    imageReader["readImageDocument()"]
    ocrProvider["OCR Provider<br/>Tesseract / Cloud Vision / OpenAI Vision"]
    text["Extracted Text"]
    chunks["Chunks"]
    llm["LLM Chat"]

    ui --> api --> docstore --> imageReader --> ocrProvider --> text --> chunks --> llm
```

### 10.4 ทางเลือก OCR / Vision

| ทางเลือก | Library/Service | จุดเด่น | ข้อควรระวัง |
| --- | --- | --- | --- |
| Local OCR | `tesseract.js` หรือ Tesseract CLI | ทำงานในเครื่อง ไม่ส่งข้อมูลออกนอกระบบ | ภาษาไทยและเอกสารราชการอาจต้อง tune คุณภาพภาพ |
| Cloud OCR | Google Vision / Azure AI Vision / AWS Textract | อ่านเอกสาร scan และตารางได้ดีกว่า | มีค่าใช้จ่ายและข้อมูลออกนอกระบบ |
| LLM Vision | OpenAI Vision-capable model | อ่านภาพและสรุปเชิง semantic ได้ดี | ต้องเลือก model ที่รองรับ vision และควบคุม cost/privacy |
| Hybrid | OCR ก่อน แล้วให้ LLM ตรวจ/จัดรูปแบบ | ได้ทั้งข้อความและความเข้าใจบริบท | pipeline ซับซ้อนขึ้น |

### 10.5 แนวทางแก้โค้ดเพื่อรองรับรูปภาพ

ถ้าจะเพิ่มความสามารถนี้ ควรปรับดังนี้

| ส่วนที่แก้ | รายละเอียด |
| --- | --- |
| UI upload | เพิ่ม accept `.jpg,.jpeg,.png,.tif,.tiff,.webp` ใน `BudgetAiSidebar.jsx` แล้ว |
| Backend whitelist | เพิ่ม extension รูปภาพใน `SUPPORTED_EXTENSIONS` แล้ว |
| Document reader | เพิ่ม `readImageWithOcr()` และ `readPdfWithOcr()` ผ่าน `ocrClient.js` แล้ว |
| OCR dependency | เพิ่ม `tesseract.js`, `pdfjs-dist`, `canvas` แล้ว |
| Metadata | เก็บ `ocrUsed`, `ocrType`, `ocrConfidence`, `ocrPageCount`, `ocrProcessedPages`, `ocrCacheHit`, `textLength` |
| OCR cache | เก็บผล OCR ตาม hash ของไฟล์ใน `budget-ai/data/ocr-cache` |
| Error handling | ถ้า OCR ได้ข้อความน้อยหรือ confidence ต่ำ ควรแจ้งว่าอ่านภาพไม่ชัดใน UI เพิ่มเติม |
| Source reference | source ควรแสดงชื่อไฟล์รูปและ chunk index เหมือนเอกสารชนิดอื่น |

### 10.6 Flow หลังรองรับรูปภาพ

เมื่อรองรับ OCR แล้ว เอกสารรูปจะถูกแปลงเป็น text ก่อน จึงใช้ pipeline เดิมได้ทันที

```text
Image File
  -> OCR / Vision-to-Text
  -> normalizeText()
  -> chunkText()
  -> tokenize()
  -> searchChunks()
  -> buildPrompt()
  -> askLlm()
  -> answer + source
```

ข้อสรุป: เอกสารรูปภาพไม่ควรส่งเข้า `searchChunks()` โดยตรง เพราะระบบค้นจาก token ของข้อความ ดังนั้นต้องแปลงรูปเป็นข้อความก่อนเสมอ

### 10.7 แนวทางพัฒนาให้รองรับภาพและ PDF ที่ทำจากภาพ

เป้าหมายคือทำให้ระบบรองรับ 2 กรณี

| ประเภทเอกสาร | ตัวอย่าง | วิธีประมวลผล |
| --- | --- | --- |
| ไฟล์ภาพ | `.jpg`, `.jpeg`, `.png`, `.tif`, `.tiff`, `.webp` | OCR จากภาพเป็นข้อความ แล้วนำข้อความเข้า chunk/search |
| PDF ที่ทำจากภาพ | PDF scan, PDF รวมภาพหน้ากระดาษ | แปลงแต่ละหน้าเป็นภาพ หรือทำ OCR layer ก่อน แล้วดึงข้อความ |

สถาปัตยกรรมที่ควรเพิ่ม

```mermaid
flowchart TB
    file["Uploaded File"]
    detect{"File Type"}
    image["Image File<br/>jpg/png/tiff/webp"]
    pdf["PDF File"]
    pdfText{"มี text layer หรือไม่?"}
    pdfParse["อ่านด้วย pdf-parse"]
    pdfToImage["แปลง PDF page เป็น image<br/>หรือใช้ OCRmyPDF"]
    ocr["OCR Engine<br/>Thai + English"]
    text["Extracted Text"]
    quality{"Text เพียงพอ?"}
    index["Index Document<br/>chunk/token/search"]
    error["แจ้งว่า OCR อ่านไม่ชัด<br/>ให้ upload ไฟล์ใหม่"]

    file --> detect
    detect -->|image| image --> ocr
    detect -->|pdf| pdf --> pdfText
    pdfText -->|มี| pdfParse --> text
    pdfText -->|ไม่มี/น้อยมาก| pdfToImage --> ocr
    ocr --> text --> quality
    quality -->|ผ่าน| index
    quality -->|ไม่ผ่าน| error
```

ขั้นตอนพัฒนาในโค้ด

| ขั้นตอน | ไฟล์ที่แก้ | รายละเอียด |
| --- | --- | --- |
| 1. เพิ่มชนิดไฟล์รูปใน UI | `BudgetAiSidebar.jsx` | เพิ่ม `.jpg,.jpeg,.png,.tif,.tiff,.webp` ใน `accept` |
| 2. เพิ่มชนิดไฟล์รูปใน backend | `documentStore.js` | เพิ่ม extension รูปใน `SUPPORTED_EXTENSIONS` |
| 3. เพิ่ม OCR module | `budget-ai/src/ocrClient.js` หรือ `imageTextExtractor.js` | แยก logic OCR ออกจาก `documentStore.js` |
| 4. เพิ่ม `readImage()` | `documentStore.js` | อ่านภาพแล้วเรียก OCR เพื่อคืน text |
| 5. ปรับ `readPdf()` | `documentStore.js` | ถ้า `pdf-parse` ได้ text น้อย ให้ fallback ไป OCR |
| 6. เพิ่ม dependency | `budget-ai/package.json` | เพิ่ม OCR/render library ตามทางเลือกที่เลือก |
| 7. เพิ่ม metadata | `indexDocument()` | เก็บ `ocrUsed`, `ocrConfidence`, `pageCount`, `textLength` |
| 8. ปรับ status UI | `BudgetAiSidebar.jsx` | แสดงว่าไฟล์อ่านด้วย OCR หรืออ่านไม่ชัด |

ทางเลือก implementation

| ทางเลือก | เหมาะกับ | ข้อดี | ข้อเสีย |
| --- | --- | --- | --- |
| Tesseract local | ระบบภายในที่ไม่อยากส่งเอกสารออกนอกเครื่อง | ควบคุมข้อมูลได้ดี ไม่มีค่า API ต่อหน้า | ต้องติดตั้งภาษาไทยและคุณภาพอาจต่ำกว่า cloud |
| OCRmyPDF + Tesseract | PDF scan จำนวนมาก | ทำ OCR layer ให้ PDF แล้วใช้ `pdf-parse` ต่อได้ | ต้องติดตั้ง binary เพิ่มบน server |
| Google/Azure/AWS OCR | เอกสารราชการ scan คุณภาพหลากหลาย | แม่นยำกว่า โดยเฉพาะตาราง/เอกสารซับซ้อน | มีค่าใช้จ่ายและข้อมูลออกนอกระบบ |
| OpenAI Vision | ต้องการอ่านภาพพร้อมตีความเนื้อหา | เข้าใจ layout และบริบทได้ดี | มีค่าใช้จ่ายและไม่เหมาะกับ indexing เอกสารจำนวนมากโดยตรง |

แนวทางแนะนำสำหรับระบบนี้

1. ระยะเริ่มต้น: เพิ่ม OCR local สำหรับภาพด้วย Tesseract และทำ fallback สำหรับ PDF ที่ไม่มี text
2. ระยะใช้งานจริง: ใช้ OCRmyPDF หรือ Cloud OCR สำหรับ PDF scan เพื่อให้ได้ผลแม่นขึ้น
3. ระยะเพิ่มคุณภาพคำตอบ: เก็บ extracted text แยกเป็น cache เพื่อลดการ OCR ซ้ำทุกครั้งที่ reload
4. ระยะความปลอดภัย: เพิ่มสิทธิ์การ upload, จำกัดขนาดไฟล์, scan malware และ audit log

ตัวอย่าง pseudo flow ใน `documentStore.js`

```js
async function readDocument(filePath) {
  const extension = path.extname(filePath).toLowerCase();

  if (IMAGE_EXTENSIONS.has(extension)) {
    return readImageWithOcr(filePath);
  }

  if (extension === ".pdf") {
    const text = await readPdf(filePath);
    if (text.trim().length >= MIN_PDF_TEXT_LENGTH) return text;
    return readPdfWithOcr(filePath);
  }

  // existing readers: excel, word, text
}
```

ข้อควรออกแบบเพิ่มเติม

- ต้องกำหนด threshold เช่น ถ้า PDF มีข้อความน้อยกว่า 50-100 ตัวอักษร ให้ถือว่าเป็น scan/image PDF
- ควร cache OCR result เช่น `budget-ai/data/ocr-cache/<hash>.txt` เพื่อไม่ต้อง OCR ซ้ำ
- ควรเก็บ source เป็นระดับหน้า เช่น `document.pdf page 3 chunk 2`
- ถ้า OCR confidence ต่ำ ควรแสดง warning ใน UI
- สำหรับภาษาไทยควรทดสอบกับเอกสารจริงหลายแบบ เช่น หนังสือราชการ ตารางงบประมาณ และภาพถ่ายจากมือถือ

## 11. Provider Architecture

```mermaid
flowchart TB
    request[Chat Request] --> resolver[resolveProvider]
    resolver --> auto{provider = auto?}
    auto -->|ใช่| firstReady[เลือก provider แรกที่ enabled และมี API key]
    auto -->|ไม่ใช่| selected[ใช้ provider ที่ผู้ใช้เลือก]
    firstReady --> client[createClient]
    selected --> client
    client --> openai{Provider}
    openai -->|openai| oai[OpenAI SDK]
    openai -->|thaillm| thai[OpenAI-compatible REST API]
    openai -->|anthropic| ant[Anthropic Messages API]
```

Provider ที่รองรับ

| Provider | Key | Default Model |
| --- | --- | --- |
| OpenAI | `OPENAI_API_KEY` | `gpt-4.1-mini` |
| ThaiLLM | `THAILLM_API_KEY` | `openthaigpt-thaillm-8b-instruct-v7.2` |
| Anthropic | `ANTHROPIC_API_KEY` | `claude-haiku-4-5` |

### 11.1 LLM Selection and Capability Map

```mermaid
flowchart LR
    ui["UI เลือก Provider<br/>AUTO / OPENAI / THAILLM / ANTHROPIC"]
    status["/api/budget-ai/status<br/>ตรวจ provider readiness"]
    resolver["llmClient.resolveProvider"]
    keycheck{"Enabled + มี API Key?"}
    prompt["buildPrompt<br/>System + Memory + Document Context + Question"]

    openaiChat["OpenAI Chat<br/>gpt-4.1-mini"]
    thaiChat["ThaiLLM Chat<br/>openthaigpt-thaillm-8b-instruct-v7.2"]
    anthropicChat["Anthropic Messages<br/>claude-haiku-4-5"]
    openaiImage["OpenAI Image<br/>gpt-image-1 หรือ OPENAI_IMAGE_MODEL"]
    openaiTts["OpenAI TTS<br/>tts-1 หรือ OPENAI_TTS_MODEL"]

    answer["คำตอบภาษาไทย<br/>พร้อม model/provider"]
    enrich["ผลลัพธ์เสริม<br/>Chart / Mermaid / Image / Audio"]

    ui --> status --> resolver --> keycheck
    keycheck --> prompt
    prompt --> openaiChat
    prompt --> thaiChat
    prompt --> anthropicChat
    openaiChat --> answer
    thaiChat --> answer
    anthropicChat --> answer
    answer --> enrich
    enrich --> openaiImage
    enrich --> openaiTts
```

### 11.2 LLM และ Model ที่ระบบรองรับ

| ความสามารถ | Provider | Default Model / Endpoint | ใช้ในไฟล์ |
| --- | --- | --- | --- |
| ถามตอบเอกสาร | OpenAI | `gpt-4.1-mini` | `budget-ai/src/llmClient.js` |
| ถามตอบเอกสาร | ThaiLLM | `openthaigpt-thaillm-8b-instruct-v7.2` ผ่าน `/chat/completions` | `budget-ai/src/llmClient.js` |
| ถามตอบเอกสาร | Anthropic | `claude-haiku-4-5` ผ่าน `/messages` | `budget-ai/src/llmClient.js` |
| สร้างภาพ | OpenAI | `gpt-image-1` หรือ `OPENAI_IMAGE_MODEL` | `budget-ai/src/server.js` |
| สร้างเสียง | OpenAI | `tts-1` หรือ `OPENAI_TTS_MODEL` | `budget-ai/src/server.js` |

### 11.3 Library Dependency Map

```mermaid
flowchart TB
    subgraph budgetui["budget-ui package.json"]
        reactLib["react / react-dom"]
        viteLib["vite / @vitejs/plugin-react"]
        antdLib["antd / @ant-design/icons / @ant-design/plots"]
        routeLib["react-router-dom"]
        chartLib["recharts"]
        diagramLib["mermaid"]
        fileLib["xlsx / xlsx-js-style / jspdf / html2canvas"]
        axiosLib["axios"]
        calendarLib["@fullcalendar/*"]
    end

    subgraph budgetai["budget-ai package.json"]
        expressLib["express"]
        corsLib["cors"]
        dotenvLib["dotenv"]
        openaiLib["openai"]
        tesseractLib["tesseract.js"]
        pdfjsLib["pdfjs-dist"]
        canvasLib["canvas"]
        pdfLib["pdf-parse"]
        excelLib["exceljs"]
        wordLib["word-extractor"]
    end

    uiFeature["AI Chat UI"] --> reactLib
    uiFeature --> antdLib
    uiFeature --> routeLib
    uiFeature --> chartLib
    uiFeature --> diagramLib
    aiFeature["AI REST Service"] --> expressLib
    aiFeature --> corsLib
    aiFeature --> dotenvLib
    aiFeature --> openaiLib
    aiFeature --> tesseractLib
    aiFeature --> pdfjsLib
    aiFeature --> canvasLib
    docFeature["Document Reading"] --> pdfLib
    docFeature --> excelLib
    docFeature --> wordLib
```

## 12. External Search Architecture

ระบบรองรับการค้นข้อมูลภายนอกผ่าน `budget-ai` โดย UI จะไม่เรียก search provider โดยตรง เพื่อให้ควบคุม API key, domain allowlist, audit และ policy ได้จาก backend

```mermaid
flowchart TB
    ui["BudgetAiDataPage.jsx<br/>WEB ON/OFF"]
    chat["POST /api/budget-ai/chat<br/>externalSearch: true"]
    server["budget-ai/server.js"]
    internal["documentStore.searchChunks()<br/>Internal Documents"]
    external["externalSearchClient.searchExternal()<br/>External Web Search"]
    brave["Brave Search API"]
    merge["Merge Contexts<br/>Internal + External"]
    llm["llmClient.askLlm()"]
    answer["Answer + Sources"]

    ui --> chat --> server
    server --> internal
    server --> external --> brave
    internal --> merge
    external --> merge
    merge --> llm --> answer --> ui
```

External search config

| Config | Default | ความหมาย |
| --- | --- | --- |
| `EXTERNAL_SEARCH_ENABLED` | `false` | เปิด/ปิดการค้นเว็บภายนอก |
| `EXTERNAL_SEARCH_PROVIDER` | `brave` | search provider |
| `EXTERNAL_SEARCH_LIMIT` | `5` | จำนวนผลค้นหาสูงสุด |
| `EXTERNAL_SEARCH_ALLOWED_DOMAINS` | empty | จำกัด domain ที่อนุญาต เช่น `go.th,budgetbureau.go.th` |
| `BRAVE_SEARCH_API_KEY` | empty | API key สำหรับ Brave Search |

ข้อควรใช้งาน

- เปิด `WEB ON` เฉพาะเมื่อคำถามไม่มีข้อมูลลับ
- ใช้ `EXTERNAL_SEARCH_ALLOWED_DOMAINS` เมื่อต้องการจำกัดเฉพาะเว็บราชการหรือแหล่งที่เชื่อถือได้
- คำตอบที่ใช้เว็บภายนอกจะแสดง source เป็น tag สีเขียวพร้อม URL
- ถ้าไม่ได้ตั้งค่า API key ปุ่ม `WEB ON` ใน UI จะถูก disable

## 13. Deployment Architecture

### Local Development

```mermaid
flowchart LR
    dev[Developer Machine] --> api[budget-api<br/>localhost:3000]
    dev --> ai[budget-ai<br/>localhost:3010]
    dev --> ui[budget-ui<br/>localhost:5173]
    ui --> api
    ui --> ai
```

คำสั่งเริ่มระบบ

```powershell
.\run-budget-services.ps1
```

หรือ

```cmd
run-budget-services.cmd
```

### Production UI ผ่าน Nginx

```mermaid
flowchart LR
    user[User Browser] --> nginx[Nginx<br/>Port 80]
    nginx --> static[budget-ui dist]
    static --> ai[budget-ai API]
    static --> api[budget-api]
```

## 14. Configuration Architecture

| Service | Config | ตัวอย่าง |
| --- | --- | --- |
| `budget-ui` | `VITE_BUDGET_AI_API_URL` | `http://localhost:3010` |
| `budget-ui` | `VITE_API_BASE_URL` | `http://localhost:3000` |
| `budget-ai` | `PORT` | `3010` |
| `budget-ai` | `UPLOAD_DIR` | `upload` |
| `budget-ai` | `LLM_PROVIDER` | `auto` |
| `budget-ai` | `LLM_ENABLED_PROVIDERS` | `openai,thaillm,anthropic` |
| `budget-ai` | `MAX_CONTEXT_CHUNKS` | `8` |
| `budget-ai` | `MAX_UPLOAD_TEXT_CHARS` | `120000` |
| `budget-ai` | `OCR_CACHE_DIR` | `data/ocr-cache` |
| `budget-ai` | `OCR_LANGUAGE` | `tha+eng` |
| `budget-ai` | `OCR_PDF_MAX_PAGES` | `30` |
| `budget-ai` | `OCR_PDF_TEXT_MIN_CHARS` | `80` |
| `budget-ai` | `OCR_PDF_RENDER_SCALE` | `1.8` |
| `budget-ai` | `EXTERNAL_SEARCH_ENABLED` | `false` |
| `budget-ai` | `EXTERNAL_SEARCH_PROVIDER` | `brave` |
| `budget-ai` | `EXTERNAL_SEARCH_LIMIT` | `5` |
| `budget-ai` | `EXTERNAL_SEARCH_ALLOWED_DOMAINS` | empty |
| `budget-ai` | `BRAVE_SEARCH_API_KEY` | empty |

## 15. Security and Operational Notes

- หน้า `/budget-ai-data` อยู่ภายใต้ `ProtectedRoute` ของ UI
- `budget-ai` เปิด `cors()` แบบกว้าง ควรกำหนด allowed origin ใน production
- endpoint เปิด/ปิด provider สามารถเขียนค่า `LLM_ENABLED_PROVIDERS` ลง `.env` ได้ ควรจำกัดสิทธิ์
- เอกสาร upload ควรมีการควบคุมสิทธิ์และตรวจสอบไฟล์เพิ่มเติมก่อน production
- ประวัติสนทนาเก็บเป็น JSON file ไม่ใช่ database จึงเหมาะกับ local หรือ small deployment
- document index อยู่ใน memory เมื่อ restart service ต้อง reload เอกสารใหม่
- retrieval ปัจจุบันเป็น token matching ยังไม่ใช่ vector database หรือ embedding search
- เอกสารรูปภาพต้องเพิ่ม OCR/Vision pipeline ก่อนนำไป chunk และค้นหา
- หากใช้ cloud OCR หรือ vision model ต้องพิจารณาความลับของเอกสารราชการและค่าใช้จ่าย
- การค้นเว็บภายนอกควรเปิดเฉพาะเมื่อจำเป็น และควรใช้ domain allowlist สำหรับข้อมูลทางราชการ

## 16. สรุปโครงสร้างสถาปัตยกรรม

ระบบ Budget AI แยกเป็น 4 ชั้นหลัก

| Layer | ส่วนประกอบ | หน้าที่ |
| --- | --- | --- |
| Presentation Layer | `budget-ui` | แสดงหน้าจอ AI และรับคำสั่งผู้ใช้ |
| AI Application Layer | `budget-ai/server.js` | REST API และ orchestration |
| AI Processing Layer | `documentStore`, `llmClient`, `conversationStore` | retrieval, prompt, LLM call, history |
| Storage/External Layer | `upload`, `data`, OpenAI, ThaiLLM, Anthropic | เอกสาร ข้อมูลประวัติ และ LLM provider |
