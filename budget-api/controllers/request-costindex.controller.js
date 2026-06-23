const { getConnection } = require('../db');
const ExcelJS = require('exceljs');

/* ===================== HELPERS ===================== */
const toNumber = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const pickCostsDirect = (row) => {
  const out = {};
  for (let i = 1; i <= 13; i++) {
    out[`cost${i}`] = toNumber(row[`COST${i}`]);
  }
  return out;
};

/* ===================== TREE BUILDER ===================== */
function buildTree(rows, budgetYear) {
  const root = {
    budget_year: budgetYear,
    summary: { total_amount: 0 },
    plans: []
  };

  const planMap = new Map();

  rows.forEach((r) => {
    const total = toNumber(r.TOTAL_AMOUNT);
    root.summary.total_amount += total;

    /* ---------- PLAN ---------- */
    const planKey = String(r.PLAN_NO ?? '');
    if (!planMap.has(planKey)) {
      planMap.set(planKey, {
        plan_no: planKey,
        plan_name: r.PLAN_NAME ?? '',
        total_amount: 0,
        products: [],
        _productMap: new Map()
      });
      root.plans.push(planMap.get(planKey));
    }
    const plan = planMap.get(planKey);
    plan.total_amount += total;

    /* ---------- PRODUCT ---------- */
    const productKey = String(r.PRODUCT_NO ?? '');
    if (!plan._productMap.has(productKey)) {
      plan._productMap.set(productKey, {
        product_no: productKey,
        product_name: r.PRODUCT_NAME ?? '',
        total_amount: 0,
        main_activities: [],
        _mainMap: new Map()
      });
      plan.products.push(plan._productMap.get(productKey));
    }
    const product = plan._productMap.get(productKey);
    product.total_amount += total;

    /* ---------- MAIN ACTIVITY ---------- */
    const mainKey = String(r.MAIN_ACTIVITY_NO ?? '');
    if (!product._mainMap.has(mainKey)) {
      product._mainMap.set(mainKey, {
        main_activity_no: mainKey,
        main_activity_name: r.MAIN_ACTIVITY_NAME ?? '',
        total_amount: 0,
        sub_activities: [],
        _subMap: new Map()
      });
      product.main_activities.push(product._mainMap.get(mainKey));
    }
    const main = product._mainMap.get(mainKey);
    main.total_amount += total;

    /* ---------- SUB ACTIVITY ---------- */
    const subKey = String(r.SUB_ACTIVITY_NO ?? '');
    if (!main._subMap.has(subKey)) {
      main._subMap.set(subKey, {
        sub_activity_no: subKey,
        sub_activity_name: r.SUB_ACTIVITY_NAME ?? '',
        total_amount: 0,
        requests: []
      });
      main.sub_activities.push(main._subMap.get(subKey));
    }
    const sub = main._subMap.get(subKey);
    sub.total_amount += total;

    /* ---------- REQUEST (ONLY PLACE TO SHOW COST) ---------- */
    sub.requests.push({
      budget_request_id: r.BUDGET_REQUEST_ID,
      request_name: r.REQUEST_NAME,
      org_name: r.ORG_NAME,
      total_amount: total,
      ...pickCostsDirect(r) // cost1..cost13
    });
  });

  // cleanup internal maps
  root.plans.forEach((p) => {
    delete p._productMap;
    p.products.forEach((pr) => {
      delete pr._mainMap;
      pr.main_activities.forEach((m) => {
        delete m._subMap;
      });
    });
  });

  return root;
}

/* ===================== FETCH TREE FROM DB ===================== */
// ✅ เพิ่ม requestId เพื่อกรองรหัสคำขอได้
async function fetchTreeFromDb(year, requestId) {
  const where = ['TRIM(TO_CHAR(BUDGET_YEAR)) = :year'];
  const binds = { year: String(year).trim() };

  // ✅ ถ้ามี requestId ให้กรองเพิ่ม
  if (requestId !== undefined && requestId !== null && String(requestId).trim() !== '') {
    where.push('BUDGET_REQUEST_ID = :requestId');
    binds.requestId = Number(requestId);
  }

  const sql = `
    SELECT
      BUDGET_YEAR,
      PLAN_NO,
      PLAN_NAME,
      PRODUCT_NO,
      PRODUCT_NAME,
      MAIN_ACTIVITY_NO,
      MAIN_ACTIVITY_NAME,
      SUB_ACTIVITY_NO,
      SUB_ACTIVITY_NAME,
      BUDGET_REQUEST_ID,
      REQUEST_NAME,
      ORG_NAME,
      TOTAL_AMOUNT,
      COST1, COST2, COST3, COST4, COST5, COST6, COST7,
      COST8, COST9, COST10, COST11, COST12, COST13
    FROM VIEW_BUDGET_REQUEST_COST_INDEX
    WHERE ${where.join(' AND ')}
    ORDER BY PLAN_NO, PRODUCT_NO, MAIN_ACTIVITY_NO, SUB_ACTIVITY_NO, BUDGET_REQUEST_ID
  `;

  let conn;
  try {
    conn = await getConnection();
    const result = await conn.execute(sql, binds, { outFormat: 4002 });
    const rows = result.rows || [];
    return buildTree(rows, String(year));
  } finally {
    try {
      if (conn) await conn.close();
    } catch (_) {}
  }
}

/* ===================== EXPORT EXCEL ===================== */
exports.exportXls = async (req, res) => {
  const year = req.params.year;

  // ✅ เผื่อคุณจะทำ route export แบบ /:year/:requestid/export/xls ในอนาคต
  // ตอนนี้ถ้าเรียกผ่าน query ก็ได้ เช่น /2570/export/xls?requestid=4745
  const requestId = req.params.requestid || req.params.requiestid || req.query.requestid || req.query.budget_request_id;

  // --------- สี (ประมาณตาม Excel ต้นฉบับ) ----------
  const COLOR_PLAN = 'D9EAF7';    // ฟ้าอ่อน
  const COLOR_PRODUCT = 'F7D6F0'; // ชมพูอ่อน
  const COLOR_MAIN = 'FFF2CC';    // เหลืองอ่อน
  const COLOR_SUB = 'E2F0D9';     // เขียวอ่อน
  const COLOR_HEADER = 'F2F2F2';  // เทาอ่อนหัวตาราง

  // --------- ชื่อหัวคอลัมน์หมวดค่าใช้จ่าย (ตามรูป) ----------
  const COST_HEADERS = [
    { no: 1, title: 'กำลังพล' },
    { no: 2, title: 'ฝึกอบรม/ประชุม\nสัมมนา' },
    { no: 3, title: 'เดินทาง' },
    { no: 4, title: 'ฝึก' },
    { no: 5, title: 'ประชุม' },
    { no: 6, title: 'ดำรงสภาพ\nหน่วย' },
    { no: 7, title: 'ประชุม\nตปท.' },
    { no: 8, title: 'รับรอง\nตปท.' },
    { no: 9, title: 'จัดงาน' },
    { no: 10, title: 'วัสดุ' },
    { no: 11, title: 'ครุภัณฑ์' },
    { no: 12, title: 'ที่ดิน' },
    { no: 13, title: 'สิ่งก่อสร้าง' }
  ];

  // --------- Helper style ----------
  const applyFill = (cell, argbHex) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: `FF${argbHex}` }
    };
  };

  const applyBorderThin = (cell) => {
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' }
    };
  };

  const styleRowRange = (ws, rowNumber, fromCol, toCol, { fillHex, bold } = {}) => {
    for (let c = fromCol; c <= toCol; c++) {
      const cell = ws.getRow(rowNumber).getCell(c);
      if (fillHex) applyFill(cell, fillHex);
      if (bold) cell.font = { ...(cell.font || {}), bold: true };
      applyBorderThin(cell);
      cell.alignment = cell.alignment || { vertical: 'middle' };
      cell.alignment = { ...cell.alignment, vertical: 'middle' };
    }
  };

  // --------- flatten tree to rows with level ----------
  const flatten = (tree) => {
    const out = [];
    const indent = (n) => '  '.repeat(Math.max(0, n));

    for (const p of tree.plans || []) {
      out.push({ level: 1, text: `${p.plan_no} ${p.plan_name}`, org: '', total: p.total_amount });

      for (const pr of p.products || []) {
        out.push({ level: 2, text: `${indent(1)}${pr.product_no} ${pr.product_name}`, org: '', total: pr.total_amount });

        for (const m of pr.main_activities || []) {
          out.push({ level: 3, text: `${indent(2)}${m.main_activity_no} ${m.main_activity_name}`, org: '', total: m.total_amount });

          for (const s of m.sub_activities || []) {
            out.push({ level: 4, text: `${indent(3)}${s.sub_activity_no} ${s.sub_activity_name}`, org: '', total: s.total_amount });

            // ✅ เพิ่ม “รายการที่ …”
            let itemNo = 1;

            for (const r of s.requests || []) {
              out.push({
                level: 5,
                text: `${indent(4)}รายการที่ ${itemNo} ${r.request_name}`,
                org: r.org_name || '',
                total: r.total_amount,
                costs: {
                  cost1: toNumber(r.cost1),
                  cost2: toNumber(r.cost2),
                  cost3: toNumber(r.cost3),
                  cost4: toNumber(r.cost4),
                  cost5: toNumber(r.cost5),
                  cost6: toNumber(r.cost6),
                  cost7: toNumber(r.cost7),
                  cost8: toNumber(r.cost8),
                  cost9: toNumber(r.cost9),
                  cost10: toNumber(r.cost10),
                  cost11: toNumber(r.cost11),
                  cost12: toNumber(r.cost12),
                  cost13: toNumber(r.cost13)
                }
              });

              itemNo++;
            }
          }
        }
      }
    }

    return out;
  };

  try {
    const tree = await fetchTreeFromDb(year, requestId);
    const rows = flatten(tree);

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(`FY${year}`);

    // ---------- กำหนดความกว้างคอลัมน์ ----------
    ws.getColumn(1).width = 70;
    ws.getColumn(2).width = 16;
    ws.getColumn(3).width = 22;
    for (let i = 4; i <= 16; i++) ws.getColumn(i).width = 12;

    // ---------- Header 2 ชั้น ----------
    ws.mergeCells('A1:A2');
    ws.mergeCells('B1:B2');
    ws.mergeCells('C1:C2');

    ws.getCell('A1').value = `โครงสร้างงบประมาณ ปีงบประมาณ ${year}`;
    ws.getCell('B1').value = 'หน่วยเสนอ';
    ws.getCell('C1').value = 'ความต้องการ ปี งป. ปัจจุบัน';

    ws.mergeCells('D1:P1');
    ws.getCell('D1').value = 'หมวดค่าใช้จ่ายตามดัชนี';

    for (let i = 0; i < COST_HEADERS.length; i++) {
      const col = 4 + i;
      ws.getRow(2).getCell(col).value = `${COST_HEADERS[i].no}\n${COST_HEADERS[i].title}`;
      ws.getRow(2).getCell(col).alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
    }

    ws.getRow(1).height = 28;
    ws.getRow(2).height = 44;

    for (let r = 1; r <= 2; r++) {
      for (let c = 1; c <= 16; c++) {
        const cell = ws.getRow(r).getCell(c);
        applyFill(cell, COLOR_HEADER);
        applyBorderThin(cell);
        cell.font = { bold: true };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      }
    }

    // ---------- Data ----------
    let excelRow = 3;

    for (const item of rows) {
      const isRequest = item.level === 5;

      ws.getRow(excelRow).getCell(1).value = item.text;
      ws.getRow(excelRow).getCell(2).value = item.org || '';
      ws.getRow(excelRow).getCell(3).value = toNumber(item.total);

      for (let i = 1; i <= 13; i++) {
        const col = 3 + i;
        ws.getRow(excelRow).getCell(col).value = isRequest ? toNumber(item.costs?.[`cost${i}`]) : '';
      }

      ws.getRow(excelRow).getCell(3).numFmt = '#,##0.00';
      for (let c = 4; c <= 16; c++) ws.getRow(excelRow).getCell(c).numFmt = '#,##0.00';

      ws.getRow(excelRow).getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      ws.getRow(excelRow).getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };

      for (let c = 1; c <= 16; c++) applyBorderThin(ws.getRow(excelRow).getCell(c));

      if (!isRequest) {
        let fillHex = null;
        if (item.level === 1) fillHex = COLOR_PLAN;
        if (item.level === 2) fillHex = COLOR_PRODUCT;
        if (item.level === 3) fillHex = COLOR_MAIN;
        if (item.level === 4) fillHex = COLOR_SUB;

        if (fillHex) styleRowRange(ws, excelRow, 1, 16, { fillHex, bold: true });
        else ws.getRow(excelRow).font = { bold: true };
      }

      excelRow += 1;
    }

    ws.views = [{ state: 'frozen', ySplit: 2 }];

    const suffix = requestId ? `-req${requestId}` : '';
    const filename = `request-costindex-${year}${suffix}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('exportXls error:', err);
    res.status(500).json({ message: 'Export failed', error: String(err?.message || err) });
  }
};

/* ===================== LIST (TREE DEFAULT FOR /:year) ===================== */
exports.list = async (req, res) => {
  const year = req.params.year || req.query.year;

  // ✅ รองรับ route ใหม่ /:year/:requestid (เผื่อ typo requiestid ด้วย)
  const requestId =
    req.params.requestid ||
    req.params.requiestid ||
    req.query.requestid ||
    req.query.budget_request_id;

  if (!year) {
    return res.status(400).json({ message: 'Year is required' });
  }

  try {
    const tree = await fetchTreeFromDb(year, requestId);
    return res.json(tree);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to fetch data', error: err.message });
  }
};


/* ===================== DETAIL (APPENDIX CRITERIA) ===================== */
/**
 * GET /api/request-costindex/:year/:requestid/detail
 * ดึงรายละเอียดผนวก/เกณฑ์ จาก VIEW_REQUEST_PROC_COST
 */
exports.detail = async (req, res) => {
  const year = req.params.year; // เผื่อใช้ตรวจ/แสดงผล (query นี้ไม่ได้ใช้กรองปี)
  const requestId = req.params.requestid;

  if (!requestId) {
    return res.status(400).json({ message: 'requestid is required' });
  }

  const sql = `
    SELECT
      vc.BUDGET_REQUEST_DETAIL_ACT_ID as COST_INDEX,
      vc.REQUEST_NAME,
      vc.COST_INDEX_NAME,
      vc.ACT1,
      vc.ACT2,
      vc.ACT3,
      vc.COST_NAME AS RC_COST_NAME,
      vc.QUANTITY,
      vc.COST_AMOUNT,
      vc.MULTIPLIER,
      vc.AMOUNT_TOTAL
    FROM VIEW_REQUEST_PROC_COST vc
    WHERE vc.BUDGET_REQUEST_ID = :requestId  AND vc.COST_INDEX IS NOT NULL 
    ORDER BY TO_NUMBER(vc.COST_INDEX),vc.ACT1,vc.ACT3
  `;

  let conn;
  try {
    conn = await getConnection();
    const result = await conn.execute(
      sql,
      { requestId: Number(requestId) },
      { outFormat: 4002 }
    );

    const rows = result.rows || [];

    // group by COST_INDEX
    const map = new Map();

    for (const r of rows) {
      const idx = String(r.COST_INDEX ?? '').trim();
      if (!map.has(idx)) {
        map.set(idx, {
          cost_index: idx,
          request_name: r.REQUEST_NAME,
          act1:r.ACT1,
          act2:r.ACT2,
          cost_index_name: r.COST_INDEX_NAME ?? '',
          act3:r.ACT3,
          total_amount: 0,
          criteria: [] // รายละเอียดเกณฑ์ในผนวกนั้น
        });
      }

      const group = map.get(idx);
      const qty = toNumber(r.QUANTITY);
      const costAmount = toNumber(r.COST_AMOUNT);
      const costMultiplier = toNumber(r.MULTIPLIER);
      const amountTotal = toNumber(r.AMOUNT_TOTAL);

      group.total_amount += amountTotal;
      group.criteria.push({
        //rc_cost_name: r.RC_COST_NAME ?? '',
        rc_cost_name:(r.RC_COST_NAME ?? '') ,
        quantity: qty,
        cost_amount: costAmount,
        cost_multiplier:costMultiplier,
        amount_total: amountTotal
      });
    }

    // sort keys numerically
    const items = Array.from(map.values()).sort(
      (a, b) => Number(a.cost_index) - Number(b.cost_index)
    );

    return res.json({
      year: year || null,
      budget_request_id: Number(requestId),
      total_groups: items.length,
      data: items
    });
  } catch (err) {
    console.error('detail error:', err);
    return res.status(500).json({
      message: 'Failed to fetch request detail',
      error: String(err?.message || err)
    });
  } finally {
    try {
      if (conn) await conn.close();
    } catch (_) {}
  }
};

