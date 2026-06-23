// controllers/budget-control.controller.js
// ดึงข้อมูล “ควบคุมงบประมาณ/เบิกจ่าย” จากวิว V_BUDGET_CONTROL
// รองรับ filter + รวมยอด (summary)

const { getConnection } = require('../db');

// แปลงค่าเป็นตัวเลขแบบปลอดภัย (รองรับ null)
const num = (v) => (v == null || v === '' ? 0 : Number(v));



// buildSqlAndBinds─────────────────────────────────────────────────────────────
function buildSqlAndBinds({ budget_year, org_id }) {
  if (!budget_year) {
    const e = new Error("ต้องระบุ budget_year");
    e.status = 400;
    throw e;
  }
 
  let sql = `
    SELECT
      VC.BUDGET_YEAR,
      VC.ORG_ID,
      VC.DEPARTMENT_RESP,
      VC.BUDGET_CODE,
      VC.BUDGET_NAME,
      VC.ALL_AMOUNT,
      VC.NET_AMOUNT,
      VC.REQ_AMOUNT,
      VC.COMM_AMOUNT,
      VC.REMAIN_AMOUNT,
      VC.EXPENSE_AMOUNT,
      VC.PAY_AMOUNT,
      VC.TRANSFER_IN,
      VC.TRANSFER_OUT,
      VC.RETURN
    FROM VIEW_BUDGET_CONTROL_STRUCTURE VC
    WHERE VC.BUDGET_YEAR = :budget_year
  `;

  const binds = { budget_year };

  if (org_id) {
    sql += ` AND VC.ORG_ID = :org_id`;
    binds.org_id = org_id;
  }

  sql += ` ORDER BY VC.ORG_ID, VC.BUDGET_CODE`;

  console.log('📌 SQL:\n', sql);
  console.log('📌 BINDS:', binds);

  return { sql, binds };
}


function transformData(rows) {
  if (!rows.length) return [];

  const year = String(rows[0].BUDGET_YEAR);

  let y_all = 0, y_pay = 0, y_net = 0, y_exp = 0, y_tin = 0, y_tout = 0, y_req = 0, y_comm = 0 , y_return =0, y_remain =0;

  const orgMap = new Map();

  rows.forEach(r => {
    const orgKey = r.ORG_ID;
    if (!orgMap.has(orgKey)) {
      orgMap.set(orgKey, {
        org_id: r.ORG_ID,
        department_resp: r.DEPARTMENT_RESP || '',
        sum_all_amount: 0,
        sum_pay_amount: 0,
        sum_net_amount: 0,
        sum_expense_amount: 0,
        sum_transfer_in: 0,
        sum_transfer_out: 0,
        sum_req_amount: 0,
        sum_comm_amount: 0,
        sum_remain_amount: 0,
        sum_return_amount: 0,
        budget_list: []
      });
    }

    const item = {
      budget_code:   r.BUDGET_CODE,
      budget_name:   r.BUDGET_NAME,
      all_amount:    num(r.ALL_AMOUNT),
      net_amount:    num(r.NET_AMOUNT),
      req_amount:    num(r.REQ_AMOUNT),
      comm_amount:   num(r.COMM_AMOUNT),
      remain_amount:   num(r.REMAIN_AMOUNT),
      expense_amount:num(r.EXPENSE_AMOUNT),
      pay_amount:    num(r.PAY_AMOUNT),
      transfer_in:   num(r.TRANSFER_IN),
      transfer_out:  num(r.TRANSFER_OUT),
      return_amount: num(r.RETURN) 
    };

    //item.remaining = 0;//item.all_amount
                   //- (item.pay_amount + item.expense_amount + item.comm_amount + item.req_amount)
                   //+ (item.transfer_in - item.transfer_out);

    const org = orgMap.get(orgKey);
    org.budget_list.push({
      ...item,
      all_amount: formatNumber(item.all_amount),
      net_amount: formatNumber(item.net_amount),
      req_amount: formatNumber(item.req_amount),
      comm_amount: formatNumber(item.comm_amount),
      expense_amount: formatNumber(item.expense_amount),
      pay_amount: formatNumber(item.pay_amount),
      transfer_in: formatNumber(item.transfer_in),
      transfer_out: formatNumber(item.transfer_out),
      remain_amount: formatNumber(item.remain_amount),
      return_amount: formatNumber(item.return_amount)
    });

    // สะสมยอด ORG
    org.sum_all_amount += item.all_amount;
    org.sum_pay_amount += item.pay_amount;
     org.sum_net_amount += item.net_amount;
    org.sum_expense_amount += item.expense_amount;
    org.sum_transfer_in += item.transfer_in;
    org.sum_transfer_out += item.transfer_out;
    org.sum_req_amount += item.req_amount;
    org.sum_return_amount += item.return_amount;
    org.sum_comm_amount += item.comm_amount;
    org.sum_remain_amount += item.remain_amount;

    // สะสมยอดปี
    y_all += item.all_amount;
    y_pay += item.pay_amount;
    y_net += item.net_amount;
    y_exp += item.expense_amount;
    y_tin += item.transfer_in;
    y_tout += item.transfer_out;
    y_req += item.req_amount;
    y_comm += item.comm_amount;
    y_return += item.return_amount;
    y_remain += item.remain_amount;
  });

  return [{
    budget_year: year,
    sum_all_amount: formatNumber(y_all),
    sum_pay_amount: formatNumber(y_pay),
    sum_net_amount: formatNumber(y_net),
    sum_return_amount: formatNumber(y_return),
    sum_expense_amount: formatNumber(y_exp),
    sum_transfer_in: formatNumber(y_tin),
    sum_transfer_out: formatNumber(y_tout),
    sum_req_amount: formatNumber(y_req),
    sum_comm_amount: formatNumber(y_comm),
    sum_remain_amount: formatNumber(y_remain)
    //  y_all - (y_pay + y_exp + y_comm + y_req) + (y_tin - y_tout)
    ,
    org_list: Array.from(orgMap.values()).map(org => ({
      org_id: org.org_id,
      department_resp: org.department_resp,
      sum_all_amount: formatNumber(org.sum_all_amount),
      sum_net_amount: formatNumber(org.sum_net_amount),
      sum_pay_amount: formatNumber(org.sum_pay_amount),
      sum_expense_amount: formatNumber(org.sum_expense_amount),
      sum_transfer_in: formatNumber(org.sum_transfer_in),
      sum_transfer_out: formatNumber(org.sum_transfer_out),
      sum_req_amount: formatNumber(org.sum_req_amount),
      sum_comm_amount: formatNumber(org.sum_comm_amount),
      sum_remain_amount: formatNumber(org.sum_remain_amount),
       sum_return_amount: formatNumber(org.sum_return_amount),
      budget_list: org.budget_list
    }))
  }];
}


async function getBudgetControlByQuery(req, res) {
  try {
    const { budget_year, org_id } = req.query;
    const { sql, binds } = buildSqlAndBinds({ budget_year, org_id });

    const conn = await getConnection();
    const rs = await conn.execute(sql, binds);
    await conn.close();

    res.json(transformData(rs.rows));
  } catch (err) {
    console.error(err);
    res.status(err.status || 500).json({ error: err.message });
  }
}

async function getBudgetControlByYear(req, res) {
  try {
    const { budget_year, org_id } = req.params;  // <- org_id อาจจะ undefined ได้

    const { sql, binds } = buildSqlAndBinds({
      budget_year,
      org_id,   // ถ้า undefined ก็จะไม่ใส่ AND VC.ORG_ID = ... ใน SQL
    });

    const conn = await getConnection();
    const rs = await conn.execute(sql, binds);
    await conn.close();

    const json = transformData(rs.rows);
    res.json(json);
  } catch (err) {
    console.error(err);
    res.status(err.status || 500).json({ error: err.message });
  }
}





function formatNumber(num) {
  return Number(num ?? 0).toLocaleString('th-TH', { minimumFractionDigits: 2 });
}



module.exports = { getBudgetControlByQuery, getBudgetControlByYear };
