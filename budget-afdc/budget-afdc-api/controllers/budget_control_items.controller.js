const { getConnection } = require("../db");

function toText(value) {
  return String(value ?? "").trim();
}

function toNumberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeBudgetYearInput(value) {
  const text = toText(value);
  if (!text) return [];

  const values = new Set([text]);
  if (/^\d{4}$/.test(text) && text.startsWith("25")) values.add(text.slice(2));
  if (/^\d{2}$/.test(text)) values.add(`25${text}`);

  return [...values];
}

function addExactFilter(whereParts, binds, fieldName, bindName, value) {
  const text = toText(value);
  if (!text || text.toLowerCase() === "all") return;

  binds[bindName] = text;
  whereParts.push(`TO_CHAR(${fieldName}) = :${bindName}`);
}

function addBudgetYearFilter(whereParts, binds, value) {
  const years = normalizeBudgetYearInput(value);
  if (!years.length) return;

  const bindNames = years.map((year, index) => {
    const bindName = `budgetYear${index}`;
    binds[bindName] = year;
    return `:${bindName}`;
  });

  whereParts.push(`TO_CHAR(bc.BUDGET_YEAR) IN (${bindNames.join(", ")})`);
}

function buildFilters(query) {
  return {
    budgetYear: query.budget_year || query.budgetYear || query.year || "2569",
    headType: query.head_type || query.headType,
    planName: query.plan_name || query.planName,
    productName: query.product_name || query.productName,
    mainActivityName: query.main_activity_name || query.mainActivityName,
    subActivityName: query.sub_activity_name || query.subActivityName,
    rtarfCode: query.rtarf_code || query.rtarfCode,
    afdcCode: query.afdc_code || query.afdcCode,
    responsibleUnit: query.responsible_unit || query.responsibleUnit,
  };
}

function buildWhere(filters) {
  const whereParts = [];
  const binds = {};

  addBudgetYearFilter(whereParts, binds, filters.budgetYear);
  addExactFilter(whereParts, binds, "bc.HEAD_TYPE", "headType", filters.headType);
  addExactFilter(whereParts, binds, "bc.PLAN_NAME", "planName", filters.planName);
  addExactFilter(whereParts, binds, "bc.PRODUCT_NAME", "productName", filters.productName);
  addExactFilter(whereParts, binds, "bc.MAIN_ACTIVITY_NAME", "mainActivityName", filters.mainActivityName);
  addExactFilter(whereParts, binds, "bc.SUB_ACTIVITY_NAME", "subActivityName", filters.subActivityName);
  addExactFilter(whereParts, binds, "bc.RTARF_CODE", "rtarfCode", filters.rtarfCode);
  addExactFilter(whereParts, binds, "bc.AFDC_CODE", "afdcCode", filters.afdcCode);
  addExactFilter(whereParts, binds, "bc.RESPONSIBLE_UNIT", "responsibleUnit", filters.responsibleUnit);

  return {
    whereParts: whereParts.length ? whereParts : ["1 = 1"],
    binds,
  };
}

function normalizeRow(row) {
  const quantityValue = toText(row.QUANTITY);
  const unitCountName = toText(row.UNIT_COUNT_NAME);

  return {
    budget_year: row.BUDGET_YEAR,
    head_type: row.HEAD_TYPE,
    plan_name: row.PLAN_NAME,
    product_name: row.PRODUCT_NAME,
    main_activity_name: row.MAIN_ACTIVITY_NAME,
    sub_activity_name: row.SUB_ACTIVITY_NAME,
    rtarf_code: row.RTARF_CODE,
    budget_name: row.BUDGET_NAME,
    head_book_no: row.HEAD_BOOK_NO,
    head_book_date: row.HEAD_BOOK_DATE,
    period_no: row.PERIOD_NO,
    time_no: row.TIME_NO,
    afdc_code: row.AFDC_CODE,
    item_name: row.ITEM_NAME,
    responsible_unit: row.RESPONSIBLE_UNIT,
    work_description: row.WORK_DESCRIPTION,
    quantity: toNumberOrNull(row.QUANTITY),
    unit_count_name: row.UNIT_COUNT_NAME,
    quantity_text: [quantityValue, unitCountName].filter(Boolean).join(" "),
    addr: row.ADDR,
    explain_detail: row.EXPLAIN_DETAIL,
    amount: toNumberOrNull(row.AMOUNT),
  };
}

function getOrCreateChild(parent, collectionName, mapName, key, createNode) {
  if (!parent[mapName]) parent[mapName] = new Map();
  if (!parent[collectionName]) parent[collectionName] = [];

  if (!parent[mapName].has(key)) {
    const node = createNode();
    parent[mapName].set(key, node);
    parent[collectionName].push(node);
  }

  return parent[mapName].get(key);
}

function stripMaps(node) {
  Object.keys(node).forEach((key) => {
    if (key.endsWith("_map")) {
      delete node[key];
      return;
    }

    if (Array.isArray(node[key])) node[key].forEach(stripMaps);
  });

  return node;
}

function buildTree(rows) {
  const root = { plans: [], plan_map: new Map() };

  rows.map(normalizeRow).forEach((row) => {
    const plan = getOrCreateChild(root, "plans", "plan_map", row.plan_name || "__NO_PLAN__", () => ({
      type: "plan",
      plan_name: row.plan_name,
      products: [],
    }));

    const product = getOrCreateChild(
      plan,
      "products",
      "product_map",
      row.product_name || "__NO_PRODUCT__",
      () => ({
        type: "product",
        product_name: row.product_name,
        main_activities: [],
      })
    );

    const mainActivity = getOrCreateChild(
      product,
      "main_activities",
      "main_activity_map",
      row.main_activity_name || "__NO_MAIN_ACTIVITY__",
      () => ({
        type: "main_activity",
        main_activity_name: row.main_activity_name,
        sub_activities: [],
      })
    );

    const subActivity = getOrCreateChild(
      mainActivity,
      "sub_activities",
      "sub_activity_map",
      row.sub_activity_name || "__NO_SUB_ACTIVITY__",
      () => ({
        type: "sub_activity",
        sub_activity_name: row.sub_activity_name,
        budget_items: [],
      })
    );

    const budgetItemKey = [row.rtarf_code, row.budget_name].filter(Boolean).join("|") || "__NO_BUDGET__";
    const budgetItem = getOrCreateChild(
      subActivity,
      "budget_items",
      "budget_item_map",
      budgetItemKey,
      () => ({
        type: "budget_item",
        budget_name: row.budget_name,
        rtarf_code: row.rtarf_code,
        afdc_codes: [],
      })
    );

    const afdcNode = getOrCreateChild(
      budgetItem,
      "afdc_codes",
      "afdc_code_map",
      row.afdc_code || "__NO_AFDC__",
      () => ({
        type: "afdc_code",
        afdc_code: row.afdc_code,
        items: [],
      })
    );

    afdcNode.items.push({
      type: "sub_item",
      head_type: row.head_type,
      item_name: row.item_name,
      afdc_code: row.afdc_code,
      responsible_unit: row.responsible_unit,
      amount: row.amount,
      head_book_no: row.head_book_no,
      head_book_date: row.head_book_date,
      period_no: row.period_no,
      time_no: row.time_no,
      work_description: row.work_description,
      quantity: row.quantity,
      unit_count_name: row.unit_count_name,
      quantity_text: row.quantity_text,
      addr: row.addr,
      explain_detail: row.explain_detail,
    });
  });

  return root.plans.map(stripMaps);
}

async function queryBudgetControlItems(filters) {
  let connection;

  try {
    connection = await getConnection();
    const { whereParts, binds } = buildWhere(filters);
    const sql = `
      SELECT
        bc.BUDGET_YEAR,
        bc.HEAD_TYPE,
        bc.PLAN_NAME,
        bc.PRODUCT_NAME,
        bc.MAIN_ACTIVITY_NAME,
        bc.SUB_ACTIVITY_NAME,
        bc.RTARF_CODE,
        bc.BUDGET_NAME,
        bc.HEAD_BOOK_NO,
        bc.HEAD_BOOK_DATE,
        bc.PERIOD_NO,
        bc.TIME_NO,
        bc.AFDC_CODE,
        bc.ITEM_NAME,
        bc.RESPONSIBLE_UNIT,
        bc.WORK_DESCRIPTION,
        bc.QUANTITY,
        bc.UNIT_COUNT_NAME,
        bc.ADDR,
        bc.EXPLAIN_DETAIL,
        bc.AMOUNT
      FROM VIEW_BUDGET_CONTROL_ITEMS bc
      WHERE ${whereParts.join("\n        AND ")}
      ORDER BY
        bc.PLAN_NAME,
        bc.PRODUCT_NAME,
        bc.MAIN_ACTIVITY_NAME,
        bc.SUB_ACTIVITY_NAME,
        bc.RTARF_CODE,
        bc.BUDGET_NAME,
        bc.AFDC_CODE,
        bc.RESPONSIBLE_UNIT,
        bc.ITEM_NAME
    `;

    const result = await connection.execute(sql, binds);
    return result.rows || [];
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (err) {
        console.error("close connection error:", err);
      }
    }
  }
}

function isDbConnectionError(err) {
  const message = String(err?.message || "").toLowerCase();

  return (
    message.includes("njs-510") ||
    message.includes("ora-12170") ||
    (message.includes("connection") && message.includes("timed out")) ||
    message.includes("transportconnecttimeout")
  );
}

async function getBudgetControlItemsFlat(req, res) {
  try {
    const filters = buildFilters(req.query);
    const rows = await queryBudgetControlItems(filters);

    res.json({
      status: "success",
      count: rows.length,
      filters,
      data: rows.map(normalizeRow),
    });
  } catch (err) {
    console.error("getBudgetControlItemsFlat error:", err);
    const dbConnectionError = isDbConnectionError(err);

    res.status(dbConnectionError ? 503 : 500).json({
      status: "error",
      error_type: dbConnectionError ? "db_connection_timeout" : "server_error",
      message: "cannot query budget control items",
      detail: err.message,
    });
  }
}

async function getBudgetControlItemsTree(req, res) {
  try {
    const filters = buildFilters(req.query);
    const rows = await queryBudgetControlItems(filters);

    res.json({
      status: "success",
      count: rows.length,
      filters,
      data: buildTree(rows),
    });
  } catch (err) {
    console.error("getBudgetControlItemsTree error:", err);
    const dbConnectionError = isDbConnectionError(err);

    res.status(dbConnectionError ? 503 : 500).json({
      status: "error",
      error_type: dbConnectionError ? "db_connection_timeout" : "server_error",
      message: "cannot query budget control item tree",
      detail: err.message,
    });
  }
}

module.exports = {
  getBudgetControlItemsFlat,
  getBudgetControlItemsTree,
};
