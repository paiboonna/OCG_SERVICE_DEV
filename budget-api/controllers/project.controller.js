// controllers/project.controller.js
const { getConnection } = require('../db');

// map แถวจาก VIEW -> JSON (ระดับเดียวกัน)
function mapRow(r) {
  return {
    // โครงหลักสำหรับทำ tree (ถ้าต้องการ)
    budget_year: String(r.BUDGET_YEAR),

    plan_id: r.PLAN_ID,
    plan_no: r.PLAN_NO,
    plan_name: r.PLAN_NAME,

    product_no: r.PRODUCT_NO,
    product_name: r.PRODUCT_NAME,

    main_activity_id: r.MAIN_ACTIVITY_ID,
    main_activity_no: r.MAIN_ACTIVITY_NO,
    main_activity_name: r.MAIN_ACTIVITY_NAME,

    sub_activity_id: r.SUB_ACTIVITY_ID,
    sub_activity_no: r.SUB_ACTIVITY_NO,
    sub_activity_name: r.SUB_ACTIVITY_NAME,

    // request
    budget_request_id: r.BUDGET_REQUEST_ID,
    request_name: r.REQUEST_NAME,

    is_approve_spc: !!r.IS_APPROVE_SPC,
    is_approve_srt: !!r.IS_APPROVE_SRT,
    request_status: r.REQUEST_STATUS,

    total_amount: r.TOTAL_AMOUNT != null ? Number(r.TOTAL_AMOUNT) : null,

    // ✅ project fields “ระดับเดียวกัน”
    project_id: r.RTARF_PROJECT_ID,
    project_code: r.PROJECT_CODE,
    doc_no: r.DOC_NO,
    project_name: r.PROJECT_NAME,
    budget_total: r.BUDGET_TOTAL != null ? Number(r.BUDGET_TOTAL) : null,

    project_type_name: r.PROJECT_TYPE_NAME,
    project_format_name: r.PROJECT_FORMAT_NAME,
    project_style_name: r.PROJECT_STYLE_NAME,
    project_from_name: r.PROJECT_FROM_NAME,
    project_from_other: r.PROJECT_FROM_OTHER,

    department_own: r.DEPARTMENT_OWN,
    department_resp: r.DEPARTMENT_RESP,

    start_year: r.START_YEAR != null ? String(r.START_YEAR) : null,
    end_year: r.END_YEAR != null ? String(r.END_YEAR) : null,
  };
}

// (ตัวเลือก) ทำ tree plan->product->main->sub->requests
function buildTree(items, year) {
  const root = { budget_year: String(year), plans: [] };

  const planMap = new Map();

  for (const it of items) {
    const planKey = `${it.plan_id}|${it.plan_no}`;
    if (!planMap.has(planKey)) {
      planMap.set(planKey, {
        plan_id: it.plan_id,
        plan_no: it.plan_no,
        plan_name: it.plan_name,
        products: [],
      });
      root.plans.push(planMap.get(planKey));
    }
    const plan = planMap.get(planKey);

    const productKey = `${planKey}|${it.product_no}`;
    plan._pmap ??= new Map();
    if (!plan._pmap.has(productKey)) {
      plan._pmap.set(productKey, {
        product_no: it.product_no,
        product_name: it.product_name,
        main_activities: [],
      });
      plan.products.push(plan._pmap.get(productKey));
    }
    const product = plan._pmap.get(productKey);

    const mainKey = `${productKey}|${it.main_activity_id}`;
    product._mmap ??= new Map();
    if (!product._mmap.has(mainKey)) {
      product._mmap.set(mainKey, {
        main_activity_id: it.main_activity_id,
        main_activity_no: it.main_activity_no,
        main_activity_name: it.main_activity_name,
        sub_activities: [],
      });
      product.main_activities.push(product._mmap.get(mainKey));
    }
    const main = product._mmap.get(mainKey);

    const subKey = `${mainKey}|${it.sub_activity_id}`;
    main._smap ??= new Map();
    if (!main._smap.has(subKey)) {
      main._smap.set(subKey, {
        sub_activity_id: it.sub_activity_id,
        sub_activity_no: it.sub_activity_no,
        sub_activity_name: it.sub_activity_name,
        requests: [],
      });
      main.sub_activities.push(main._smap.get(subKey));
    }
    const sub = main._smap.get(subKey);

    // ใส่ request (ระดับเดียวกัน)
    sub.requests.push({
      budget_request_id: it.budget_request_id,
      request_name: it.request_name,
      approve: { spc: it.is_approve_spc, srt: it.is_approve_srt },
      request_status: it.request_status,
      total_amount: it.total_amount,

      project_id: it.project_id,
      project_code: it.project_code,
      doc_no: it.doc_no,
      project_name: it.project_name,
      budget_total: it.budget_total,

      project_type_name: it.project_type_name,
      project_format_name: it.project_format_name,
      project_style_name: it.project_style_name,
      project_from_name: it.project_from_name,
      project_from_other: it.project_from_other,
      department_own: it.department_own,
      department_resp: it.department_resp,
      start_year: it.start_year,
      end_year: it.end_year,
    });
  }

  // cleanup map helper
  for (const p of root.plans) {
    delete p._pmap;
    for (const pr of p.products) delete pr._mmap;
    for (const pr of p.products) {
      for (const m of pr.main_activities) delete m._smap;
    }
  }

  return root;
}

exports.getProjectsByYear = async (req, res) => {
  const { year } = req.params;
  const { format = 'tree' } = req.query; // tree | flat

  let conn;
  try {
    conn = await getConnection();

    const sql = `
      SELECT
        BUDGET_YEAR,
        PLAN_ID, PLAN_NO, PLAN_NAME,
        PRODUCT_NO, PRODUCT_NAME,
        MAIN_ACTIVITY_ID, MAIN_ACTIVITY_NO, MAIN_ACTIVITY_NAME,
        SUB_ACTIVITY_ID, SUB_ACTIVITY_NO, SUB_ACTIVITY_NAME,
        BUDGET_REQUEST_ID, REQUEST_NAME,
        IS_APPROVE_SPC, IS_APPROVE_SRT,
        REQUEST_STATUS,
        TOTAL_AMOUNT,

        RTARF_PROJECT_ID,
        PROJECT_CODE,
        DOC_NO,
        PROJECT_NAME,
        BUDGET_TOTAL,

        PROJECT_TYPE_NAME,
        PROJECT_FORMAT_NAME,
        PROJECT_STYLE_NAME,
        PROJECT_FROM_NAME,
        PROJECT_FROM_OTHER,
        DEPARTMENT_OWN,
        DEPARTMENT_RESP,
        START_YEAR,
        END_YEAR
      FROM view_request_project_new
      WHERE BUDGET_YEAR = :year
      ORDER BY
        PLAN_NO, PRODUCT_NO,
        MAIN_ACTIVITY_NO, SUB_ACTIVITY_NO,
        BUDGET_REQUEST_ID
    `;

    const result = await conn.execute(
      sql,
      { year },
      { outFormat: require('oracledb').OUT_FORMAT_OBJECT }
    );

    const items = (result.rows || []).map(mapRow);

    if (format === 'flat') {
      return res.json({ budget_year: String(year), items });
    }

    return res.json(buildTree(items, year));
  } catch (err) {
    console.error('getProjectsByYear error:', err);
    res.status(500).json({ message: 'Internal Server Error', error: String(err) });
  } finally {
    try { if (conn) await conn.close(); } catch (_) {}
  }
};

exports.getProjectById = async (req, res) => {
  const { year, projectId } = req.params;

  let conn;
  try {
    conn = await getConnection();

    const sql = `
      SELECT
        BUDGET_YEAR,
        PLAN_ID, PLAN_NO, PLAN_NAME,
        PRODUCT_NO, PRODUCT_NAME,
        MAIN_ACTIVITY_ID, MAIN_ACTIVITY_NO, MAIN_ACTIVITY_NAME,
        SUB_ACTIVITY_ID, SUB_ACTIVITY_NO, SUB_ACTIVITY_NAME,
        BUDGET_REQUEST_ID, REQUEST_NAME,
        IS_APPROVE_SPC, IS_APPROVE_SRT,
        REQUEST_STATUS,
        TOTAL_AMOUNT,

        RTARF_PROJECT_ID,
        PROJECT_CODE,
        DOC_NO,
        PROJECT_NAME,
        BUDGET_TOTAL,

        PROJECT_TYPE_NAME,
        PROJECT_FORMAT_NAME,
        PROJECT_STYLE_NAME,
        PROJECT_FROM_NAME,
        PROJECT_FROM_OTHER,
        DEPARTMENT_OWN,
        DEPARTMENT_RESP,
        START_YEAR,
        END_YEAR
      FROM view_request_project_new
      WHERE BUDGET_YEAR = :year
        AND RTARF_PROJECT_ID = :projectId
      ORDER BY BUDGET_REQUEST_ID
    `;

    const result = await conn.execute(
      sql,
      { year, projectId: Number(projectId) },
      { outFormat: require('oracledb').OUT_FORMAT_OBJECT }
    );

    const items = (result.rows || []).map(mapRow);
    if (items.length === 0) return res.status(404).json({ message: 'Not found' });

    // คืนเป็น flat สำหรับรายละเอียด
    return res.json({ budget_year: String(year), project_id: Number(projectId), items });
  } catch (err) {
    console.error('getProjectById error:', err);
    res.status(500).json({ message: 'Internal Server Error', error: String(err) });
  } finally {
    try { if (conn) await conn.close(); } catch (_) {}
  }
};
