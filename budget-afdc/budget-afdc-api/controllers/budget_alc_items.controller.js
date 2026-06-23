const { getConnection } = require("../db");

function sortBySortOrder(a, b) {
  const sortA = a.SORT_ORDER ?? 999999;
  const sortB = b.SORT_ORDER ?? 999999;

  if (sortA !== sortB) return sortA - sortB;

  return String(a.RTARF_BUDGET_CODE || "").localeCompare(String(b.RTARF_BUDGET_CODE || ""));
}

function sortRowsForDisplay(a, b) {
  const levelA = Number(a.LEVEL_NO) || 999999;
  const levelB = Number(b.LEVEL_NO) || 999999;

  if (levelA !== levelB) return levelA - levelB;

  const budgetCompare = String(a.RTARF_BUDGET_CODE || "").localeCompare(
    String(b.RTARF_BUDGET_CODE || "")
  );
  if (budgetCompare !== 0) return budgetCompare;

  const groupCompare = String(a.GROUP_CODE || "").localeCompare(String(b.GROUP_CODE || ""));
  if (groupCompare !== 0) return groupCompare;

  return sortBySortOrder(a, b);
}

function isMainOrGroupLevel(row) {
  const levelNo = Number(row.LEVEL_NO);
  return levelNo === 5 || levelNo === 6;
}

function normalizeItem(row) {
  return {
    ...row,
    children: [],
  };
}

function parseListParam(value) {
  if (value === null || value === undefined) return [];

  const values = Array.isArray(value) ? value : String(value).split(",");

  return values
    .map((item) => String(item).trim())
    .filter(Boolean);
}

function matchesList(value, list) {
  if (!list.length) return true;
  if (value === null || value === undefined) return false;

  return list.includes(String(value).trim());
}

function addInFilter(whereParts, binds, fieldName, bindPrefix, values) {
  if (!values.length) return;

  const bindNames = values.map((value, index) => {
    const bindName = `${bindPrefix}${index}`;
    binds[bindName] = value;
    return `:${bindName}`;
  });

  whereParts.push(`${fieldName} IN (${bindNames.join(", ")})`);
}

function buildFilters(query) {
  return {
    rtarfBudgetCodes: parseListParam(query.rtarf_budget_code || query.rtarfBudgetCode),
    groupCodes: parseListParam(query.group_code || query.groupCode),
    ntdUnits: parseListParam(query.ntd_unit || query.ntdUnit),
    unitCodes: parseListParam(query.unit_code || query.unitCode),
  };
}

function matchesUnitCode(row, unitCodes) {
  if (!unitCodes.length) return true;

  return (
    matchesList(row.NTD_UNIT, unitCodes) ||
    matchesList(row.UNIT_CODE, unitCodes) ||
    matchesList(row.PARENT_UNIT_CODE, unitCodes)
  );
}

function rowMatchesFilters(row, filters) {
  if (!matchesList(row.RTARF_BUDGET_CODE, filters.rtarfBudgetCodes)) {
    return false;
  }

  if (isMainOrGroupLevel(row)) {
    return true;
  }

  return (
    matchesList(row.GROUP_CODE, filters.groupCodes) &&
    matchesList(row.NTD_UNIT, filters.ntdUnits) &&
    matchesUnitCode(row, filters.unitCodes)
  );
}

function filterBudgetAlcItemsHierarchy(nodes, filters) {
  const hasChildFilters =
    filters.groupCodes.length || filters.ntdUnits.length || filters.unitCodes.length;

  if (!hasChildFilters) {
    return nodes;
  }

  return nodes.reduce((items, node) => {
    const children = filterBudgetAlcItemsHierarchy(node.children || [], filters);
    const nodeMatches =
      matchesList(node.GROUP_CODE, filters.groupCodes) &&
      matchesList(node.NTD_UNIT, filters.ntdUnits) &&
      matchesUnitCode(node, filters.unitCodes);

    if (nodeMatches || children.length) {
      items.push({
        ...node,
        children,
      });
    }

    return items;
  }, []);
}

function buildBudgetAlcItemsHierarchy(rows, filters) {
  const mainMap = new Map();
  const groupMap = new Map();
  const roots = [];

  rows.forEach((row) => {
    const levelNo = Number(row.LEVEL_NO);
    const budgetCode = String(row.RTARF_BUDGET_CODE || "");
    const groupCode = String(row.GROUP_CODE || "");

    if (levelNo === 5) {
      const main = normalizeItem(row);
      mainMap.set(budgetCode, main);
      roots.push(main);
      return;
    }

    if (levelNo === 6) {
      const group = normalizeItem(row);
      groupMap.set(`${budgetCode}|${groupCode}`, group);

      const main = mainMap.get(budgetCode);
      if (main) {
        main.children.push(group);
      } else {
        roots.push(group);
      }
      return;
    }

    if (levelNo === 7) {
      const item = normalizeItem(row);
      const group = groupMap.get(`${budgetCode}|${groupCode}`);

      if (group) {
        group.children.push(item);
        return;
      }

      const main = mainMap.get(budgetCode);
      if (main) {
        main.children.push(item);
      } else {
        roots.push(item);
      }
    }
  });

  roots.sort(sortBySortOrder);
  roots.forEach((main) => {
    main.children.sort(sortBySortOrder);
    main.children.forEach((group) => {
      if (Array.isArray(group.children)) {
        group.children.sort(sortBySortOrder);
      }
    });
  });

  return filterBudgetAlcItemsHierarchy(roots, filters);
}

async function getBudgetAlcItemsData(filters) {
  let connection;

  try {
    connection = await getConnection();
    const whereParts = [
      "bal.RTARF_BUDGET_CODE LIKE '69%'",
      "bal.IS_ACTIVE = 1",
      "bal.LEVEL_NO = 7",
    ];
    const binds = {};

    addInFilter(
      whereParts,
      binds,
      "bal.RTARF_BUDGET_CODE",
      "rtarfBudgetCode",
      filters.rtarfBudgetCodes
    );

    const sql = `
      SELECT
        ou.UNIT_CODE,
        ou.UNIT_NAME,
        ou.RTARF_CODE,
        ou.PARENT_UNIT_CODE,
        bal.*
      FROM T_BUDGET_ALC_ITEMS bal
      LEFT JOIN TM_ORG_UNITS ou ON bal.NTD_UNIT = ou.UNIT_CODE
      WHERE ${whereParts.join("\n        AND ")}
      ORDER BY
        bal.LEVEL_NO,
        bal.RTARF_BUDGET_CODE,
        bal.GROUP_CODE,
        NVL(bal.SORT_ORDER, 999999)
    `;

    const result = await connection.execute(sql, binds);
    const rows = result.rows || [];
    const filteredRows = rows
      .filter((row) => rowMatchesFilters(row, filters))
      .sort(sortRowsForDisplay);

    return {
      total: filteredRows.length,
      data: buildBudgetAlcItemsHierarchy(rows, filters),
      rows: filteredRows,
    };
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

function normalizeBudgetYearInput(value) {
  const text = String(value ?? "").trim();
  if (!text) return [];

  const values = new Set([text]);

  if (/^\d{4}$/.test(text) && text.startsWith("25")) {
    values.add(text.slice(2));
  }

  if (/^\d{2}$/.test(text)) {
    values.add(`25${text}`);
  }

  return [...values];
}

function addViewExactFilter(whereParts, binds, fieldName, bindName, value) {
  const text = String(value ?? "").trim();
  if (!text || text.toLowerCase() === "all") return;

  binds[bindName] = text;
  whereParts.push(`TO_CHAR(${fieldName}) = :${bindName}`);
}

function addViewBudgetYearFilter(whereParts, binds, value) {
  const years = normalizeBudgetYearInput(value);
  if (!years.length) return;

  const bindNames = years.map((year, index) => {
    const bindName = `budgetYear${index}`;
    binds[bindName] = year;
    return `:${bindName}`;
  });

  whereParts.push(`TO_CHAR(BUDGET_YEAR) IN (${bindNames.join(", ")})`);
}

function buildViewFilters(query) {
  return {
    budgetYear: query.budget_year || query.budgetYear || query.year,
    planCode: query.plan_code || query.planCode,
    productCode: query.product_code || query.productCode,
    mainActivityCode: query.main_activity_code || query.mainActivityCode,
    subActivityCode: query.sub_activity_code || query.subActivityCode,
    runningNo: query.running_no || query.runningNo,
    responsibleUnit: query.responsible_unit || query.responsibleUnit,
  };
}

function buildViewWhere(filters) {
  const whereParts = ["1 = 1"];
  const binds = {};

  addViewBudgetYearFilter(whereParts, binds, filters.budgetYear);
  addViewExactFilter(whereParts, binds, "PLAN_CODE", "planCode", filters.planCode);
  addViewExactFilter(whereParts, binds, "PRODUCT_CODE", "productCode", filters.productCode);
  addViewExactFilter(
    whereParts,
    binds,
    "MAIN_ACTIVITY_CODE",
    "mainActivityCode",
    filters.mainActivityCode
  );
  addViewExactFilter(
    whereParts,
    binds,
    "SUB_ACTIVITY_CODE",
    "subActivityCode",
    filters.subActivityCode
  );
  addViewExactFilter(whereParts, binds, "RUNNING_NO", "runningNo", filters.runningNo);
  addViewExactFilter(
    whereParts,
    binds,
    "RESPONSIBLE_UNIT",
    "responsibleUnit",
    filters.responsibleUnit
  );

  return { whereParts, binds };
}

function toNumberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeViewRow(row) {
  return {
    alc_items_id: row.ALC_ITEMS_ID,
    budget_year: row.BUDGET_YEAR,
    plan_code: row.PLAN_CODE,
    plan_name: row.PLAN_NAME,
    product_code: row.PRODUCT_CODE,
    product_name: row.PRODUCT_NAME,
    main_activity_code: row.MAIN_ACTIVITY_CODE,
    main_activity_name: row.MAIN_ACTIVITY_NAME,
    sub_activity_code: row.SUB_ACTIVITY_CODE,
    sub_activity_name: row.SUB_ACTIVITY_NAME,
    budget_no: row.BUDGET_NO,
    running_no: row.RUNNING_NO,
    budget_name: row.BUDGET_NAME,
    group_name: row.GROUP_NAME,
    item_name: row.ITEM_NAME,
    work_description: row.WORK_DESCRIPTION,
    addr: row.ADDR,
    lat: toNumberOrNull(row.LAT),
    lon: toNumberOrNull(row.LON),
    quantity: toNumberOrNull(row.QUANTITY),
    unit_count_name: row.UNIT_COUNT_NAME,
    expense_type: row.EXPENSE_TYPE,
    gf_activity_code: row.GF_ACTIVITY_CODE,
    gf_budget_code: row.GF_BUDGET_CODE,
    gf_fund_code: row.GF_FUND_CODE,
    afdc_code: row.AFDC_CODE,
    allocated_amount: toNumberOrNull(row.ALLOCATED_AMOUNT),
    responsible_unit: row.RESPONSIBLE_UNIT,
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

function stripInternalMaps(node) {
  Object.keys(node).forEach((key) => {
    if (key.endsWith("_map")) {
      delete node[key];
      return;
    }

    if (Array.isArray(node[key])) {
      node[key].forEach(stripInternalMaps);
    }
  });

  return node;
}

function buildViewTree(rows) {
  const root = { plans: [], plan_map: new Map() };

  rows.forEach((sourceRow) => {
    const row = normalizeViewRow(sourceRow);
    const planKey = row.plan_code || "__NO_PLAN__";
    const productKey = row.product_code || "__NO_PRODUCT__";
    const mainActivityKey = row.main_activity_code || "__NO_MAIN_ACTIVITY__";
    const subActivityKey = row.sub_activity_code || "__NO_SUB_ACTIVITY__";
    const budgetItemKey = row.running_no || row.budget_name || "__NO_BUDGET_ITEM__";
    const groupKey = row.group_name || "__NO_GROUP__";

    const plan = getOrCreateChild(root, "plans", "plan_map", planKey, () => ({
      plan_code: row.plan_code,
      plan_name: row.plan_name,
      products: [],
    }));

    const product = getOrCreateChild(plan, "products", "product_map", productKey, () => ({
      product_code: row.product_code,
      product_name: row.product_name,
      main_activities: [],
    }));

    const mainActivity = getOrCreateChild(
      product,
      "main_activities",
      "main_activity_map",
      mainActivityKey,
      () => ({
        main_activity_code: row.main_activity_code,
        main_activity_name: row.main_activity_name,
        sub_activities: [],
      })
    );

    const subActivity = getOrCreateChild(
      mainActivity,
      "sub_activities",
      "sub_activity_map",
      subActivityKey,
      () => ({
        sub_activity_code: row.sub_activity_code,
        sub_activity_name: row.sub_activity_name,
        budget_items: [],
      })
    );

    const budgetItem = getOrCreateChild(
      subActivity,
      "budget_items",
      "budget_item_map",
      budgetItemKey,
      () => ({
        running_no: row.running_no,
        budget_no: row.budget_no,
        budget_name: row.budget_name,
        groups: [],
      })
    );

    const group = getOrCreateChild(budgetItem, "groups", "group_map", groupKey, () => ({
      group_name: row.group_name,
      items: [],
    }));

    group.items.push({
      alc_items_id: row.alc_items_id,
      item_code: row.afdc_code,
      item_name: row.item_name,
      work_description: row.work_description,
      addr: row.addr,
      lat: row.lat,
      lon: row.lon,
      quantity: row.quantity,
      unit_count_name: row.unit_count_name,
      expense_type: row.expense_type,
      gf_activity_code: row.gf_activity_code,
      gf_budget_code: row.gf_budget_code,
      gf_fund_code: row.gf_fund_code,
      afdc_code: row.afdc_code,
      allocated_amount: row.allocated_amount,
      responsible_unit: row.responsible_unit,
    });
  });

  return root.plans.map(stripInternalMaps);
}

async function queryViewBudgetAlcItems(filters) {
  let connection;

  try {
    connection = await getConnection();
    const { whereParts, binds } = buildViewWhere(filters);
    const sql = `
      SELECT
        ALC_ITEMS_ID,
        BUDGET_YEAR,
        PLAN_CODE,
        PLAN_NAME,
        PRODUCT_CODE,
        PRODUCT_NAME,
        MAIN_ACTIVITY_CODE,
        MAIN_ACTIVITY_NAME,
        SUB_ACTIVITY_CODE,
        SUB_ACTIVITY_NAME,
        BUDGET_NO,
        RUNNING_NO,
        BUDGET_NAME,
        GROUP_NAME,
        ITEM_NAME,
        WORK_DESCRIPTION,
        ADDR,
        LAT,
        LON,
        QUANTITY,
        UNIT_COUNT_NAME,
        EXPENSE_TYPE,
        GF_ACTIVITY_CODE,
        GF_BUDGET_CODE,
        GF_FUND_CODE,
        AFDC_CODE,
        ALLOCATED_AMOUNT,
        RESPONSIBLE_UNIT
      FROM VIEW_BUDGET_ALC_ITEMS
      WHERE ${whereParts.join("\n        AND ")}
      ORDER BY
        PLAN_CODE,
        PRODUCT_CODE,
        MAIN_ACTIVITY_CODE,
        SUB_ACTIVITY_CODE,
        RUNNING_NO,
        GROUP_NAME,
        AFDC_CODE,
        ALC_ITEMS_ID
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

function uniqueOptions(rows, valueField, labelField, labelFormatter) {
  const map = new Map();

  rows.forEach((row) => {
    const value = String(row[valueField] ?? "").trim();
    if (!value || map.has(value)) return;

    const label = labelFormatter
      ? labelFormatter(row)
      : [row[valueField], row[labelField]].filter(Boolean).join(" ");
    map.set(value, { value, label: String(label || value) });
  });

  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, "th", { numeric: true }));
}

async function getBudgetAlcItemsFlatFromView(req, res) {
  try {
    const filters = buildViewFilters(req.query);
    const rows = await queryViewBudgetAlcItems(filters);

    res.json({
      status: "success",
      count: rows.length,
      filters,
      data: rows.map(normalizeViewRow),
    });
  } catch (err) {
    console.error("getBudgetAlcItemsFlatFromView error:", err);
    const dbConnectionError = isDbConnectionError(err);

    res.status(dbConnectionError ? 503 : 500).json({
      status: "error",
      error_type: dbConnectionError ? "db_connection_timeout" : "server_error",
      message: "เกิดข้อผิดพลาดในการดึงข้อมูลรายการงบประมาณ",
      detail: err.message,
    });
  }
}

async function getBudgetAlcItemsTree(req, res) {
  try {
    const filters = buildViewFilters(req.query);
    const rows = await queryViewBudgetAlcItems(filters);

    res.json({
      status: "success",
      count: rows.length,
      filters,
      data: buildViewTree(rows),
    });
  } catch (err) {
    console.error("getBudgetAlcItemsTree error:", err);
    const dbConnectionError = isDbConnectionError(err);

    res.status(dbConnectionError ? 503 : 500).json({
      status: "error",
      error_type: dbConnectionError ? "db_connection_timeout" : "server_error",
      message: "เกิดข้อผิดพลาดในการดึงข้อมูลโครงสร้างรายการงบประมาณ",
      detail: err.message,
    });
  }
}

async function getBudgetAlcItemsFilters(req, res) {
  try {
    const filters = buildViewFilters(req.query);
    const rows = await queryViewBudgetAlcItems(filters);

    res.json({
      status: "success",
      filters,
      data: {
        years: uniqueOptions(rows, "BUDGET_YEAR", "BUDGET_YEAR", (row) =>
          String(row.BUDGET_YEAR ?? "").trim()
        ),
        plans: uniqueOptions(rows, "PLAN_CODE", "PLAN_NAME"),
        products: uniqueOptions(rows, "PRODUCT_CODE", "PRODUCT_NAME"),
        main_activities: uniqueOptions(rows, "MAIN_ACTIVITY_CODE", "MAIN_ACTIVITY_NAME"),
        sub_activities: uniqueOptions(rows, "SUB_ACTIVITY_CODE", "SUB_ACTIVITY_NAME"),
        budget_items: uniqueOptions(rows, "RUNNING_NO", "BUDGET_NAME"),
        responsible_units: uniqueOptions(rows, "RESPONSIBLE_UNIT", "RESPONSIBLE_UNIT", (row) =>
          String(row.RESPONSIBLE_UNIT ?? "").trim()
        ),
      },
    });
  } catch (err) {
    console.error("getBudgetAlcItemsFilters error:", err);
    const dbConnectionError = isDbConnectionError(err);

    res.status(dbConnectionError ? 503 : 500).json({
      status: "error",
      error_type: dbConnectionError ? "db_connection_timeout" : "server_error",
      message: "เกิดข้อผิดพลาดในการดึงตัวกรองรายการงบประมาณ",
      detail: err.message,
    });
  }
}

// GET /api/budget-alc-items
async function getBudgetAlcItems(req, res) {
  try {
    const filters = buildFilters(req.query);
    const { total, data, rows } = await getBudgetAlcItemsData(filters);
    const flat = String(req.query.flat || "").toLowerCase() === "true";

    res.json({
      status: "success",
      count: total,
      filters: {
        rtarf_budget_code: filters.rtarfBudgetCodes,
        group_code: filters.groupCodes,
        ntd_unit: filters.ntdUnits,
        unit_code: filters.unitCodes,
      },
      data: flat ? rows : data,
    });
  } catch (err) {
    console.error("getBudgetAlcItems error:", err);
    const dbConnectionError = isDbConnectionError(err);

    res.status(dbConnectionError ? 503 : 500).json({
      status: "error",
      error_type: dbConnectionError ? "db_connection_timeout" : "server_error",
      message: "เกิดข้อผิดพลาดในการดึงข้อมูลรายการงบประมาณ",
      detail: err.message,
    });
  }
}

module.exports = {
  getBudgetAlcItems,
  getBudgetAlcItemsFlatFromView,
  getBudgetAlcItemsTree,
  getBudgetAlcItemsFilters,
};
