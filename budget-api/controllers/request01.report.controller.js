// controllers/request01.report.controller.js

const ExcelJS = require('exceljs');
const axios = require('axios');

/**
 * ดึงข้อมูลจาก API เดิม
 * ตัวอย่าง URL: http://localhost:3000/api/request01/2570/14
 */
async function getRequest01Data(year, orgId) {
  const url = `http://localhost:3000/api/request01/${year}/${orgId}`;
  const res = await axios.get(url);
  return res.data; // JSON ที่มี structure ตามที่ส่งมาในแชต
}

/**
 * พยายามหา org_name แรกจาก JSON
 * ใช้สำหรับแสดงในหัวรายงาน (หน่วย xxxx)
 */
function extractOrgName(data) {
  try {
    for (const y of data) {
      for (const plan of y.plans || []) {
        for (const product of plan.products || []) {
          for (const main of product.main_activities || []) {
            for (const sub of main.sub_activities || []) {
              for (const org of sub.orgs || []) {
                if (org.org_name) return org.org_name;
              }
            }
          }
        }
      }
    }
  } catch (e) {
    // เงียบไป ถ้า structure ไม่ครบ
  }
  return null;
}

/**
 * แปลง JSON ซ้อนหลายชั้นให้กลายเป็น flat rows
 * level: plan / product / main / sub / request
 */
function buildRows(data) {
  const rows = [];

  data.forEach((y) => {
    (y.plans || []).forEach((plan) => {
      // ระดับแผนงาน
      rows.push({
        level: 'plan',
        name: `${plan.plan_no} แผนงาน ${plan.plan_name}`,
        org: '',
        amount_current: null,
        amount_request: plan.sum_total_amount ?? 0,
      });

      (plan.products || []).forEach((product) => {
        // ระดับผลผลิต
        rows.push({
          level: 'product',
          name: `${product.product_no} ผลผลิต ${product.product_name}`,
          org: '',
          amount_current: null,
          amount_request: product.sum_total_amount ?? 0,
        });

        (product.main_activities || []).forEach((main) => {
          // ระดับกิจกรรมหลัก
          rows.push({
            level: 'main',
            name: `${main.main_activity_no} กิจกรรมหลัก ${main.main_activity_name}`,
            org: main.org_line_short || '',
            amount_current: null,
            amount_request: main.sum_total_amount ?? 0,
          });

          (main.sub_activities || []).forEach((sub) => {
            // ระดับกิจกรรมรอง
            rows.push({
              level: 'sub',
              name: `${sub.sub_activity_no} กิจกรรมรอง ${sub.sub_activity_name}`,
              org: '',
              amount_current: null,
              amount_request: sub.sum_total_amount ?? 0,
            });

            // รายการคำของบ — ลำดับเริ่มใหม่ทุกกิจกรรมรอง
            let idx = 1;

            (sub.orgs || []).forEach((org) => {
              (org.requests || []).forEach((req) => {
                rows.push({
                  level: 'request',
                  name: `- รายการที่ ${idx++} ${req.name}`,
                  org: org.org_name || '',
                  amount_current: null,
                  amount_request: req.total_amount ?? 0,
                });
              });
            });
          });
        });
      });
    });
  });

  return rows;
}

// สี + ตัวหนา ตามระดับ
const levelStyles = {
  plan:    { argb: 'FF99CCFF', bold: true },   // ฟ้า
  product: { argb: 'FFFF99CC', bold: true },   // ชมพู
  main:    { argb: 'FFFFFF99', bold: true },   // เหลือง
  sub:     { argb: 'FFCCFFCC', bold: false },  // เขียวอ่อน
  request: { argb: 'FFFFFFFF', bold: false },  // เทาอ่อน (รายการ)
};

/**
 * สร้างและส่งไฟล์ Excel
 * route: GET /report/request01/:year/:orgId
 */
exports.exportRequest01Excel = async (req, res, next) => {
  try {
    const { year, orgId } = req.params;

    const data = await getRequest01Data(year, orgId);
    const rows = buildRows(data);

    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet('Request01');

    // ---------------- หัวรายงาน ----------------
    const orgName = extractOrgName(data) || 'สปช.ทหาร';
    const reportTitle = `สรุปงบประมาณประจำปีงบประมาณ ${year}`;
    const subTitle = `หน่วย ${orgName}`;

    // มี 7 คอลัมน์: A-G
    ws.mergeCells('A1', 'G1');
    ws.getCell('A1').value = reportTitle;
    ws.getCell('A1').font = { size: 14, bold: true };
    ws.getCell('A1').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };

    //ws.getCell('A1').font = { size: 16, bold: true };
    //ws.getCell('A2').font = { size: 12, bold: true };   

    ws.mergeCells('A2', 'G2');
    ws.getCell('A2').value = subTitle;
    ws.getCell('A2').font = { size: 10, bold: true };
    ws.getCell('A2').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };

    ws.addRow([]);

    // ---------------- หัวตาราง ----------------
    const headerRow = ws.addRow([
      'แผนงาน/ผลผลิต/กิจกรรมหลัก/กิจกรรมรอง/รายการ',
      'หน่วยรับผิดชอบ',
      'งบประมาณปีปัจจุบัน',
      'งบประมาณปีที่ขอ',
      'ปีที่ขอ + 1',
      'ปีที่ขอ + 2',
      'ปีที่ขอ + 3',
    ]);

    headerRow.eachCell((cell) => {
        cell.font = { bold: true, size: 11 };
        });



    headerRow.eachCell((cell) => {
      cell.font = { bold: true };
      cell.alignment = {
        horizontal: 'center',
        vertical: 'middle',
        wrapText: true,
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }, // เทาอ่อนหัวตาราง
      };
      cell.border = {
        top:    { style: 'thin' },
        left:   { style: 'thin' },
        bottom: { style: 'thin' },
        right:  { style: 'thin' },
      };
    });

    ws.getRow(headerRow.number).height = 30;

    // ความกว้างคอลัมน์
    ws.columns = [
      { key: 'c1', width: 55 },
      { key: 'c2', width: 18 },
      { key: 'c3', width: 18 },
      { key: 'c4', width: 18 },
      { key: 'c5', width: 18 },
      { key: 'c6', width: 18 },
      { key: 'c7', width: 18 },
    ];




    // ---------------- แถวข้อมูล ----------------
    rows.forEach((r) => {
      const row = ws.addRow([
        r.name,
        r.org || '',
        r.amount_current || ' ',
        r.amount_request || ' ',
        ' ', // ปีที่ขอ + 1 (เผื่อใช้ในอนาคต)
        ' ', // ปีที่ขอ + 2
        ' ', // ปีที่ขอ + 3
      ]);


      
      // ตั้ง font default ทุกแถว
        row.font = { size: 11 };

        // ถ้าเป็นรายการย่อย (request) → ใช้ font เล็กลง
        if (r.level === 'request') {
            row.font = { ...row.font, size: 10 };
        }
        

      // รูปแบบตัวเลข
      row.getCell(3).numFmt = '#,##0.00';
      row.getCell(4).numFmt = '#,##0.00';

      // เส้นตาราง + alignment ทุก cell
      row.eachCell((cell) => {
        cell.border = {
          top:    { style: 'thin' },
          left:   { style: 'thin' },
          bottom: { style: 'thin' },
          right:  { style: 'thin' },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal:
            typeof cell.value === 'number' ? 'right' : 'left',
          wrapText: true,
        };
      });

      // พื้นสีเต็มแถวตาม level
      const style = levelStyles[r.level] || levelStyles.request;

      row.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: style.argb },
        };
      });

      // ตัวหนาสำหรับบางระดับ
      if (style.bold) {
        row.font = { ...row.font, bold: true };
      }
    });

    // ---------------- ส่งไฟล์ออก ----------------
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="request01-${year}-${orgId}.xlsx"`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error(err);
    next(err);
  }
};
