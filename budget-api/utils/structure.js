// utils/structure.js

function buildHierarchy(data) {
  const yearMap = {};

  data.forEach(row => {
    const yearKey = row.BUDGET_YEAR;
    const reqKey = `${yearKey}-${row.BUDGET_REQUEST_ID}`;
    const act1Key = `${reqKey}-${row.ORDER_ACT1}`;
    const act2Key = `${act1Key}-${row.ORDER_ACT2}`;
    const act3Key = `${act2Key}-${row.ORDER_ACT3}`;

    // ✅ Year level
    if (!yearMap[yearKey]) {
      yearMap[yearKey] = {
        budget_year: row.BUDGET_YEAR,
        requests: {}
      };
    }

    // ✅ Request level
    if (!yearMap[yearKey].requests[reqKey]) {
      yearMap[yearKey].requests[reqKey] = {
        budget_request_id: row.BUDGET_REQUEST_ID,
        request_name: row.REQUEST_NAME,
        act1_list: {}
      };
    }

    const reqNode = yearMap[yearKey].requests[reqKey];

    // ✅ ACT1 level
    if (!reqNode.act1_list[act1Key]) {
      reqNode.act1_list[act1Key] = {
        order_act1: row.ORDER_ACT1,
        act1: row.ACT1,
        act1_amount: 0,  // ใช้สะสมยอด
        act2_list: {}
      };
    }

    // ✅ ACT2 level
    if (!reqNode.act1_list[act1Key].act2_list[act2Key]) {
      reqNode.act1_list[act1Key].act2_list[act2Key] = {
        order_act2: row.ORDER_ACT2,
        act2: row.ACT2,
        act3_list: {}
      };
    }

    // ✅ ACT3 level
    if (!reqNode.act1_list[act1Key].act2_list[act2Key].act3_list[act3Key]) {
      reqNode.act1_list[act1Key].act2_list[act2Key].act3_list[act3Key] = {
        order_act3: row.ORDER_ACT3,
        act3: row.ACT3,
        costs: []
      };
    }

    // ✅ COST level
    if (row.COST_NAME) {
      const costItem = {
        cost_name: row.COST_NAME,
        cost_unit_name: row.COST_UNIT_NAME,
        cost_form: row.COST_FORM,
        rc_cost_name: row.RC_COST_NAME,
        quantity: row.QUANTITY,
        cost_amount: row.COST_AMOUNT,
        multiplier: row.MULTIPLIER,
        amount_total: row.AMOUNT_TOTAL
      };

      reqNode.act1_list[act1Key]
        .act2_list[act2Key]
        .act3_list[act3Key]
        .costs.push(costItem);

      // ✅ สะสมยอดรวม ACT1
      if (row.AMOUNT_TOTAL) {
        reqNode.act1_list[act1Key].act1_amount += Number(row.AMOUNT_TOTAL);
      }
    }

  });

  // ✅ สร้างรูปแบบ JSON ที่ต้องการ
  return Object.values(yearMap).map(year => ({
    ...year,
    requests: Object.values(year.requests).map(req => {

      // ✅ รวมยอด Request
      const requestTotal = Object.values(req.act1_list)
        .reduce((sum, act1) => sum + Number(act1.act1_amount || 0), 0);

      return {
        ...req,

        
        // ✅ รวมทั้ง Request
        request_total: [
          {
            request_total_text: 'รวมทั้งสิ้น',
            request_total_amount: requestTotal.toFixed(2)
          }
        ],
        
        

        // ✅ ACT1 list
        act1_list: Object.values(req.act1_list).map(act1 => ({
          order_act1: act1.order_act1,
          act1: act1.act1,

          // ✅ รวมแต่ละ ACT1
          act1_total: [
            {
              act1_total_text: `รวม ${act1.act1}`,
              act1_total_amount: act1.act1_amount.toFixed(2)
            }
          ],

          act2_list: Object.values(act1.act2_list).map(act2 => ({
            ...act2,
            act3_list: Object.values(act2.act3_list)
          }))
        }))
      };
    })
  }));
}

module.exports = { buildHierarchy };
