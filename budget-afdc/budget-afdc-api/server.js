const express = require("express");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const swaggerUi = require("swagger-ui-express");
require("dotenv").config();
const openApiDocument = require("./docs/openapi");

const app = express();
const port = process.env.PORT || 3010;

app.use(cors());
app.use(express.json({ limit: "50mb" }));

app.get("/api-docs.json", (_req, res) => {
  res.json(openApiDocument);
});

app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(openApiDocument, {
    customSiteTitle: "Budget AFDC API Docs",
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
    },
  })
);

app.use(
  "/fonts",
  express.static(path.join(__dirname, "public/fonts"), {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".woff2")) res.set("Content-Type", "font/woff2");
      if (filePath.endsWith(".woff")) res.set("Content-Type", "font/woff");
      if (filePath.endsWith(".ttf")) res.set("Content-Type", "font/ttf");
      res.set("Access-Control-Allow-Origin", "*");
    },
  })
);

app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    setHeaders: (res) => {
      res.set("Access-Control-Allow-Origin", "*");
    },
  })
);

app.use("/api/auth", require("./routes/auth.routes"));
app.use("/api/authz", require("./routes/authz.routes"));
app.use("/api/import", require("./routes/import.routes"));
app.use("/api/budgets", require("./routes/budgets.routes"));
app.use("/api/budgetcalendar", require("./routes/budgetcalendar.routes"));
app.use("/api/duty", require("./routes/duty.routes"));
app.use("/api/org", require("./routes/org.routes"));
app.use("/api/org-units", require("./routes/org-units.routes"));
app.use("/api/budget-alc-items", require("./routes/budget-alc-items.routes"));
app.use("/api/budget-control-items", require("./routes/budget-control-items.routes"));
app.use("/api/budget-gfmis", require("./routes/budgetGfmis.routes"));

app.get("/api/org-unit-tree", (_req, res) => {
  try {
    const filePath = path.join(__dirname, "data", "org_unit_tree.json");
    const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
    res.json(data);
  } catch (err) {
    console.error("GET /api/org-unit-tree error:", err);
    res.status(500).json({
      success: false,
      message: "cannot read org_unit_tree.json",
      detail: err.message,
    });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "budget-afdc-api" });
});

app.listen(port, () => {
  console.log(`AFDC API Server running on http://localhost:${port}`);
});
