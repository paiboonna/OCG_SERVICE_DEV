// controllers/budget-report.controller.js
const axios = require('axios');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,       // ✅ เพิ่มบรรทัดนี้
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
} = require('docx');

async function exportBudgetReportDoc(req, res) {
  const { budget_year, budget_request_id, cost_form } = req.params;

  // 🛑 ตรวจสอบว่ามีการส่ง cost_form มาหรือไม่
  if (!cost_form) {
    return res.status(400).json({
      error: 'ไม่สามารถสร้างรายงานได้'
    });
  }

   // 🛑 ตรวจสอบ parameter cost_form ก่อน
  const validCostForms = ['21', '22', '23','24','25'];
  if (cost_form && !validCostForms.includes(cost_form)) {
    return res.status(400).json({
      error: `ไม่สามารถสร้างรายงานได้: cost_form "${cost_form}" ไม่มีข้อมูล `
    });
  }

  try {
    const apiUrl = `http://localhost:${process.env.PORT || 3000}/api/budget/${budget_year}/${budget_request_id}${cost_form ? `/${cost_form}` : ''}`;
    console.log('📡 Fetching data from', apiUrl);
    const response = await axios.get(apiUrl);
    const data = response.data;

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'ไม่พบข้อมูลสำหรับสร้างรายงาน' });
    }

  // 📌 Map cost_form → ชื่อหมวด
    const costFormMap = {
      '21': 'ค่าตอบแทนค่าใช้สอย',
      '22': 'ค่าใช้สอย',
      '23': 'ค่าวัสดุ'
    };
    const costFormName = costFormMap[cost_form] || 'งบประมาณ';
    const reportCode = cost_form ? `สปช.05-${cost_form}` : 'สปช.05-22';

    // 🧮 Grand Total ทั้งเอกสาร
    let grandTotal = 0;
    data.forEach(yearItem => {
        yearItem.requests.forEach(reqItem => {
          reqItem.act1_list.forEach(act1 => {
            act1.act2_list.forEach(act2 => {
              act2.act3_list.forEach(act3 => {
                act3.costs.forEach(cost => {
                  grandTotal += Number(cost.amount_total) || 0;
                });
              });
            });
          });
        });
      });

    // 🧾 ส่วนหัวตาราง
    const tableRows = [
      new TableRow({
        children: [
        headerCell('ลำดับ', 8),
        headerCell('รายการ', 25),
        headerCell('หน่วยนับ', 10),
        headerCell('จำนวน', 10),
        headerCell('อัตรา/ราคาต่อหน่วย\n(บาท)', 12),
        headerCell('จำนวนวัน\n(ถ้ามี)', 10),
        headerCell('จำนวนเงิน\n(บาท)', 15),
        headerCell('หมายเหตุ', 10),
      ]
      })
    ];

   // 📌 วน loop act1 → act2 → act3 → cost
    let act1Index = 0;
    data.forEach(yearItem => {
      yearItem.requests.forEach(reqItem => {
        reqItem.act1_list.forEach(act1 => {
          act1Index++;
          const act1Order = `${act1Index}`;

          // 🟡 สะสมยอดรวม ACT1
          let act1Total = 0

          // ACT1 Row
          tableRows.push(
            new TableRow({
              children: [
                cellCenter(act1Order),
                cellCenter(act1.act1),
                emptyCell(), emptyCell(), emptyCell(), emptyCell(), emptyCell(), emptyCell()
              ]
            })
          );

          // ACT2 Loop
          let act2Index = 0;
          act1.act2_list.forEach(act2 => {
            act2Index++;
            const act2Order = `${act1Order}.${act2Index}`;

            tableRows.push(
              new TableRow({
                children: [
                  cell(''),
                  cell(`${act2Order +' ' + act2.act2}`),
                  emptyCell(), emptyCell(), emptyCell(), emptyCell(), emptyCell(), emptyCell()
                ]
              })
            );

            // ACT3 Loop
            let act3Index = 0;
            act2.act3_list.forEach(act3 => {
              act3Index++;
              const act3Order = `${act2Order}.${act3Index}`;

              tableRows.push(
                new TableRow({
                  children: [
                    cell(''),
                    cell(`${'  ' + act3Order +' '+ act3.act3}`),
                    emptyCell(), emptyCell(), emptyCell(), emptyCell(), emptyCell(), emptyCell()
                  ]
                })
              );

              // COST Loop
              act3.costs.forEach(cost => {

                 const amount = Number(cost.amount_total) || 0;
                  act1Total += amount;   // 🟡 รวมยอด ACT1

                tableRows.push(
                  /*new TableRow({
                    children: [
                      emptyCell(),
                      cell(`${'    - ' + cost.cost_name}`),
                      cell(''),
                      cell(cost.quantity, AlignmentType.RIGHT),
                      cell(formatNumber(cost.cost_amount), AlignmentType.RIGHT),
                      cell(cost.multiplier, AlignmentType.RIGHT),
                      cell(formatNumber(cost.amount_total), AlignmentType.RIGHT),
                      emptyCell()
                    ]
                  })*/
                 new TableRow({
                    children: [
                      cell('', 8),
                      cell(`\t- ${cost.cost_name}`, 25),
                     // cell(cost.cost_unit_name, 10),
                      cellCenter(cost.rc_cost_unit || '', 10),
                      cellRight(cost.quantity, 10),
                      cellRight(formatNumber(cost.cost_amount), 12),
                      cellRight(cost.multiplier, 10),
                      cellRight(formatNumber(cost.amount_total), 15),
                      cellRight('', 10)
                    ]
                  })
                 
                );

              });

            });

          });


        // ✅ แทรกบรรทัดรวม ACT1
          tableRows.push(new TableRow({
            children: [
              cell(''),   // คอลัมน์ลำดับเว้นไว้
              cell(`รวม${act1.act1}`),
              emptyCell(),
              emptyCell(),
              emptyCell(),
              emptyCell(),
              //cellRight(formatNumber(act1Total)),
              cellRight(formatNumber(act1Total), AlignmentType.RIGHT),
              emptyCell()
            ]
          }));

        });
      });
    });

    // ✅ รวมทั้งสิ้น
    tableRows.push(new TableRow({
      children: [
        cell(''),
        cellBold(`รวมค่า${costFormName}ทั้งสิ้น`),
        emptyCell(),
        emptyCell(),
        emptyCell(),
        emptyCell(),
        //cellRightBold(formatNumber(grandTotal)),
        cellRight(formatNumber(grandTotal), AlignmentType.RIGHT),
        emptyCell()
      ],
      shading: { fill: 'DDDDDD' }

    })
  );

    // 📝 ส่วนตรวจถูกต้อง
    
    const signatureSection = new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [
        new TextRun({ text: 'ตรวจถูกต้อง                     ', break: 2 }),
        new TextRun({ text: '(ลงชื่อ)...............................................', break: 1 }),
        new TextRun({ text: '(..................................................)', break: 1 }),
        new TextRun({ text: 'ตำแหน่ง...........................................', break: 1 }),
      ]
    });
    


    const doc = new Document({
      styles: {
        default: {
          heading1: {
            run: {
              font: 'TH Sarabun New',
              size: 28,          // 16pt
              bold: true,
            },
            paragraph: {
              spacing: { after: 300 }
            }
          },
          heading2: {
            run: {
              font: 'TH Sarabun New',
              size: 28,
            }
          },
          document: {
            run: {
              font: 'TH Sarabun New',
              size: 26,          // 14pt
            },
            paragraph: {
              spacing: { after: 120 }
            }
          }
        }
      },


      sections: [
        {
          properties: {
            page: {
          // หน่วยเป็น Twip (1 cm ≈ 567 twip)
          margin: {
            top: 720,      // 1 inch (ปรับได้)
            right: 350,    // ✅ ขอบขวาเล็กลง = เนื้อหาเยอะขึ้น
            bottom: 720,
            left: 300      // ✅ ขอบซ้ายเล็กลง
          },
          size: {
            orientation: "portrait", // หรือ "landscape" ถ้าอยากแนวนอน
          }
        }
          },
          children: [
           // ชื่อฟอร์มด้านขวา
            new Paragraph({
              text: reportCode,
              alignment: AlignmentType.RIGHT
            }),

             // หัวรายงาน
            new Paragraph({
              text: `รายละเอียดงบประมาณ  ${costFormName}`,
              alignment: AlignmentType.CENTER,
              spacing: { after: 200 }
            }),

            // 🟡 หมวดค่าใช้จ่าย
            /*new Paragraph({
              text: `หมวดค่าใช้จ่าย: ${costFormName}`,
              alignment: AlignmentType.LEFT,
              spacing: { after: 300 }
            }),*/

            // 📌 ตารางข้อมูล
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: tableRows
            }),
             signatureSection
          ]
        }
      ]
    });

    // 📨 ส่งไฟล์ .docx
    const buffer = await Packer.toBuffer(doc);
    res.setHeader('Content-Disposition', `attachment; filename=budget_report_${budget_year}_${budget_request_id}${cost_form ? `_cf${cost_form}` : ''}.docx`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.send(buffer);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการสร้างรายงาน', detail: err.message });
  }
}

// 📌 Helper functions
/*
function headerCell(text, widthPercent) {
  return new TableCell({
    width: {
      size: widthPercent,
      type: WidthType.PERCENTAGE
    },
    children: [
      new Paragraph({
        text,
        alignment: AlignmentType.CENTER,
      }),
    ],
    shading: { fill: 'DDDDDD' }
  });
}*/
function headerCell(text, widthPercent = 10) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
     
    children: [
      new Paragraph({
        text,
        alignment: AlignmentType.CENTER,
      }),
    ],
    shading: { fill: 'DDDDDD' },
  });
}

/*
function cell(text, align = AlignmentType.LEFT, widthValue = 10) {
  return new TableCell({
    width: { size: widthValue, type: 'pct' },
    margins: {
      top: 100,
      bottom: 100,
      left: 100,
      right: 100,
    },
    children: [
      new Paragraph({
        text: String(text ?? ''),
        alignment: align,
      })
    ]
  });
}*/
function cell(text, widthPercent = 10) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
     
    children: [new Paragraph(String(text ?? ''))],
  });
}


function cellBold(text) {
  return new TableCell({
    children: [
      new Paragraph({
        text: String(text ?? ''),
        bold: true
      })
    ]
  });
}

function cellCenter(text, widthPercent = 10) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    
    children: [
      new Paragraph({
        text: String(text ?? ''),
        alignment: AlignmentType.CENTER,  // 👉 จัดกลาง
      }),
    ],
  });
}

function cellRight(text, widthPercent = 10) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    
    children: [
      new Paragraph({
        text: String(text ?? ''),
        alignment: AlignmentType.RIGHT,  // 👉 ชิดขวา
      }),
    ],
  });
}

function cellRightBold(text) {
  return new TableCell({
    children: [
      new Paragraph({
        text: String(text ?? ''),
        bold: true,
        alignment: AlignmentType.RIGHT
      })
    ]
  });
}


function emptyCell() {
  return new TableCell({ children: [new Paragraph('')] });
}

function formatNumber(num) {
  return num ? Number(num).toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '';
}

module.exports = { exportBudgetReportDoc };
