const baseUrl = process.env.SWAGGER_SERVER_URL || "/";

const commonErrorResponses = {
  400: {
    description: "Bad request",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorResponse" },
      },
    },
  },
  500: {
    description: "Internal server error",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorResponse" },
      },
    },
  },
};

module.exports = {
  openapi: "3.0.3",
  info: {
    title: "Budget AFDC API",
    version: "1.0.0",
    description: "API documentation for the standalone Budget AFDC service.",
  },
  servers: [
    {
      url: baseUrl,
      description: "Current API server",
    },
  ],
  tags: [
    { name: "System" },
    { name: "Auth" },
    { name: "Authorization" },
    { name: "Import" },
    { name: "Budgets" },
    { name: "Org Units" },
    { name: "Budget Items" },
    { name: "Budget Control Items" },
    { name: "Budget GFMIS" },
  ],
  paths: {
    "/api/health": {
      get: {
        tags: ["System"],
        summary: "Health check",
        responses: {
          200: {
            description: "Service is available",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok: { type: "boolean", example: true },
                    service: { type: "string", example: "budget-afdc-api" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Login through RDP authentication",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["username", "password"],
                properties: {
                  username: { type: "string", example: "user.name" },
                  password: { type: "string", format: "password", example: "password" },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "Login success",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    token: { type: "string" },
                    refreshToken: { type: "string" },
                    userType: { type: "string" },
                    profile: { type: "object", additionalProperties: true },
                  },
                },
              },
            },
          },
          ...commonErrorResponses,
        },
      },
    },
    "/api/auth/refresh": {
      post: {
        tags: ["Auth"],
        summary: "Refresh access token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["refreshToken"],
                properties: {
                  refreshToken: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "Token refreshed",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    token: { type: "string" },
                    refreshToken: { type: "string" },
                  },
                },
              },
            },
          },
          ...commonErrorResponses,
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Logout placeholder endpoint",
        responses: {
          200: {
            description: "Logout accepted",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { ok: { type: "boolean", example: true } },
                },
              },
            },
          },
        },
      },
    },
    "/api/authz/me": {
      get: {
        tags: ["Authorization"],
        summary: "Get current user's authorization role",
        parameters: [{ $ref: "#/components/parameters/AuthorizationHeader" }],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/authz/roles": {
      get: {
        tags: ["Authorization"],
        summary: "List roles",
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/authz/users": {
      get: {
        tags: ["Authorization"],
        summary: "List authorization users",
        parameters: [
          { name: "active", in: "query", schema: { type: "boolean" } },
          { name: "q", in: "query", schema: { type: "string" } },
          { name: "unitGroupCode", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
      post: {
        tags: ["Authorization"],
        summary: "Create authorization user",
        requestBody: { $ref: "#/components/requestBodies/GenericJsonBody" },
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/authz/users/{personId}": {
      get: {
        tags: ["Authorization"],
        summary: "Get authorization user by person ID",
        parameters: [{ $ref: "#/components/parameters/PersonIdPath" }],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          404: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
      put: {
        tags: ["Authorization"],
        summary: "Update authorization user",
        parameters: [{ $ref: "#/components/parameters/PersonIdPath" }],
        requestBody: { $ref: "#/components/requestBodies/GenericJsonBody" },
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
      delete: {
        tags: ["Authorization"],
        summary: "Delete authorization user",
        parameters: [{ $ref: "#/components/parameters/PersonIdPath" }],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/authz/users/{personId}/cancel": {
      patch: {
        tags: ["Authorization"],
        summary: "Deactivate authorization user",
        parameters: [{ $ref: "#/components/parameters/PersonIdPath" }],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/authz/users/{personId}/activate": {
      patch: {
        tags: ["Authorization"],
        summary: "Activate authorization user",
        parameters: [{ $ref: "#/components/parameters/PersonIdPath" }],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/import/preview": {
      get: {
        tags: ["Import"],
        summary: "Read saved import preview",
        responses: {
          200: {
            description: "Import preview data",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SuccessResponse" },
              },
            },
          },
          ...commonErrorResponses,
        },
      },
    },
    "/api/import/confirm": {
      post: {
        tags: ["Import"],
        summary: "Save import preview rows to JSON",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["rows"],
                properties: {
                  fileName: { type: "string", example: "budget.xlsx" },
                  rows: {
                    type: "array",
                    items: { type: "object", additionalProperties: true },
                  },
                  tree: {
                    type: "array",
                    nullable: true,
                    items: { type: "object", additionalProperties: true },
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/budgets": {
      get: {
        tags: ["Budgets"],
        summary: "List budgets or get one fiscal year",
        parameters: [
          {
            name: "year",
            in: "query",
            required: false,
            schema: { type: "integer", example: 2569 },
          },
        ],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          404: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/org-units": {
      get: {
        tags: ["Org Units"],
        summary: "List organization units",
        parameters: [
          {
            name: "flat",
            in: "query",
            required: false,
            schema: { type: "boolean", default: false },
          },
        ],
        responses: {
          200: {
            description: "Organization unit hierarchy or flat list",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ListResponse" },
              },
            },
          },
          ...commonErrorResponses,
        },
      },
    },
    "/api/org-units/{unitCode}": {
      get: {
        tags: ["Org Units"],
        summary: "Get organization unit and direct children",
        parameters: [
          {
            name: "unitCode",
            in: "path",
            required: true,
            schema: { type: "string", example: "0101" },
          },
        ],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          404: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/budget-alc-items": {
      get: {
        tags: ["Budget Items"],
        summary: "List allocated budget items",
        parameters: [
          { name: "rtarf_budget_code", in: "query", schema: { type: "string" }, description: "Comma-separated RTARF budget codes" },
          { name: "group_code", in: "query", schema: { type: "string" }, description: "Comma-separated group codes" },
          { name: "ntd_unit", in: "query", schema: { type: "string" }, description: "Comma-separated NTD units" },
          { name: "unit_code", in: "query", schema: { type: "string" }, description: "Comma-separated unit codes" },
          { name: "flat", in: "query", schema: { type: "boolean", default: false } },
        ],
        responses: {
          200: {
            description: "Budget allocation item data",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ListResponse" },
              },
            },
          },
          503: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/budget-alc-items/flat": {
      get: {
        tags: ["Budget Items"],
        summary: "List allocated budget items from VIEW_BUDGET_ALC_ITEMS",
        parameters: [
          { name: "budget_year", in: "query", schema: { type: "string", example: "2569" } },
          { name: "plan_code", in: "query", schema: { type: "string" } },
          { name: "product_code", in: "query", schema: { type: "string" } },
          { name: "main_activity_code", in: "query", schema: { type: "string" } },
          { name: "sub_activity_code", in: "query", schema: { type: "string" } },
          { name: "running_no", in: "query", schema: { type: "string" } },
          { name: "responsible_unit", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          503: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/budget-alc-items/tree": {
      get: {
        tags: ["Budget Items"],
        summary: "Get allocated budget items as plan/product/activity hierarchy",
        parameters: [
          { name: "budget_year", in: "query", schema: { type: "string", example: "2569" } },
          { name: "plan_code", in: "query", schema: { type: "string" } },
          { name: "product_code", in: "query", schema: { type: "string" } },
          { name: "main_activity_code", in: "query", schema: { type: "string" } },
          { name: "sub_activity_code", in: "query", schema: { type: "string" } },
          { name: "running_no", in: "query", schema: { type: "string" } },
          { name: "responsible_unit", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          503: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/budget-alc-items/filters": {
      get: {
        tags: ["Budget Items"],
        summary: "Get filter options for allocated budget items",
        parameters: [
          { name: "budget_year", in: "query", schema: { type: "string", example: "2569" } },
          { name: "plan_code", in: "query", schema: { type: "string" } },
          { name: "product_code", in: "query", schema: { type: "string" } },
          { name: "main_activity_code", in: "query", schema: { type: "string" } },
          { name: "sub_activity_code", in: "query", schema: { type: "string" } },
          { name: "responsible_unit", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          503: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/budget-control-items/flat": {
      get: {
        tags: ["Budget Control Items"],
        summary: "List budget control items from VIEW_BUDGET_CONTROL_ITEMS",
        parameters: [
          { name: "budget_year", in: "query", schema: { type: "string", example: "2569" } },
          { name: "head_type", in: "query", schema: { type: "string" }, description: "Optional head type filter. Omit to return all types." },
          { name: "plan_name", in: "query", schema: { type: "string" } },
          { name: "product_name", in: "query", schema: { type: "string" } },
          { name: "main_activity_name", in: "query", schema: { type: "string" } },
          { name: "sub_activity_name", in: "query", schema: { type: "string" } },
          { name: "rtarf_code", in: "query", schema: { type: "string" } },
          { name: "afdc_code", in: "query", schema: { type: "string" } },
          { name: "responsible_unit", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          503: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/budget-control-items/tree": {
      get: {
        tags: ["Budget Control Items"],
        summary: "Get budget control items as plan/product/activity hierarchy",
        description:
          "Returns plan -> product -> main activity -> sub activity -> budget item -> AFDC code -> sub item details.",
        parameters: [
          { name: "budget_year", in: "query", schema: { type: "string", example: "2569" } },
          { name: "head_type", in: "query", schema: { type: "string" }, description: "Optional head type filter. Omit to return all types." },
          { name: "plan_name", in: "query", schema: { type: "string" } },
          { name: "product_name", in: "query", schema: { type: "string" } },
          { name: "main_activity_name", in: "query", schema: { type: "string" } },
          { name: "sub_activity_name", in: "query", schema: { type: "string" } },
          { name: "rtarf_code", in: "query", schema: { type: "string" } },
          { name: "afdc_code", in: "query", schema: { type: "string" } },
          { name: "responsible_unit", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { $ref: "#/components/responses/GenericJson" },
          503: { $ref: "#/components/responses/GenericJson" },
          ...commonErrorResponses,
        },
      },
    },
    "/api/budget-gfmis": {
      get: {
        tags: ["Budget GFMIS"],
        summary: "List GFMIS budget mapping rows",
        parameters: [
          { name: "year", in: "query", required: true, schema: { type: "integer", example: 2569 } },
          { name: "plan_code", in: "query", schema: { type: "string" } },
          { name: "product_code", in: "query", schema: { type: "string" } },
          { name: "activity_code", in: "query", schema: { type: "string" } },
          { name: "q", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: {
            description: "GFMIS budget mapping data",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    budget_year: { type: "integer" },
                    summary: { type: "object", additionalProperties: true },
                    data: {
                      type: "array",
                      items: { type: "object", additionalProperties: true },
                    },
                  },
                },
              },
            },
          },
          ...commonErrorResponses,
        },
      },
    },
  },
  components: {
    parameters: {
      AuthorizationHeader: {
        name: "Authorization",
        in: "header",
        required: false,
        schema: { type: "string" },
        description: "RDP access token where required by the endpoint.",
      },
      PersonIdPath: {
        name: "personId",
        in: "path",
        required: true,
        schema: { type: "string" },
      },
    },
    requestBodies: {
      GenericJsonBody: {
        required: true,
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
    },
    responses: {
      GenericJson: {
        description: "JSON response",
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
    },
    schemas: {
      SuccessResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string" },
          data: { type: "object", additionalProperties: true },
        },
      },
      ListResponse: {
        type: "object",
        properties: {
          status: { type: "string", example: "success" },
          count: { type: "integer" },
          data: {
            type: "array",
            items: { type: "object", additionalProperties: true },
          },
        },
      },
      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          status: { type: "string", example: "error" },
          message: { type: "string" },
          error: { type: "string" },
          detail: { type: "string" },
        },
        additionalProperties: true,
      },
    },
  },
};
