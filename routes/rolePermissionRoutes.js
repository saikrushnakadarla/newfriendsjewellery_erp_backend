const express = require("express");
const router = express.Router();

const db = require("../db"); // callback pool from mysql2

// Always valid, even if the usertype table is empty or unreachable
const DEFAULT_ROLES = ["super admin", "admin", "operator"];

const MODULES = [
  "user_master",
  "customer_master",
  "supplier_master",
  "category_master",
  "subcategory_master",
  "purity",
  "metal_type",
  "design_master",
  "accounts",
  "worker_master",
  "festival_offers",
  "rates",
  "company_info",
  "sales",
  "sales_return",
  "estimate",
  "stock",
  "payments",
  "receipts",
  "purchase",
  "repairs",
  "orders",
  "urd_purchase",
  "manufacture", // NEW
  "temporary_loan", // NEW
  "ledger",
  "profit_loss",
  "balance_sheet",
  "trial_balance",
  "stock_report",
  "sales_report",
  "sales_balance_report",
  "estimate_report",
  "purchase_report",
  "purchase_balance_report",
  "repairs_report",
  "urd_purchase_report",
  "rates_report",
  "item_sales_report",
  "weight_category_report",
];

const ACTIONS = ["create", "read", "update", "delete"];

// Same normalisation used when a user type is created: trim, single spaces, lowercase
const normalizeRole = (role) =>
  String(role || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

// ---- Promisify helpers (callback mysql2 → Promise) ----
const query = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.query(sql, params, (err, results) => {
      if (err) return reject(err);
      resolve(results);
    });
  });

const getConnection = () =>
  new Promise((resolve, reject) => {
    db.getConnection((err, conn) => {
      if (err) return reject(err);
      resolve(conn);
    });
  });

const connQuery = (conn, sql, params = []) =>
  new Promise((resolve, reject) => {
    conn.query(sql, params, (err, results) => {
      if (err) return reject(err);
      resolve(results);
    });
  });

const connBegin = (conn) =>
  new Promise((resolve, reject) =>
    conn.beginTransaction((err) => (err ? reject(err) : resolve()))
  );

const connCommit = (conn) =>
  new Promise((resolve, reject) =>
    conn.commit((err) => (err ? reject(err) : resolve()))
  );

const connRollback = (conn) =>
  new Promise((resolve) => conn.rollback(() => resolve()));

// A role is valid if it is one of the defaults OR exists in the usertype table
const isValidRole = async (role) => {
  if (!role) return false;
  if (DEFAULT_ROLES.includes(role)) return true;
  const rows = await query(
    "SELECT id FROM usertype WHERE LOWER(user_type) = ? LIMIT 1",
    [role]
  );
  return rows.length > 0;
};

// =====================================
// GET /api/role-permissions/:role
// =====================================
router.get("/:role", async (req, res) => {
  try {
    const role = normalizeRole(req.params.role);

    if (!(await isValidRole(role))) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid role" });
    }

    const rows = await query(
      `SELECT module_id,
              can_create,
              can_read,
              can_update,
              can_delete
         FROM role_permissions
        WHERE role = ?`,
      [role]
    );

    const permissions = {};
    MODULES.forEach((module) => {
      permissions[module] = {
        create: false,
        read: false,
        update: false,
        delete: false,
      };
    });

    rows.forEach((row) => {
      permissions[row.module_id] = {
        create: Boolean(row.can_create),
        read: Boolean(row.can_read),
        update: Boolean(row.can_update),
        delete: Boolean(row.can_delete),
      };
    });

    console.log(
      `[role-permissions] GET ${role} → ${rows.length} row(s) from DB`
    );

    return res.status(200).json({ success: true, role, permissions });
  } catch (error) {
    console.error("[role-permissions] GET error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch permissions" });
  }
});

// =====================================
// PUT /api/role-permissions/:role
// =====================================
router.put("/:role", async (req, res) => {
  let connection;

  try {
    const role = normalizeRole(req.params.role);
    const { permissions } = req.body;

    if (!(await isValidRole(role))) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid role" });
    }
    if (
      !permissions ||
      typeof permissions !== "object" ||
      Array.isArray(permissions)
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid permissions" });
    }

    for (const [moduleId, actions] of Object.entries(permissions)) {
      if (
        !MODULES.includes(moduleId) ||
        !actions ||
        typeof actions !== "object" ||
        Array.isArray(actions)
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid module or permissions: ${moduleId}`,
        });
      }
      for (const action of ACTIONS) {
        if (typeof actions[action] !== "boolean") {
          return res.status(400).json({
            success: false,
            message: `Invalid ${action} permission for ${moduleId}`,
          });
        }
      }
    }

    connection = await getConnection();
    await connBegin(connection);

    for (const moduleId of MODULES) {
      const actions = permissions[moduleId] || {
        create: false,
        read: false,
        update: false,
        delete: false,
      };

      await connQuery(
        connection,
        `INSERT INTO role_permissions
           (role, module_id, can_create, can_read, can_update, can_delete)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           can_create = VALUES(can_create),
           can_read   = VALUES(can_read),
           can_update = VALUES(can_update),
           can_delete = VALUES(can_delete)`,
        [
          role,
          moduleId,
          actions.create ? 1 : 0,
          actions.read ? 1 : 0,
          actions.update ? 1 : 0,
          actions.delete ? 1 : 0,
        ]
      );
    }

    await connCommit(connection);

    console.log(`[role-permissions] PUT ${role} → saved ${MODULES.length} modules`);

    return res
      .status(200)
      .json({ success: true, message: "Permissions saved successfully" });
  } catch (error) {
    if (connection) await connRollback(connection);
    console.error("[role-permissions] PUT error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to save permissions" });
  } finally {
    if (connection) connection.release();
  }
});

// =====================================
// DELETE /api/role-permissions/:role
// =====================================
router.delete("/:role", async (req, res) => {
  try {
    const role = normalizeRole(req.params.role);

    if (!(await isValidRole(role))) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid role" });
    }

    await query("DELETE FROM role_permissions WHERE role = ?", [role]);

    console.log(`[role-permissions] DELETE ${role}`);

    return res
      .status(200)
      .json({ success: true, message: "Permissions reset successfully" });
  } catch (error) {
    console.error("[role-permissions] DELETE error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to reset permissions" });
  }
});

module.exports = router;