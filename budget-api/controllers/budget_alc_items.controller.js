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
};
