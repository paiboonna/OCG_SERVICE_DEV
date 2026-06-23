// src/config/budgetCalendarConfig.js

// ✅ ปีงบประมาณเริ่มต้น
export const DEFAULT_BUDGET_YEAR = "2569";

// ✅ รายการปีงบประมาณสำหรับ Select
export const BUDGET_YEAR_OPTIONS = Array.from({ length: 4 }, (_, index) => {
  const year = String(Number(DEFAULT_BUDGET_YEAR) - index);
  return { value: year, label: year };
});

// ✅ กลุ่มขั้นตอน (Phase Group) สำหรับ Filter / ฟอร์มต่าง ๆ
export const PHASE_GROUPS = [
  "แผนงาน (คำขอ)",
  "แผนงาน (โครงการ)",
  "บริหาร",
  "ติดตามตรวจสอบ",
  "รายงานผลการปฏิบัติราชการ",
];

// ✅ map สีของสถานะ (ใช้ร่วมกับ Table / Calendar / Tag)
export const STATUS_COLOR_MAP = {
  PLANNED: "blue",
  IN_PROGRESS: "orange",
  DONE: "green",
  DELAYED: "red",
};

// ✅ map label ภาษาไทยของสถานะ
export const STATUS_LABEL_MAP = {
  PLANNED: "วางแผน",
  IN_PROGRESS: "กำลังดำเนินการ",
  DONE: "แล้วเสร็จ",
  DELAYED: "ล่าช้า",
};

// ✅ options สำหรับ Select สถานะ (เผื่อใช้ในฟอร์ม / Filter)
export const STATUS_SELECT_OPTIONS = [
  { value: "PLANNED", label: "PLANNED - วางแผน" },
  { value: "IN_PROGRESS", label: "IN_PROGRESS - กำลังดำเนินการ" },
  { value: "DONE", label: "DONE - แล้วเสร็จ" },
  { value: "DELAYED", label: "DELAYED - ล่าช้า" },
];
