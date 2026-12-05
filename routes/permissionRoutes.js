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
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");

  fs.readdir(INVOICE_DIR, (err, files) => {
    if (err) return res.json([]);

    const available = files
      .filter((f) => f.toLowerCase().endsWith(".pdf"))
      .filter((f) => {
        try {
          return fs.statSync(path.join(INVOICE_DIR, f)).size > 0;
        } catch {
          return false;
        }
      })
      .map((f) => f.slice(0, -4));

    res.json(available);
  });
});

// Invoices allowed while short-paid (permission was on when saved)
router.get("/invoice-overrides", (req, res) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  db.query("SELECT invoice_number FROM invoice_overrides", (err, rows) => {
    if (err) {
      console.error("Error fetching overrides:", err);
      return res.json([]);
    }
    res.json(rows.map((r) => r.invoice_number));
  });
});

router.post("/invoice-overrides", (req, res) => {
  const { invoice_number } = req.body;
  if (!invoice_number) {
    return res.status(400).json({ message: "invoice_number required" });
  }
  db.query(
    "INSERT IGNORE INTO invoice_overrides (invoice_number) VALUES (?)",
    [invoice_number],
    (err) => {
      if (err) return res.status(500).json({ message: "Error saving override" });
      res.json({ message: "Saved" });
    }
  );
});

router.delete("/invoice-overrides/:invoice_number", (req, res) => {
  db.query(
    "DELETE FROM invoice_overrides WHERE invoice_number = ?",
    [req.params.invoice_number],
    (err) => {
      if (err) return res.status(500).json({ message: "Error deleting override" });
      res.json({ message: "Deleted" });
    }
  );
});


// Delete a stored invoice PDF (sale deleted, or saved short-paid)
router.delete("/invoices/:invoice_number", (req, res) => {
  const safeName = path.basename(req.params.invoice_number);
  fs.unlink(path.join(INVOICE_DIR, `${safeName}.pdf`), (err) => {
    if (err && err.code !== "ENOENT") {
      console.error("Error deleting invoice PDF:", err);
      return res.status(500).json({ message: "Error deleting invoice PDF" });
    }
    res.json({ message: "Deleted" });
  });
});

module.exports = router;