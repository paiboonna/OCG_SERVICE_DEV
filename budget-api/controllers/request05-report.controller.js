// controllers/request05-report.controller.js
const axios = require("axios");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
} = require("docx");

/* =======================================================
   Helper Functions
======================================================= */

// ป้องกัน null
const safe = (v) => (v == null ? "" : String(v));

// รูปแบบตัวเงิน
const fmtMoney = (n) => {
  const num = Number(n || 0);
  return Number.isFinite(num)
    ? num.toLocaleString("th-TH", { minimumFractionDigits: 2 })
    : "";
};

// Paragraph helper
const p = (
  text,
  { bold = false, align = AlignmentType.LEFT, size = 28 } = {}
) =>
  new Paragraph({
    alignment: align,
    children: [
      new TextRun({
        text: safe(text),
        font: "TH Sarabun New",
        size,
        bold,
      }),
    ],
  });

/* =======================================================
      ตาราง 7.1 (แผนงาน + ค่าใช้จ่าย)
======================================================= */
function buildTable71(act1List) {
  const rows = [];
  let total = 0;

  // header
  rows.push(
    new TableRow({
      children: [
        new TableCell({
          width: { size: 7000, type: WidthType.DXA },
          children: [p("ภารกิจ", { bold: true, align: AlignmentType.CENTER })],
        }),
        new TableCell({
          width: { size: 2500, type: WidthType.DXA },
          children: [
            p("จำนวนเงิน (บาท)", {
              bold: true,
              align: AlignmentType.CENTER,
            }),
          ],
        }),
      ],
    })
  );

  let act1Index = 0;

  act1List.forEach((act1) => {
    act1Index++;
    const act1No = `${act1Index}`;

    // ACT1
    rows.push(
      new TableRow({
        children: [
          new TableCell({
            children: [p(`${act1No} ${safe(act1.act1)}`, { bold: true })],
          }),
          new TableCell({ children: [p("")] }),
        ],
      })
    );

    let act2Index = 0;

    act1.act2_list?.forEach((act2) => {
      act2Index++;
      const act2No = `${act1No}.${act2Index}`;

      // ACT2
      rows.push(
        new TableRow({
          children: [
            new TableCell({
              children: [p(`${act2No} ${safe(act2.act2)}`)],
            }),
            new TableCell({ children: [p("")] }),
          ],
        })
      );

      let act3Index = 0;

      act2.act3_list?.forEach((act3) => {
        act3Index++;
        const act3No = `${act2No}.${act3Index}`;
        const amount = Number(act3.total_amount || 0);

        if (!isNaN(amount) && amount > 0) total += amount;

        // ACT3
        rows.push(
          new TableRow({
            children: [
              new TableCell({
                children: [p(`   ${act3No} ${safe(act3.act3)}`)],
              }),
              new TableCell({
                children: [
                  p(amount > 0 ? fmtMoney(amount) : "", {
                    align: AlignmentType.RIGHT,
                  }),
                ],
              }),
            ],
          })
        );
      });
    });
  });

  // รวมทั้งสิ้น
  rows.push(
    new TableRow({
      children: [
        new TableCell({
          children: [
            p("รวมทั้งสิ้น", {
              bold: true,
              align: AlignmentType.CENTER,
            }),
          ],
        }),
        new TableCell({
          children: [
            p(fmtMoney(total), {
              bold: true,
              align: AlignmentType.RIGHT,
            }),
          ],
        }),
      ],
    })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 1 },
      bottom: { style: BorderStyle.SINGLE, size: 1 },
      left: { style: BorderStyle.SINGLE, size: 1 },
      right: { style: BorderStyle.SINGLE, size: 1 },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
      insideVertical: { style: BorderStyle.SINGLE, size: 1 },
    },
  });
}

/* =======================================================
      ตาราง 7.2 (Gantt + ไตรมาส + จำนวนเงินใต้ ↔)
======================================================= */
/* =======================================================
      ตาราง 7.2 (Gantt + ไตรมาสบนเดือน + ลูกศรตามช่วงวันที่)
======================================================= */
function buildGanttTable(act1List) {
  const rows = [];
  const flat = [];

  // helper: แปลงวันที่ → index เดือนในปีงบประมาณ (ต.ค.–ก.ย. = 0–11)
  const getFiscalMonthIndex = (dateStr) => {
    if (!dateStr) return -1;
    const dt = new Date(dateStr);
    if (isNaN(dt)) return -1;
    const m = dt.getMonth() + 1; // 1-12

    switch (m) {
      case 10: return 0;  // ต.ค.
      case 11: return 1;  // พ.ย.
      case 12: return 2;  // ธ.ค.
      case 1:  return 3;  // ม.ค.
      case 2:  return 4;  // ก.พ.
      case 3:  return 5;  // มี.ค.
      case 4:  return 6;  // เม.ย.
      case 5:  return 7;  // พ.ค.
      case 6:  return 8;  // มิ.ย.
      case 7:  return 9;  // ก.ค.
      case 8:  return 10; // ส.ค.
      case 9:  return 11; // ก.ย.
      default: return -1;
    }
  };

  /* ------------------ Flatten data ------------------ */
  let act1Index = 0;

  act1List.forEach((act1) => {
    act1Index++;
    const act1No = `${act1Index}`;

    flat.push({
      level: 1,
      label: act1No,
      text: safe(act1.act1),
      months: {},
      total_amount: 0,
      fromIndex: -1,
      toIndex: -1,
    });

    let act2Index = 0;

    act1.act2_list?.forEach((act2) => {
      act2Index++;
      const act2No = `${act1No}.${act2Index}`;

      flat.push({
        level: 2,
        label: act2No,
        text: safe(act2.act2),
        months: {},
        total_amount: 0,
        fromIndex: -1,
        toIndex: -1,
      });

      let act3Index = 0;

      act2.act3_list?.forEach((act3) => {
        act3Index++;
        const act3No = `${act2No}.${act3Index}`;

        const months = {
          oct: Number(act3.oct_amount || 0),
          nov: Number(act3.nov_amount || 0),
          dec: Number(act3.dec_amount || 0),
          jan: Number(act3.jan_amount || 0),
          feb: Number(act3.feb_amount || 0),
          mar: Number(act3.mar_amount || 0),
          apr: Number(act3.apr_amount || 0),
          may: Number(act3.may_amount || 0),
          jun: Number(act3.jun_amount || 0),
          jul: Number(act3.jul_amount || 0),
          aug: Number(act3.aug_amount || 0),
          sep: Number(act3.sep_amount || 0),
        };

        const total =
          Object.values(months).reduce((s, v) => s + v, 0) ||
          Number(act3.total_amount || 0);

        const fromIndex = getFiscalMonthIndex(act3.from_date);
        const toIndex = getFiscalMonthIndex(act3.to_date);

        flat.push({
          level: 3,
          label: act3No,
          text: safe(act3.act3),
          months,
          total_amount: total,
          fromIndex,
          toIndex,
        });
      });
    });
  });

  /* ------------------ Header 2 แถว ------------------ */
  // แถวที่ 1: ไตรมาส (ครอบ 3 เดือน)
  rows.push(
    new TableRow({
      children: [
        new TableCell({
          rowSpan: 2,
          width: { size: 5000, type: WidthType.DXA },
          children: [
            p("ประเภทรายจ่าย / ภารกิจ", {
              bold: true,
              align: AlignmentType.CENTER,
            }),
          ],
        }),
        new TableCell({
          rowSpan: 2,
          width: { size: 1800, type: WidthType.DXA },
          children: [
            p("รวมเงิน (บาท)", {
              bold: true,
              align: AlignmentType.CENTER,
            }),
          ],
        }),

        new TableCell({
          columnSpan: 3,
          children: [
            p("ไตรมาส 1", { bold: true, align: AlignmentType.CENTER }),
          ],
        }),
        new TableCell({
          columnSpan: 3,
          children: [
            p("ไตรมาส 2", { bold: true, align: AlignmentType.CENTER }),
          ],
        }),
        new TableCell({
          columnSpan: 3,
          children: [
            p("ไตรมาส 3", { bold: true, align: AlignmentType.CENTER }),
          ],
        }),
        new TableCell({
          columnSpan: 3,
          children: [
            p("ไตรมาส 4", { bold: true, align: AlignmentType.CENTER }),
          ],
        }),
      ],
    })
  );

  // แถวที่ 2: เดือน ต.ค.–ก.ย.
  rows.push(
    new TableRow({
      children: [
        ...[
          "ต.ค.",
          "พ.ย.",
          "ธ.ค.",
          "ม.ค.",
          "ก.พ.",
          "มี.ค.",
          "เม.ย.",
          "พ.ค.",
          "มิ.ย.",
          "ก.ค.",
          "ส.ค.",
          "ก.ย.",
        ].map(
          (m) =>
            new TableCell({
              width: { size: 800, type: WidthType.DXA },
              children: [p(m, { bold: true, align: AlignmentType.CENTER })],
            })
        ),
      ],
    })
  );

  /* ------------------ สร้างเซลล์เดือน ------------------ */
  // showArrow = true เฉพาะเดือนที่อยู่ระหว่าง from_date → to_date
  const makeMonthCell = (amountValue, showArrow) => {
    const amount = Number(amountValue || 0);
    const hasAmount = amount > 0;

    const children = [];

    // ลูกศรตามช่วง from_date/to_date
    if (showArrow) {
      children.push(
        new TextRun({
          text: "↔",
          font: "TH Sarabun New",
          size: 24,
        })
      );
    }

    if (hasAmount) {
      children.push(
        new TextRun({
          text: fmtMoney(amount),
          font: "TH Sarabun New",
          size: 22,
          break: showArrow, // ถ้ามีลูกศร ให้ขึ้นบรรทัดใหม่
        })
      );
    }

    return new TableCell({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children,
        }),
      ],
    });
  };

  /* ------------------ สร้างแถวข้อมูล ------------------ */
  flat.forEach((item) => {
    const m = item.months || {};

    const monthValues = [
      m.oct,
      m.nov,
      m.dec,
      m.jan,
      m.feb,
      m.mar,
      m.apr,
      m.may,
      m.jun,
      m.jul,
      m.aug,
      m.sep,
    ];

    const fromIdx =
      typeof item.fromIndex === "number" && item.fromIndex >= 0
        ? item.fromIndex
        : -1;
    const toIdx =
      typeof item.toIndex === "number" && item.toIndex >= 0
        ? item.toIndex
        : -1;

    rows.push(
      new TableRow({
        children: [
          // ชื่อภารกิจ
          new TableCell({
            children: [
              p(`${item.label} ${item.text}`, {
                bold: item.level === 1,
              }),
            ],
          }),

          // รวมเงินทั้งแถว
          new TableCell({
            children: [
              p(
                item.total_amount > 0 ? fmtMoney(item.total_amount) : "",
                { align: AlignmentType.RIGHT }
              ),
            ],
          }),

          // เดือน ต.ค.–ก.ย.
          ...monthValues.map((val, idx) => {
            const showArrow =
              fromIdx >= 0 &&
              toIdx >= 0 &&
              idx >= fromIdx &&
              idx <= toIdx;
            return makeMonthCell(val, showArrow);
          }),
        ],
      })
    );
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 1 },
      bottom: { style: BorderStyle.SINGLE, size: 1 },
      left: { style: BorderStyle.SINGLE, size: 1 },
      right: { style: BorderStyle.SINGLE, size: 1 },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
      insideVertical: { style: BorderStyle.SINGLE, size: 1 },
    },
  });
}


/* =======================================================
   MAIN EXPORT FUNCTION
======================================================= */
async function exportRequest05ReportDoc(req, res) {
  try {
    const { budget_year, budget_request_id } = req.params;

    const apiUrl = `http://localhost:${process.env.PORT || 3000}/api/request05/${budget_year}/${budget_request_id}`;
    const { data } = await axios.get(apiUrl);

    if (!data?.length) {
      return res.status(404).json({ error: "ไม่พบข้อมูล" });
    }

    const root = data[0];
    const plan = root.plans?.[0] || {};
    const product = plan.products?.[0] || {};
    const mainAct = product.main_activities?.[0] || {};
    const subAct = mainAct.sub_activities?.[0] || {};
    const org = subAct.orgs?.[0] || {};
    const request = org.requests?.[0] || {};

    const act1List = request.act1_list || [];

    // ข้อมูลลายเซ็นจาก JSON
    const nameGov = safe(request.name_export_gov);
    const posGov = safe(request.position_export_gov);
    const nameBudget = safe(request.name_export_budget);
    const posBudget = safe(request.position_export_budget);

    // ปี พ.ศ. สำหรับแสดงในช่องลายเซ็น: พ.ศ./68
    const yearShort = String(budget_year || "").slice(-2) || "";
    //const yearLabel = yearShort ? `พ.ศ./${yearShort}` : "";
    const yearLabel = yearShort ? `พ.ย./68` : "";

    /* ---------- Header ---------- */
    const headerLeft = p(
      `รายละเอียดงบประมาณประจำปีงบประมาณ ${budget_year} ของหน่วย ${safe(
        org.org_name
      )}`,
      { align: AlignmentType.CENTER, bold: true, size: 32 }
    );

    const headerRight = p(`สปช.05 (คำของบประมาณรายจ่ายประจำปี)`, {
      align: AlignmentType.RIGHT,
      size: 26,
    });

    /* ---------- บล็อกลงชื่อ (ใช้เส้นเซ็นจริง + ปีอัตโนมัติ) ---------- 
    function buildSignatureBlock(nameGov, posGov, nameBudget, posBudget, yearText) {
      return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE },
          bottom: { style: BorderStyle.NONE },
          left: { style: BorderStyle.NONE },
          right: { style: BorderStyle.NONE },
          insideHorizontal: { style: BorderStyle.NONE },
          insideVertical: { style: BorderStyle.NONE },
        },
        rows: [
          new TableRow({
            children: [
              // ด้านซ้าย
              new TableCell({
                children: [
                  p("ลงชื่อ", { align: AlignmentType.CENTER }),
                  p("_______________________________", {
                    align: AlignmentType.CENTER,
                  }), // เส้นเซ็นจริง
                  p(`( ${nameGov} )`, { align: AlignmentType.CENTER }),
                  p(posGov, { align: AlignmentType.CENTER }),
                  p(yearText, { align: AlignmentType.CENTER, size: 22 }),
                ],
              }),
              // ด้านขวา
              new TableCell({
                children: [
                  p("ตรวจถูกต้อง", {
                    align: AlignmentType.CENTER,
                    bold: true,
                  }),
                  p("ลงชื่อ", { align: AlignmentType.CENTER }),
                  p("_______________________________", {
                    align: AlignmentType.CENTER,
                  }), // เส้นเซ็นจริง
                  p(`( ${nameBudget} )`, { align: AlignmentType.CENTER }),
                  p(posBudget, { align: AlignmentType.CENTER }),
                  p(yearText, { align: AlignmentType.CENTER, size: 22 }),
                ],
              }),
            ],
          }),
        ],
      });
    }*/
    // บล็อกลงชื่อ ตามรูปตัวอย่าง
    function buildSignatureBlock(nameGov, posGov, nameBudget, posBudget, yearText) {
      return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE },
          bottom: { style: BorderStyle.NONE },
          left: { style: BorderStyle.NONE },
          right: { style: BorderStyle.NONE },
          insideHorizontal: { style: BorderStyle.NONE },
          insideVertical: { style: BorderStyle.NONE },
        },
        rows: [
          new TableRow({
            children: [
              // ด้านซ้าย
              new TableCell({
                children: [
                  p("ลงชื่อ..............................................................", {
                    align: AlignmentType.CENTER,
                  }),
                  p(`( ${nameGov} )`, { align: AlignmentType.CENTER }),
                  p(posGov, { align: AlignmentType.CENTER }),
                  p(yearText, { align: AlignmentType.CENTER, size: 22 }),
                ],
              }),
              // ด้านขวา
              new TableCell({
                children: [
                  p("ตรวจถูกต้อง", {
                    align: AlignmentType.CENTER,
                    bold: true,
                  }),
                  p("ลงชื่อ..............................................................", {
                    align: AlignmentType.CENTER,
                  }),
                  p(`( ${nameBudget} )`, { align: AlignmentType.CENTER }),
                  p(posBudget, { align: AlignmentType.CENTER }),
                 
                                    
                  p(yearText, { align: AlignmentType.CENTER, size: 22 }),
                ],
              }),
            ],
          }),
        ],
      });
    }


    /* ---------- เนื้อหาอื่น ๆ (สามารถเติมได้ตามของเดิม) ---------- */

    const part1 = [
      p(
        `แผนงาน ${safe(plan.plan_no)} ${safe(plan.plan_name)}`
      ),
      p(
        `ผลผลิต/โครงการ ${safe(product.product_no)} ${safe(
          product.product_name
        )}`
      ),
      p(
        `กิจกรรมหลัก ${safe(mainAct.main_activity_no)} ${safe(
          mainAct.main_activity_name
        )}`
      ),
      p(
        `กิจกรรมรอง ${safe(subAct.sub_activity_no)} ${safe(
          subAct.sub_activity_name
        )}`
      ),
      p(`รายการ ${safe(request.request_name)}`),
      p(""),

      p("1. หลักการและเหตุผลความจำเป็น", { bold: true }),
      p(safe(request.principle)),

      p("2. เป้าหมายการดำเนินการ", { bold: true }),
      p(safe(request.taget)),

      p("3. ตัวชี้วัดและค่าเป้าหมาย", { bold: true }),
      p(
        `ตัวชี้วัดหลัก: ${safe(
          request.indicator_name
        )}  เป้าหมาย: ${safe(request.target_main_ind)}`
      ),

      p("4. การดำเนินการที่ผ่านมา", { bold: true }),
      p(safe(request.process_previous)),

      p("5. การดำเนินการปีที่ขอ", { bold: true }),
      p(safe(request.process_year)),

      p("6. ผลที่คาดว่าจะได้รับ", { bold: true }),
      p(safe(request.expected_results)),
      p(""),
    ];

    const table71 = buildTable71(act1List);
    const table72 = buildGanttTable(act1List);

    /* ---------- Document: แยกเป็น 2 หน้า (2 sections) ---------- */
    const pageProps = {
      page: {
        size: {
          width: 16840,
          height: 11900,
          orientation: "landscape",
        },
        margin: { top: 720, right: 720, bottom: 720, left: 720 },
      },
    };

    {/* 
    const doc = new Document({
      sections: [
        // หน้า 1 : เนื้อหา + ตาราง
        {
          properties: pageProps,
          children: [
            headerRight,
            headerLeft,
            p(""),
            ...part1,
            p("7. แผนการดำเนินงาน และงบประมาณ", { bold: true }),
            p("7.1 ค่าใช้จ่าย", { bold: true }),
            table71,
            p(""),
            p("7.2 แผนการดำเนินงานตามไตรมาส", { bold: true }),
            table72,
          ],
        },
        // หน้า 2 : ช่องลงชื่อ
        {
          properties: pageProps,
          children: [
            p(""), p(""), p(""), // เว้นด้านบนเล็กน้อย
            buildSignatureBlock(
              nameGov,
              posGov,
              nameBudget,
              posBudget,
              yearLabel
            ),
          ],
        },
      ],
    });
*/}
    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              size: {
                width: 16840,
                height: 11900,
                orientation: "landscape",
              },
              margin: { top: 720, right: 720, bottom: 720, left: 720 },
            },
          },
          children: [
            headerRight,
            headerLeft,
            p(""),
            ...part1,

            p("7. แผนการดำเนินงาน และงบประมาณ", { bold: true }),
            p("7.1 ค่าใช้จ่าย", { bold: true }),
            table71,

            p(""),
            p("7.2 แผนการดำเนินงาน/การใช้จ่ายงบประมาณ", { bold: true }),
            table72,

            p(""), p(""), // เว้นบรรทัดเล็กน้อย
            buildSignatureBlock(
              nameGov,
              posGov,
              nameBudget,
              posBudget,
              yearLabel
            ),
          ],
        },
      ],
    });




    const buffer = await Packer.toBuffer(doc);

    res.setHeader(
      "Content-Disposition",
      `attachment; filename=request05_${budget_year}_${budget_request_id}.docx`
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );

    res.send(buffer);
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({ error: err.message });
  }
}

module.exports = { exportRequest05ReportDoc };
