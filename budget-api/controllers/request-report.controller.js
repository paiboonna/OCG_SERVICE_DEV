// controllers/request-report.controller.js
const axios = require('axios');
const archiver = require('archiver');
const { getConnection } = require('../db');
const {
  Document,
  Packer,
  Paragraph,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  TextRun
} = require('docx');

// ✅ ดึง cost_form ที่มีจริงของคำขอ
async function getAvailableCostForms(budget_year, budget_request_id) {
  let conn;
  try {
    conn = await getConnection();
    const sql = `
      SELECT DISTINCT rc.COST_FORM
      FROM VIEW_REQUEST_PROC_COST rp
      JOIN T_BUDGET_REQUEST_DETAIL_COST rdc
        ON rp.BUDGET_REQUEST_DETAIL_ACT_ID = rdc.BUDGET_REQUEST_DETAIL_ACT_ID
      JOIN TM_RTARF_COST rc
        ON rdc.RTARF_COST_ID = rc.COST_ID
      WHERE rp.BUDGET_YEAR = :budget_year
        AND rp.BUDGET_REQUEST_ID = :budget_request_id
        AND rc.COST_FORM IS NOT NULL
      ORDER BY rc.COST_FORM
    `;
    const rs = await conn.execute(sql, { budget_year, budget_request_id });
    // คืน array เช่น ["21","22","23"]
    return rs.rows.map(r => String(r.COST_FORM));
  } finally {
    if (conn) try { await conn.close(); } catch {}
  }
}

// ✅ แปลงข้อมูลเป็น DOCX buffer
async function makeDocBuffer({ data, budget_year, budget_request_id, cost_form }) {

  // ✅ ส่วนหัวรายงาน
 /* const headerParagraphs = [
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [ new TextRun({ text: `สปช.05-${cost_form}`, bold: true, size: 28 }) ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [ new TextRun({ text: 'รายละเอียดงบประมาณค่าใช้สอย', bold: true, size: 32 }) ]
    }),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [ new TextRun({ text: 'หมวดค่าใช้จ่าย: ค่าตอบแทน/ค่าใช้สอย', size: 28 }) ]
    }),
  ];
  */
    const headerParagraphs = [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [ new TextRun({ text: `สปช.05-${cost_form}`, bold: true, size: 28 }) ]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({ text: `รายละเอียดงบประมาณ` + getBudgetDetailText(cost_form), bold: true, size: 32 })
        ]
      }),
      /*
      new Paragraph({
        alignment: AlignmentType.LEFT,
        children: [
          new TextRun({ text: 'หมวดค่าใช้จ่าย: ค่าตอบแทน/ค่าใช้สอย', size: 28 })
        ]
      }),
      */
    ];



  // ✅ หัวคอลัมน์
  const tableRows = [
    new TableRow({
      children: [
        headerCell('ลำดับ', 8),
        headerCell('รายการ', 25),
        headerCell('หน่วยนับ', 10),
        headerCell('จำนวน', 10),
        headerCell('อัตรา/ราคาต่อหน่วย', 12),
        headerCell('จำนวนวัน', 10),
        headerCell('จำนวนเงิน', 15),
        headerCell('หมายเหตุ', 10)
      ]
    })
  ];

  // ✅ loop ข้อมูล hierarchical
  let act1Index = 0;
  data.forEach(yearItem => {
    yearItem.requests.forEach(reqItem => {
      reqItem.act1_list.forEach(act1 => {
        act1Index++;
        const act1Order = `${act1Index}`;

        tableRows.push(new TableRow({
          children: [
            cell(act1Order, 8),
            cell(act1.act1, 25),
            emptyCell(10),
            emptyCell(10),
            emptyCell(12),
            emptyCell(10),
            emptyCell(15),
            emptyCell(10)
          ]
        }));

        let act2Index = 0;
        act1.act2_list.forEach(act2 => {
          act2Index++;
          const act2Order = `${act1Order}.${act2Index}`;

          tableRows.push(new TableRow({
            children: [
              emptyCell(8),
              cell(`${act2Order} ${act2.act2}`, 25),
              emptyCell(10),
              emptyCell(10),
              emptyCell(12),
              emptyCell(10),
              emptyCell(15),
              emptyCell(10)
            ]
          }));

          let act3Index = 0;
          act2.act3_list.forEach(act3 => {
            act3Index++;
            const act3Order = `${act2Order}.${act3Index}`;

            tableRows.push(new TableRow({
              children: [
                emptyCell(8),
                cell(`  ${act3Order} ${act3.act3}`, 25),
                emptyCell(10),
                emptyCell(10),
                emptyCell(12),
                emptyCell(10),
                emptyCell(15),
                emptyCell(10)
              ]
            }));

            // COST
            act3.costs.forEach(cost => {
              tableRows.push(new TableRow({
                children: [
                  emptyCell(8),
                  cell(`    - ${cost.cost_name}`, 25),
                  //cellCenter(cost.rc_cost_unit || '', 10),// 
                  cellCenter(cost.cost_unit_name || '', 10),
                  cellRight(cost.quantity, 10),
                  cellRight(formatNumber(cost.cost_amount), 12),
                  cellRight(cost.multiplier, 10),
                  cellRight(formatNumber(cost.amount_total), 15),
                  emptyCell(10)
                ]
              }));
            });
          });
        });


        // ✅ แถวสรุป ACT1 จาก act1.act1_total[0]
      const summary = Array.isArray(act1.act1_total) ? act1.act1_total[0] : null;
      if (summary && summary.act1_total_text) {
        tableRows.push(
          new TableRow({
            children: [
              emptyCell(8),                                    // ลำดับ
              cellBold(summary.act1_total_text, 25),           // "รวม ...."
              emptyCell(10),                                   // หน่วย
              emptyCell(10),                                   // จำนวน
              emptyCell(12),                                   // อัตรา/หน่วย
              emptyCell(10),                                   // จำนวนวัน
              cellRightBold(                                   // จำนวนเงิน (ชิดขวา หนา)
                (Number(summary.act1_total_amount || 0))
                  .toLocaleString('th-TH', { minimumFractionDigits: 2 }),
                15
              ),
              emptyCell(10)                                    // หมายเหตุ
            ]
          })
        );
      }



      });


      // … ภายใน yearItem.requests.forEach(reqItem => { … })

// ✅ แถวสรุปทั้ง Request (รองรับทั้งวางใน reqItem หรือ yearItem)
const reqTotalFromReq =
  Array.isArray(reqItem.request_total) ? reqItem.request_total[0] : null;
const reqTotalFromYear =
  Array.isArray(yearItem.request_total) ? yearItem.request_total[0] : null;

const reqTotal = reqTotalFromReq || reqTotalFromYear;

if (reqTotal && reqTotal.request_total_text) {
  tableRows.push(
    new TableRow({
      children: [
        emptyCell(8),                                   // ลำดับ
       // cellBold(reqTotal.request_total_text, 25),      // "รวมทั้งสิ้น"
       cellBold('รวม' + getBudgetDetailText(cost_form) +'ทั้งสิ้น', 25),      // "รวมทั้งสิ้น"
        emptyCell(10),                                  // หน่วย
        emptyCell(10),                                  // จำนวน
        emptyCell(12),                                  // อัตรา/หน่วย
        emptyCell(10),                                  // จำนวนวัน
        cellRightBold(
          Number(reqTotal.request_total_amount || 0)
            .toLocaleString('th-TH', { minimumFractionDigits: 2 }),
          15
        ),                                              // จำนวนเงิน (ชิดขวา หนา)
        emptyCell(10),                                  // หมายเหตุ
      ],
    })
  );
}



    });
  });

// ✅ สร้าง DOCX
const doc = new Document({
    
  styles: {
    default: {
      heading1: {
        run: {
          font: "TH Sarabun New",
          size: 20,
        },
        paragraph: {
          alignment: AlignmentType.CENTER,
        },
      },
      document: {
        run: {
          font: "TH Sarabun New",
          size: 18, // ค่า default ทุกข้อความ
        },
        paragraph: {
          alignment: AlignmentType.LEFT,
        },
      },
    },
  },

    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 300, bottom: 720, left: 300 },
            size: { orientation: "landscape" }
          }
        },
        children: [
          ...headerParagraphs,
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows
          }),

        // เพิ่มเว้นบรรทัดเล็กน้อยก่อนบล็อกลายเซ็น (ถ้าต้องการ)
        new Paragraph({ text: '' }),
        new Paragraph({ text: '' }),

        // ⛳ ลายเซ็นด้านล่างขวา
        signatureBlock(),
 
        ]
      }
    ]
  });

  return await Packer.toBuffer(doc);
}


// ✅ ออกรายงานเดี่ยว (มี cost_form)
async function exportRequestReportDoc(req, res) {
  const { budget_year, budget_request_id, cost_form } = req.params;

  if (!cost_form) {
    return res.status(400).json({ error: "ต้องระบุ cost_form" });
  }

  const apiUrl = `http://localhost:${process.env.PORT || 3000}/api/request/${budget_year}/${budget_request_id}/${cost_form}`;
  const { data } = await axios.get(apiUrl);

  if (!data?.length) {
    return res.status(404).json({ error: "ไม่พบข้อมูลรายงาน" });
  }

  const buffer = await makeDocBuffer({ data, budget_year, budget_request_id, cost_form });

  res.setHeader('Content-Disposition', `attachment; filename=request_report_${budget_year}_${budget_request_id}_cf${cost_form}.docx`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.send(buffer);
}

// ✅ ออกรายงาน ZIP (หลาย cost_form)
async function exportRequestReportZip(req, res) {
  const { budget_year, budget_request_id } = req.params;

  let forms = await getAvailableCostForms(budget_year, budget_request_id);
  const valid = ['21', '22', '23'];
  forms = forms.filter(f => valid.includes(f));

  if (!forms.length) {
    return res.status(404).json({ error: 'ไม่พบ cost_form สำหรับคำขอนี้' });
  }

  const archive = archiver('zip', { zlib: { level: 9 } });
  res.setHeader('Content-Disposition', `attachment; filename=request_reports_${budget_year}_${budget_request_id}.zip`);
  res.setHeader('Content-Type', 'application/zip');
  archive.pipe(res);

  for (const cf of forms) {
    const apiUrl = `http://localhost:${process.env.PORT || 3000}/api/request/${budget_year}/${budget_request_id}/${cf}`;
    const { data } = await axios.get(apiUrl);

    if (!data?.length) continue;

    const buffer = await makeDocBuffer({ data, budget_year, budget_request_id, cost_form: cf });
    archive.append(buffer, { name: `request_report_${budget_year}_${budget_request_id}_cf${cf}.docx` });
  }

  await archive.finalize();
}

/* ------------------ Helpers ------------------ */
//const { Paragraph, TableCell, WidthType, AlignmentType, TextRun } = require('docx');

function cellBold(text, widthPercent = 10, align = AlignmentType.LEFT) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    children: [
      new Paragraph({
        alignment: align,
        children: [ new TextRun({ text: String(text ?? ''), bold: true }) ]
      })
    ],
  });
}


function getBudgetDetailText(cf) {
  const map = {
    '21': 'ค่าตอบแทน',
    '22': 'ค่าใช้สอย',
    '23': 'ค่าวัสดุ'
  };
  return map[String(cf)] || 'รายละเอียดงบประมาณค่าใช้จ่าย';
}


function cellRightBold(text, widthPercent = 10) {
  return cellBold(text, widthPercent, AlignmentType.RIGHT);
}

// ⛳ ลายเซ็นมุมขวาล่าง (ตาราง 2 คอลัมน์: ซ้ายเว้นที่, ขวาเป็นข้อความลายเซ็น)
const { BorderStyle } = require('docx'); // ถ้าไม่ได้ import มาก่อน ให้เพิ่มบรรทัดนี้

function signatureBlock() {
  const noBorder = {
    top:    { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left:   { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right:  { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  };

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: BorderStyle.NONE,
      bottom: BorderStyle.NONE,
      left: BorderStyle.NONE,
      right: BorderStyle.NONE,
      insideH: BorderStyle.NONE,
      insideV: BorderStyle.NONE,
    },
    rows: [
      new TableRow({
        children: [
          // คอลัมน์ซ้ายเว้นที่ (ประมาณ 70%)
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            borders: noBorder,
            children: [ new Paragraph('') ],
          }),
          // คอลัมน์ขวาเป็นลายเซ็น (ประมาณ 30%)
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            borders: noBorder,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [ new TextRun({ text: 'ตรวจถูกต้อง\t\t', bold: true }) ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [ new TextRun({ text: '(ลงชื่อ)..........................................................' }) ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [ new TextRun({ text: '(..............................................................)' }) ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [ new TextRun({ text: 'ตำแหน่ง.........................................................' }) ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [ new TextRun({ text: 'วันที่ ....../....../......\t' }) ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}


function headerCell(text, widthPercent) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    children: [ new Paragraph({ text, alignment: AlignmentType.CENTER }) ]
  });
}


function cell(text, widthPercent) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    children: [ new Paragraph(String(text ?? '')) ]
  });
}



function cellRight(text, widthPercent = 10) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    children: [ new Paragraph({ text: String(text ?? ''), alignment: AlignmentType.RIGHT }) ]
  });
}



function cellCenter(text, widthPercent) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    children: [ new Paragraph({ text: String(text ?? ''), alignment: AlignmentType.CENTER }) ]
  });
}


function emptyCell(widthPercent) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    children: [ new Paragraph('') ]
  });
}

function formatNumber(num) {
  return num ? Number(num).toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '';
}

module.exports = {
  exportRequestReportDoc,
  exportRequestReportZip
};
