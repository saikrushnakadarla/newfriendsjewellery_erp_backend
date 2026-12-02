const express = require("express");
const router = express.Router();
const db = require("./../db");

const fs = require("fs");
const path = require("path");

const ALLOWED_KEYS = ["sales_invoice"];

// Folder where generated invoice PDFs are stored
const INVOICE_DIR = path.join(__dirname, "../uploads/invoices");

// Get one permission
router.get("/permissions/:key", (req, res) => {
  const { key } = req.params;
  if (!ALLOWED_KEYS.includes(key)) {
    return res.status(400).json({ message: "Invalid permission key" });
  }
  db.query(
    "SELECT permission_key, is_enabled FROM app_permissions WHERE permission_key = ?",
    [key],
    (err, rows) => {
      if (err) {
        console.error("Error fetching permission:", err);
        return res.status(500).json({ message: "Error fetching permission" });
      }
      const enabled = rows.length > 0 && rows[0].is_enabled === 1;
      res.json({ permission_key: key, is_enabled: enabled });
    }
  );
});

// Update one permission
router.put("/permissions/:key", (req, res) => {
  const { key } = req.params;
  const { is_enabled } = req.body;
  if (!ALLOWED_KEYS.includes(key)) {
    return res.status(400).json({ message: "Invalid permission key" });
  }
  db.query(
    `INSERT INTO app_permissions (permission_key, is_enabled) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE is_enabled = VALUES(is_enabled)`,
    [key, is_enabled ? 1 : 0],
    (err) => {
      if (err) {
        console.error("Error updating permission:", err);
        return res.status(500).json({ message: "Error updating permission" });
      }
      res.json({
        message: "Permission updated",
        permission_key: key,
        is_enabled: !!is_enabled,
      });
    }
  );
});

// Returns invoice numbers that really have a generated (non-empty) PDF
router.get("/invoices-available", (req, res) => {
  // Never cache this list, otherwise the UI shows stale "View" links
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");

  fs.readdir(INVOICE_DIR, (err, files) => {
    if (err) return res.json([]); // folder missing -> no invoices yet

    const available = files
      .filter((f) => f.toLowerCase().endsWith(".pdf"))
      .filter((f) => {
        try {
          return fs.statSync(path.join(INVOICE_DIR, f)).size > 0; // ignore empty files
        } catch {
          return false;
        }
      })
      .map((f) => f.slice(0, -4));

    res.json(available);
  });
});

module.exports = router;

/*
 * ------------------------------------------------------------------
 * ALSO ADD THIS to your existing DELETE /repair-details/:invoiceNumber
 * route (in whichever file it lives), after the DB delete succeeds.
 * This stops stale PDFs from making "View" appear for deleted invoices.
 * ------------------------------------------------------------------
 *
 * const fs = require("fs");
 * const path = require("path");
 *
 * const pdfPath = path.join(
 *   __dirname,
 *   "../uploads/invoices",          // adjust relative path to match that file's location
 *   `${invoiceNumber}.pdf`
 * );
 * fs.unlink(pdfPath, (err) => {
 *   if (err && err.code !== "ENOENT") console.error("PDF delete failed:", err);
 * });
 */