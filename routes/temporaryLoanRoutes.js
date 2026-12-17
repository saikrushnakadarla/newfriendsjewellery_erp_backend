const express = require("express");
const router = express.Router();
const db = require("../db");          // same path your other route files use
const pool = db.promise();

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const n = (v) => (v === "" || v === undefined || v === null || isNaN(Number(v)) ? 0 : Number(v));
const s = (v) => (v === undefined || v === null || v === "" ? null : v);

const handleError = (res, err, label) => {
  console.error(label, err);
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
  if (err.code === "ER_DUP_ENTRY")
    return res.status(409).json({ message: "Loan number already used. Please refresh and try again." });
  return res.status(500).json({ message: "Server error" });
};

/* ---------- Next loan number ---------- */
router.get("/lastLoanNumber", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT loan_number FROM temporary_loan ORDER BY id DESC LIMIT 1");
    let next = 1;
    if (rows.length) {
      const num = parseInt(String(rows[0].loan_number).replace(/\D/g, ""), 10);
      if (!isNaN(num)) next = num + 1;
    }
    res.json({ lastLoanNumber: `TL${String(next).padStart(4, "0")}` });
  } catch (err) { handleError(res, err, "lastLoanNumber"); }
});

/* ---------- Save: header + items, tags Available -> On Loan ---------- */
router.post("/save-loan-details", async (req, res) => {
  const { loan, items } = req.body || {};
  if (!loan?.loan_number || !loan?.date || !loan?.return_date)
    return res.status(400).json({ message: "Loan number, date and return date are required" });
  if (!loan.mobile || !loan.account_name)
    return res.status(400).json({ message: "Customer is required" });
  if (!Array.isArray(items) || !items.length)
    return res.status(400).json({ message: "Add at least one ornament" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const total = items.reduce((sum, it) => sum + n(it.total_price), 0);

    await conn.query("INSERT INTO temporary_loan SET ?", [{
      loan_number: loan.loan_number,
      date: loan.date,
      return_date: loan.return_date,
      occasion: s(loan.occasion),
      customer_id: s(loan.customer_id),
      account_name: s(loan.account_name),
      mobile: s(loan.mobile),
      email: s(loan.email),
      address1: s(loan.address1),
      city: s(loan.city),
      pincode: s(loan.pincode),
      state: s(loan.state),
      state_code: s(loan.state_code),
      worker_name: s(loan.worker_name),
      worker_mobile: s(loan.worker_mobile),
      total_price: total.toFixed(2),
      status: "On Loan",
      remarks: s(loan.remarks),
    }]);

    for (const it of items) {
      // Stock tag: Available -> On Loan (fails if already taken)
      const [upd] = await conn.query(
        "UPDATE opening_tags_entry SET Status = 'On Loan' WHERE PCode_BarCode = ? AND Status = 'Available'",
        [it.code]
      );
      if (upd.affectedRows === 0)
        throw new HttpError(409, `Item ${it.code} is not available in stock`);

      await conn.query("INSERT INTO temporary_loan_items SET ?", [{
        loan_number: loan.loan_number,
        opentag_id: s(it.opentag_id),
        code: it.code,
        product_id: s(it.product_id),
        category: s(it.category),
        product_name: s(it.product_name),
        metal_type: s(it.metal_type),
        design_name: s(it.design_name),
        purity: s(it.purity),
        gross_weight: n(it.gross_weight),
        stone_weight: n(it.stone_weight),
        weight_bw: n(it.weight_bw),
        total_weight_av: n(it.total_weight_av),
        size: s(it.size),
        rate: n(it.rate),
        making_charges: n(it.making_charges),
        tax_amt: n(it.tax_amt),
        total_price: n(it.total_price),
        remarks: s(it.remarks),
        status: "On Loan",
      }]);
    }

    await conn.commit();
    res.json({ success: true, message: "Temporary loan saved successfully" });
  } catch (err) {
    await conn.rollback();
    handleError(res, err, "save-loan-details");
  } finally { conn.release(); }
});

/* ---------- List ---------- */
router.get("/get-loan-list", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT l.*,
             DATE_FORMAT(l.date, '%Y-%m-%d') AS date,
             DATE_FORMAT(l.return_date, '%Y-%m-%d') AS return_date,
             DATE_FORMAT(l.returned_on, '%Y-%m-%d') AS returned_on,
             (SELECT COUNT(*) FROM temporary_loan_items i WHERE i.loan_number = l.loan_number) AS item_count
      FROM temporary_loan l
      ORDER BY l.id ASC`);
    res.json(rows);
  } catch (err) { handleError(res, err, "get-loan-list"); }
});

/* ---------- Details ---------- */
router.get("/get-loan-details/:loan_number", async (req, res) => {
  try {
    const [head] = await pool.query(`
      SELECT l.*,
             DATE_FORMAT(l.date, '%Y-%m-%d') AS date,
             DATE_FORMAT(l.return_date, '%Y-%m-%d') AS return_date,
             DATE_FORMAT(l.returned_on, '%Y-%m-%d') AS returned_on
      FROM temporary_loan l WHERE l.loan_number = ?`, [req.params.loan_number]);
    if (!head.length) return res.status(404).json({ message: "Loan not found" });

    const [items] = await pool.query(
      "SELECT * FROM temporary_loan_items WHERE loan_number = ? ORDER BY id ASC",
      [req.params.loan_number]
    );
    res.json({ uniqueData: head[0], repeatedData: items });
  } catch (err) { handleError(res, err, "get-loan-details"); }
});

/* ---------- Accept / Returned: On Loan -> Returned, tags -> Available ---------- */
router.put("/return-loan/:loan_number", async (req, res) => {
  const num = req.params.loan_number;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [head] = await conn.query(
      "SELECT status FROM temporary_loan WHERE loan_number = ? FOR UPDATE", [num]);
    if (!head.length) throw new HttpError(404, "Loan not found");
    if (head[0].status !== "On Loan") throw new HttpError(400, "This loan is already returned");

    await conn.query(
      "UPDATE temporary_loan SET status = 'Returned', returned_on = CURDATE() WHERE loan_number = ?", [num]);
    await conn.query(
      "UPDATE temporary_loan_items SET status = 'Returned' WHERE loan_number = ?", [num]);

    const [items] = await conn.query("SELECT code FROM temporary_loan_items WHERE loan_number = ?", [num]);
    const codes = items.map((i) => i.code);
    if (codes.length) {
      await conn.query(
        "UPDATE opening_tags_entry SET Status = 'Available' WHERE Status = 'On Loan' AND PCode_BarCode IN (?)",
        [codes]
      );
    }

    await conn.commit();
    res.json({ success: true, message: "Marked as returned. Stock is available again." });
  } catch (err) {
    await conn.rollback();
    handleError(res, err, "return-loan");
  } finally { conn.release(); }
});

/* ---------- Delete (restores stock if it was never returned) ---------- */
router.delete("/temporary-loan/:loan_number", async (req, res) => {
  const num = req.params.loan_number;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [head] = await conn.query(
      "SELECT status FROM temporary_loan WHERE loan_number = ? FOR UPDATE", [num]);
    if (!head.length) throw new HttpError(404, "Loan not found");

    if (head[0].status === "On Loan") {
      const [items] = await conn.query("SELECT code FROM temporary_loan_items WHERE loan_number = ?", [num]);
      const codes = items.map((i) => i.code);
      if (codes.length) {
        await conn.query(
          "UPDATE opening_tags_entry SET Status = 'Available' WHERE Status = 'On Loan' AND PCode_BarCode IN (?)",
          [codes]
        );
      }
    }
    await conn.query("DELETE FROM temporary_loan_items WHERE loan_number = ?", [num]);
    await conn.query("DELETE FROM temporary_loan WHERE loan_number = ?", [num]);

    await conn.commit();
    res.json({ success: true, message: "Temporary loan deleted successfully" });
  } catch (err) {
    await conn.rollback();
    handleError(res, err, "delete-loan");
  } finally { conn.release(); }
});

module.exports = router;