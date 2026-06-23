const oracledb = require('oracledb');
require('dotenv').config();

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

/*async function getConnection() {
  return await oracledb.getConnection({
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectString: process.env.DB_CONNECT_STRING,
  });
}*/

async function getConnection() {
  try {
    return await oracledb.getConnection({
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      connectString: process.env.DB_CONNECT_STRING,
    });
  } catch (err) {
    // log แค่ข้อความสั้น ๆ
    console.error('DB error:', err.message);
    // ส่ง error กลับไปให้คนเรียกจัดการต่อ
    throw err;
  }
}

module.exports = { getConnection };
