const express = require('express');
const path = require('path');
const cors = require('cors');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

// ✅ เปิด CORS ให้ทุกโดเมน
app.use(cors());
app.use(express.json({ limit: "50mb" }));

// ✅ ระบุโฟลเดอร์ฟอนต์ เช่น /public/fonts
app.use('/fonts', express.static(path.join(__dirname, 'public/fonts'), {
  setHeaders: (res, filePath) => {
    // MIME ถูกต้อง (สำคัญมาก)
    if (filePath.endsWith('.woff2')) res.set('Content-Type', 'font/woff2');
    if (filePath.endsWith('.woff'))  res.set('Content-Type', 'font/woff');
    if (filePath.endsWith('.ttf'))   res.set('Content-Type', 'font/ttf');

    // ✅ เปิด CORS ให้เรียกจาก IP/PORT อื่นได้
    res.set('Access-Control-Allow-Origin', '*');  
    // หรือเจาะจง origin
    // res.set('Access-Control-Allow-Origin', 'http://10.142.27.202:5173');
  }
}));



const authzRoutes = require("./routes/authz.routes");
app.use("/api/authz", authzRoutes);

const importRoutes = require("./routes/import.routes");
app.use("/api/import", importRoutes);


// ✅ Routes
const budgetRoutes = require('./routes/budget.routes');
app.use('/api/budget', budgetRoutes);


const budgetControlRoutes = require('./routes/budget-control.routes');
app.use('/api/budget-control', budgetControlRoutes);

// ✅ เพิ่ม API budget-ctrl_card_result
const budgetCtrlCardResultRoutes = require("./routes/budget-ctrl_card_result.routes");
app.use("/api/budget-ctrl_card_result", budgetCtrlCardResultRoutes);


// ✅ /api/request ใช้ไฟล์ request.routes.js
const requestRoutes = require('./routes/request.routes');
app.use('/api/request', requestRoutes);

// ✅ /api/request01 ใช้ไฟล์ request01.routes.js
const request01Routes = require('./routes/request01.routes');
app.use('/api/request01', request01Routes);

const request01ReportRoutes = require('./routes/request01-report.routes');
app.use('/report/request01', request01ReportRoutes);

const request05Routes = require('./routes/request05.routes');
app.use('/api/request05', request05Routes);



const request05ReportRoutes = require('./routes/request05-report.routes');
app.use('/report/request05', request05ReportRoutes);

//const request05ReportRoutes = require('./routes/request05-report.routes');
//app.use('/Report/request05', request05ReportRoutes);



// ✅ /api/request05 ใช้ไฟล์ request05.routes.js
//const requestRoutes05 = require('./routes/request05.routes');
//app.use('/api/request05', requestRoutes05);

// ✅ Routes
//const budgetReport = require('./routes/budget-report.routes');
//app.use('/Report/budget-report', budgetReport);

// ✅ /Report/request → redirect ZIP report
const requestReportRoutes = require('./routes/request-report.routes');
app.use('/report/request-report', requestReportRoutes);


// ✅ Routes
//const budgetControl = require('./routes/budget-control-report.routes');
//app.use('/service/budget-control', budgetControl);


const indicatorRoutes = require('./routes/indicator.routes');
app.use('/api/indicator', indicatorRoutes);


const budgetCalendarRoutes = require('./routes/budgetcalendar.routes');
app.use('/api/budgetcalendar', budgetCalendarRoutes);

const googleCalendarRoutes = require("./routes/google-calendar.routes");
app.use("/api/google-calendar", googleCalendarRoutes);


const orgRoutes = require('./routes/org.routes');
app.use('/api/org', orgRoutes);

const orgUnitsRoutes = require("./routes/org-units.routes");
app.use("/api/org-units", orgUnitsRoutes);


const budgetExecutionRoutes = require('./routes/budget-execution.routes');
app.use('/api/budget-execution', budgetExecutionRoutes);


const requestCostIndexRoutes = require('./routes/request-costindex.routes');
app.use('/api/request-costindex', requestCostIndexRoutes);

const projectRoutes = require('./routes/project.routes');
app.use('/api/project', projectRoutes);

const dutyRoutes = require('./routes/duty.routes');
app.use('/api/duty', dutyRoutes);

const personRoutes = require("./routes/person.routes");
app.use("/api/person", personRoutes);

// ✅ Auth (internal proxy to RDP)
const authRoutes = require("./routes/auth.routes");
app.use("/api/auth", authRoutes);

const budgetsRoutes = require("./routes/budgets.routes");
app.use("/api/budgets", budgetsRoutes);

const budgetAlcItemsRoutes = require("./routes/budget-alc-items.routes");
app.use("/api/budget-alc-items", budgetAlcItemsRoutes);


const budgetGfmisRoutes = require("./routes/budgetGfmis.routes");

app.use("/api/budget-gfmis", budgetGfmisRoutes);


app.listen(port, () => {
  console.log(`✅ API Server running on http://localhost:${port}`);
});

