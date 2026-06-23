export const money = (v) =>
  Number(v || 0).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const makeKey = (...parts) =>
  parts
    .map((p) => String(p ?? ""))
    .join("-")
    .replace(/\s+/g, "_");

// 👉 format รหัสงบ
export const formatBudgetCode = (code) => {
  if (!code) return "-";

  const str = String(code).padStart(23, "0");

  return [
    str.slice(0, 2),
    str.slice(2, 4),
    str.slice(4, 6),
    str.slice(6, 8),
    str.slice(8, 10),
    str.slice(10, 12),
    str.slice(12, 16),
    str.slice(16, 21),
    str.slice(21, 23),
  ].join("-");
};

// 👉 ตรวจรหัส 99 (ตำแหน่ง 11-12)
export const isCode99 = (code) => {
  const str = String(code || "").padStart(23, "0");
  return str.slice(10, 12) === "99";
};

// 👉 build tree
export function buildTreeRows(data = []) {
  return data.map((plan, planIndex) => ({
    key: plan.key || makeKey("plan", plan.plan_no, planIndex),
    level: "แผนงาน",
    code: plan.plan_no,
    name: plan.plan_name,
    ...plan.summary,
    children: (plan.products || []).map((product, productIndex) => ({
      key:
        product.key ||
        makeKey("product", plan.plan_no, product.product_no, productIndex),
      level: "ผลผลิต",
      code: product.product_no,
      name: product.product_name,
      ...product.summary,
      children: (product.main_activities || []).map(
        (main, mainIndex) => ({
          key:
            main.key ||
            makeKey(
              "main",
              product.product_no,
              main.main_activity_no,
              mainIndex
            ),
          level: "กิจกรรมหลัก",
          code: main.main_activity_no,
          name: main.main_activity_name,
          ...main.summary,
          children: (main.sub_activities || []).map(
            (sub, subIndex) => ({
              key:
                sub.key ||
                makeKey(
                  "sub",
                  main.main_activity_no,
                  sub.sub_activity_no,
                  subIndex
                ),
              level: "กิจกรรมรอง",
              code: sub.sub_activity_no,
              name: sub.sub_activity_name,
              ...sub.summary,
              children: (sub.budgets || []).map(
                (budget, budgetIndex) => ({
                  key:
                    budget.key ||
                    makeKey(
                      "budget",
                      sub.sub_activity_no,
                      budget.main_name,
                      budgetIndex
                    ),
                  level: "งบรายจ่าย",
                  code: "",
                  name: budget.main_name,
                  ...budget.summary,
                  children: (budget.items || []).map(
                    (item, itemIndex) => ({
                      key:
                        item.key ||
                        makeKey(
                          "item",
                          budget.main_name,
                          item.running_no,
                          item.name,
                          itemIndex
                        ),
                      level: "รายการ",
                      code: item.running_no,
                      running_no: item.running_no,
                      name: item.name,
                      total_allocate: item.total_allocate,
                      pay: item.pay,
                      trans_in: item.trans_in,
                      trans_out: item.trans_out,
                      send_back: item.send_back,
                      net: item.net,
                      request: item.request,
                      ch: item.ch,
                      withdraw: item.withdraw,
                      withdraw_over: item.withdraw_over,
                      withdraw_net: item.withdraw_net,
                      total_net: item.total_net,
                    })
                  ),
                })
              ),
            })
          ),
        })
      ),
    })),
  }));
}

// 👉 helper: loop ทุก node (รองรับ tree + raw)
const walkAllItems = (data = [], cb) => {
  const loop = (items) => {
    items.forEach((item) => {
      if (
        item.level === "รายการ" ||
        item.running_no ||
        item.pay !== undefined ||
        item.send_back !== undefined
      ) {
        cb(item);
      }

      if (item.children?.length) loop(item.children);

      // รองรับ raw
      if (item.products) loop(item.products);
      if (item.main_activities) loop(item.main_activities);
      if (item.sub_activities) loop(item.sub_activities);
      if (item.budgets) loop(item.budgets);
      if (item.items) loop(item.items);
    });
  };

  loop(data);
};

// 👉 sum เฉพาะรหัส 99
/*export const sumCode99FromTree = (rows = []) => {
  let total = 0;

  walkAllItems(rows, (item) => {
    if (isCode99(item.running_no)) {
      total += Number(item.total_net || 0);
    }
  });

  return total;
};*/

export const sumCode99FromTree = (rows = []) => {
  let total = 0;

  walkAllItems(rows, (item) => {
    if (!item.running_no) return;

    if (isCode99(item.running_no)) {
      total += Number(item.total_net || 0);
    }
  });

  return total;
};

// 👉 dashboard (สำคัญ)
/*
export const calcDashboardValues = (rows = []) => {
  let pay99 = 0;
  let sendBack = 0;

  walkAllItems(rows, (item) => {
    if (isCode99(item.running_no)) {
      pay99 += Number(item.pay || 0);
    }

    sendBack += Number(item.send_back || 0);
  });

  return {
    pay99,
    sendBack,
  };
};*/

export const calcDashboardValues = (rows = []) => {
  let pay99 = 0;
  let sendBack = 0;

  walkAllItems(rows, (item) => {
    // ✅ คิดเฉพาะรายการจริงเท่านั้น
    if (!item.running_no) return;

    if (isCode99(item.running_no)) {
      pay99 += Number(item.pay || 0);
    }

    sendBack += Number(item.send_back || 0);
  });

  return {
    pay99,
    sendBack,
  };
};

// 👉 expand key
export function collectAllKeys(rows = []) {
  const keys = [];

  const walk = (items = []) => {
    items.forEach((item) => {
      if (item.children?.length) {
        keys.push(item.key);
        walk(item.children);
      }
    });
  };

  walk(rows);
  return keys;
}