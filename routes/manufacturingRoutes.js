// routes/sales/manufacturingroute.js
// Manufacturing = same flow as Orders, but with its own tables and its own MF001 number series.

const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const db = require("../db");

const pool = db.promise();

// ------------------------------------------------------------------
// Config
// ------------------------------------------------------------------
const PREFIX = "MF";
const WORKER_ACCOUNT_GROUP = "Employee Compensation";
const STATUSES = ["Pending", "In Progress", "Completed", "Delivered", "Cancelled"];
const LOCKED_STATUSES = ["Completed", "Delivered", "Cancelled"];

// Orders marks opening_tags_entry rows as 'Reserved' when an order is saved.
// Manufacturing leaves stock alone by default. Set to true to behave exactly like Orders.
const RESERVE_TAGS = false;

const uploadDir = path.join(__dirname, "../../uploads/");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// Same multer setup as ordersroute.js
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/gif"];
    if (!allowedTypes.includes(file.mimetype)) return cb(new Error("Only image files are allowed"));
    cb(null, true);
  },
  limits: { fileSize: 5 * 1024 * 1024 },
});

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
const v = (x) => (x === undefined || x === null || x === "" ? null : x); // keeps 0
const num = (x) => {
  const n = parseFloat(x);
  return Number.isFinite(n) ? n : 0;
};
const sanitizeNumeric = (value) => {
  if (value === null || value === undefined || value === "NaN") return 0;
  const n = parseFloat(value.toString().replace(/[^\d.]/g, ""));
  return Number.isNaN(n) ? 0 : n;
};
const formatNumber = (n) => `${PREFIX}${String(n).padStart(3, "0")}`;
const MF_REGEX = new RegExp(`^${PREFIX}\\d+$`);

// "/uploads/x.jpg" or "http://host/uploads/x.jpg" -> "x.jpg"  (DB stores only the filename)
const stripUploads = (p) =>
  typeof p === "string" && p.includes("/uploads/") ? p.split("/uploads/").pop() : p;

const getMaxNumber = async (executor) => {
  const [rows] = await executor.query(
    `SELECT MAX(CAST(SUBSTRING(order_number, ${PREFIX.length + 1}) AS UNSIGNED)) AS maxNo
     FROM manufacturing_details
     WHERE order_number REGEXP '^${PREFIX}[0-9]+$'`
  );
  return rows[0].maxNo || 0;
};

// Webcam images arrive as base64 data URLs -> store as a file in /uploads, keep only the filename
const saveDataUrl = (dataUrl) => {
  const m = /^data:image\/(\w+);base64,(.+)$/.exec(dataUrl || "");
  if (!m) return null;
  const ext = m[1] === "jpeg" ? "jpg" : m[1];
  const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}.${ext}`;
  fs.writeFileSync(path.join(uploadDir, fileName), Buffer.from(m[2], "base64"));
  return fileName;
};

// One row of manufacturing_details (same columns as repair_details)
const buildRow = (item, ctx) => ({
  customer_id: v(item.customer_id),
  mobile: v(item.mobile),
  account_name: v(item.account_name),
  email: v(item.email),
  address1: v(item.address1),
  address2: v(item.address2),
  city: v(item.city),
  pincode: v(item.pincode),
  state: v(item.state),
  state_code: v(item.state_code),
  aadhar_card: v(item.aadhar_card),
  gst_in: v(item.gst_in),
  pan_card: v(item.pan_card),
  terms: v(item.terms),
  date: v(item.date) || ctx.today,
  time: v(item.time) || ctx.time,
  invoice_number: v(item.invoice_number),
  code: v(item.code),
  product_id: v(item.product_id),
  opentag_id: v(item.opentag_id),
  metal: v(item.metal),
  product_name: v(item.product_name),
  metal_type: v(item.metal_type),
  design_name: v(item.design_name),
  purity: v(item.purity),
  selling_purity: v(item.selling_purity),
  printing_purity: v(item.printing_purity),
  custom_purity: v(item.custom_purity),
  pricing: v(item.pricing),
  category: v(item.category),
  sub_category: v(item.sub_category),
  gross_weight: v(item.gross_weight),
  stone_weight: v(item.stone_weight),
  weight_bw: v(item.weight_bw),
  stone_price: v(item.stone_price),
  va_on: v(item.va_on),
  va_percent: v(item.va_percent),
  wastage_weight: v(item.wastage_weight),
  total_weight_av: v(item.total_weight_av),
  mc_on: v(item.mc_on),
  mc_per_gram: v(item.mc_per_gram),
  making_charges: v(item.making_charges),
  disscount_percentage: v(item.disscount_percentage),
  disscount: v(item.disscount),
  festival_discount: v(item.festival_discount),
  rate: v(item.rate),
  rate_24k: v(item.rate_24k),
  pieace_cost: v(item.pieace_cost),
  mrp_price: v(item.mrp_price),
  rate_amt: v(item.rate_amt),
  tax_percent: sanitizeNumeric(item.tax_percent),
  tax_amt: v(item.tax_amt),
  original_total_price: v(item.original_total_price),
  total_price: v(item.total_price),
  cash_amount: v(item.cash_amount),
  card_amount: v(item.card_amount),
  card_amt: v(item.card_amt),
  chq: v(item.chq),
  chq_amt: v(item.chq_amt),
  online: v(item.online),
  online_amt: v(item.online_amt),
  transaction_status: v(item.transaction_status) || "Manufacturing",
  qty: v(item.qty),
  product_image: v(item.product_image),
  imagePreview: v(item.imagePreview),
  invoice: v(item.invoice),
  hm_charges: v(item.hm_charges),
  remarks: v(item.remarks),
  sale_status: v(item.sale_status),
  taxable_amount: ctx.taxableAmount,
  tax_amount: ctx.taxAmount,
  net_amount: ctx.netAmount,
  old_exchange_amt: ctx.totalOldAmount,
  scheme_amt: ctx.schemesTotalAmount,
  sale_return_amt: ctx.salesNetAmount,
  advance_amt: ctx.advanceAmount,
  receipts_amt: 0,
  bal_after_receipts: 0,
  bal_amt: null, // filled per item below
  net_bill_amount: ctx.netBillAmount,
  paid_amt: null, // filled per item below
  piece_taxable_amt: sanitizeNumeric(item.piece_taxable_amt),
  original_piece_taxable_amt: sanitizeNumeric(item.original_piece_taxable_amt),
  customerImage: ctx.customerImage,
  size: v(item.size),
  item_name: v(item.item_name),
  estimated_weight: v(item.estimated_weight),
  delivery_date: v(item.delivery_date),
});

const withPayment = (row, item, netBillAmount) => {
  const paid =
    num(item.cash_amount) + num(item.card_amt) + num(item.chq_amt) + num(item.online_amt);
  return { ...row, paid_amt: paid, bal_amt: netBillAmount - paid };
};

const HEADER_FIELDS = [
  "customer_id", "mobile", "account_name", "worker_name", "email", "address1", "address2", "city", "pincode",
  "state", "state_code", "aadhar_card", "gst_in", "pan_card", "terms", "date", "order_number",
  "invoice_number", "cash_amount", "card_amount", "card_amt", "chq", "chq_amt", "online",
  "online_amt", "transaction_status", "manufacturing_status", "qty", "taxable_amount",
  "tax_amount", "net_amount", "net_bill_amount", "paid_amt", "bal_amt", "old_exchange_amt",
  "scheme_amt", "sale_return_amt", "advance_amt", "customerImage",
];

// ------------------------------------------------------------------
// GET next number  ->  { lastManufacturingNumber: "MF001" }
// ------------------------------------------------------------------
router.get("/lastManufacturingNumber", async (req, res) => {
  try {
    const maxNo = await getMaxNumber(pool);
    res.json({ lastManufacturingNumber: formatNumber(maxNo + 1) });
  } catch (err) {
    console.error("lastManufacturingNumber error:", err);
    res.status(500).json({ message: "Failed to generate manufacturing number" });
  }
});

// ------------------------------------------------------------------
// SAVE  (insert new rows / update rows that already have an id)
// ------------------------------------------------------------------
router.post("/save-manufacturing-details", upload.array("product_image", 10), async (req, res) => {
  let { orderDetails, oldItems = [], memberSchemes = [], salesNetAmount, advanceAmount, customerImage } = req.body;

  // Edit mode: the form sends is_edit + the original number.
  const isEdit = req.body.is_edit === true || req.body.is_edit === "true";
  const editNo = isEdit ? String(req.body.original_order_number || "").trim() : "";

  try {
    if (typeof orderDetails === "string") orderDetails = JSON.parse(orderDetails);
    if (typeof oldItems === "string") oldItems = JSON.parse(oldItems);
    if (typeof memberSchemes === "string") memberSchemes = JSON.parse(memberSchemes);
  } catch {
    return res.status(400).json({ message: "Invalid data format" });
  }
  if (!Array.isArray(orderDetails) || orderDetails.length === 0) {
    return res.status(400).json({ message: "No data to save" });
  }
  oldItems = Array.isArray(oldItems) ? oldItems : [];
  memberSchemes = Array.isArray(memberSchemes) ? memberSchemes : [];

  // images: multipart files first, otherwise base64 previews
  const files = req.files || [];
  try {
    orderDetails.forEach((d, i) => {
      // an existing image comes back as "/uploads/x.jpg" -> keep only the filename
      d.product_image = stripUploads(d.product_image);

      if (files[i]) {
        d.product_image = files[i].filename;
      } else if (typeof d.imagePreview === "string" && d.imagePreview.startsWith("data:image")) {
        d.product_image = saveDataUrl(d.imagePreview);
        d.imagePreview = null;
      } else if (
        typeof d.imagePreview === "string" &&
        (d.imagePreview.startsWith("blob:") ||
          d.imagePreview.startsWith("http") ||
          d.imagePreview.includes("/uploads/"))
      ) {
        // an already-stored image (or a blob: URL, which means nothing to the server)
        if (!d.product_image && !d.imagePreview.startsWith("blob:")) {
          d.product_image = stripUploads(d.imagePreview);
        }
        d.imagePreview = null;
      }
    });
  } catch (err) {
    console.error("Image save error:", err);
    return res.status(500).json({ message: "Error saving image" });
  }

  const conn = await pool.getConnection();
  let locked = false;
  try {
    // serialise number generation between users
    const [[lock]] = await conn.query("SELECT GET_LOCK('manufacturing_number', 10) AS got");
    locked = lock.got === 1;
    await conn.beginTransaction();

    // ---- 1) worker: find by mobile, create if missing (like Orders does for customers) ----
    for (const item of orderDetails) {
      if (!item.mobile) continue;
      const [found] = await conn.query("SELECT account_id FROM account_details WHERE mobile = ?", [item.mobile]);
      if (found.length) {
        item.customer_id = found[0].account_id;
      } else {
        const [ins] = await conn.query(
          `INSERT INTO account_details (account_name, mobile, email, address1, address2, city, pincode,
             state, state_code, aadhar_card, gst_in, pan_card, account_group)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [
            v(item.account_name), item.mobile, v(item.email), v(item.address1), v(item.address2),
            v(item.city), v(item.pincode), v(item.state), v(item.state_code), v(item.aadhar_card),
            v(item.gst_in), v(item.pan_card), WORKER_ACCOUNT_GROUP,
          ]
        );
        item.customer_id = ins.insertId;
      }
    }

    // ---- 2) which rows already exist (update) vs new (insert) ----
    const ids = orderDetails.map((i) => i.id).filter(Boolean);
    let existingSet = new Set();
    if (ids.length) {
      const [rows] = await conn.query("SELECT id FROM manufacturing_details WHERE id IN (?)", [ids]);
      existingSet = new Set(rows.map((r) => r.id));
    }
    const toUpdate = orderDetails.filter((i) => i.id && existingSet.has(i.id));
    const toInsert = orderDetails.filter((i) => !(i.id && existingSet.has(i.id)));

    // ---- 2b) a received item cannot get a gross weight below what was received ----
    for (const item of toUpdate) {
      const [[old]] = await conn.query(
        "SELECT receiving_item_wt FROM manufacturing_details WHERE id = ?",
        [item.id]
      );
      if (old.receiving_item_wt !== null && num(item.gross_weight) < num(old.receiving_item_wt)) {
        await conn.rollback();
        return res.status(400).json({ message: "Gross Wt cannot be less than the weight already received" });
      }
    }

    // ---- 3) number ----
    // Edit  : new products are added to the SAME order (same number, same status/worker).
    // Create: use the number on the form unless it is taken.
    const requested = editNo || String(orderDetails[0].order_number || "");
    let newNumber = requested;
    let inheritStatus = null;
    let inheritWorker = null;

    if (toInsert.length) {
      let handled = false;

      if (editNo) {
        const [ex] = await conn.query(
          "SELECT manufacturing_status, worker_name FROM manufacturing_details WHERE order_number = ? ORDER BY id LIMIT 1",
          [editNo]
        );
        if (ex.length) {
          // a new item in a closed order could never be received
          if (LOCKED_STATUSES.includes(ex[0].manufacturing_status)) {
            await conn.rollback();
            return res.status(400).json({
              message: `${editNo} is ${ex[0].manufacturing_status}. Create a new manufacturing for new items.`,
            });
          }
          newNumber = editNo;
          inheritStatus = ex[0].manufacturing_status || null;
          inheritWorker = ex[0].worker_name || null;
          handled = true;
        }
      }

      if (!handled) {
        const [dup] = await conn.query("SELECT id FROM manufacturing_details WHERE order_number = ? LIMIT 1", [requested]);
        if (!MF_REGEX.test(requested) || dup.length) {
          newNumber = formatNumber((await getMaxNumber(conn)) + 1);
        }
      }
    }

    // ---- 4) totals (same formulas as Orders) ----
    const taxableAmount = orderDetails.reduce(
      (s, i) => s + num(i.stone_price) + num(i.making_charges) + num(i.rate_amt) + num(i.hm_charges) - num(i.disscount), 0);
    const taxAmount = orderDetails.reduce((s, i) => s + num(i.tax_amt), 0);
    const netAmount = taxableAmount + taxAmount;
    const totalOldAmount = oldItems.reduce((s, i) => s + num(i.total_amount), 0);
    const schemesTotalAmount = memberSchemes.reduce((s, i) => s + num(i.paid_amount), 0);
    const parsedSales = num(salesNetAmount);
    const parsedAdvance = num(advanceAmount);
    const netBillAmount = Math.round(netAmount - (totalOldAmount + schemesTotalAmount + parsedSales + parsedAdvance));

    const ctx = {
      today: new Date().toISOString().slice(0, 10),
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      taxableAmount, taxAmount, netAmount, totalOldAmount, schemesTotalAmount,
      salesNetAmount: parsedSales, advanceAmount: parsedAdvance, netBillAmount,
      customerImage: v(customerImage),
    };

    // ---- 4b) edit: remove products that were deleted in the form ----
    if (editNo) {
      const keepIds = toUpdate.map((i) => i.id);
      if (keepIds.length) {
        await conn.query(
          "DELETE FROM manufacturing_details WHERE order_number = ? AND id NOT IN (?)",
          [editNo, keepIds]
        );
      } else {
        await conn.query("DELETE FROM manufacturing_details WHERE order_number = ?", [editNo]);
      }
    }

    // ---- 5) updates ----
    for (const item of toUpdate) {
      const row = withPayment(buildRow(item, ctx), item, netBillAmount);
      if (row.product_image === null) delete row.product_image; // keep the stored image
      const cols = Object.keys(row);
      await conn.query(
        `UPDATE manufacturing_details SET ${cols.map((c) => `\`${c}\` = ?`).join(", ")} WHERE id = ?`,
        [...cols.map((c) => row[c]), item.id]
      );
    }

    // ---- 6) inserts ----
    if (toInsert.length) {
      const rows = toInsert.map((item) => ({
        ...withPayment(buildRow(item, ctx), item, netBillAmount),
        order_number: newNumber,
        manufacturing_status: inheritStatus || item.manufacturing_status || "Pending",
        worker_name: inheritWorker || v(item.account_name),
      }));
      const cols = Object.keys(rows[0]);
      await conn.query(
        `INSERT INTO manufacturing_details (${cols.map((c) => `\`${c}\``).join(", ")}) VALUES ?`,
        [rows.map((r) => cols.map((c) => r[c]))]
      );
    }

    const relatedNumber = toInsert.length ? newNumber : requested;

    // keep Return Wt correct if the gross weight of a received item was edited
    await conn.query(
      `UPDATE manufacturing_details SET receiving_return_wt = gross_weight - receiving_item_wt
       WHERE order_number = ? AND receiving_item_wt IS NOT NULL`,
      [relatedNumber]
    );

    // ---- 6b) edit: old items / schemes are re-saved from the form, so clear the old ones first ----
    if (editNo) {
      await conn.query("DELETE FROM manufacturing_old_items WHERE invoice_id = ?", [relatedNumber]);
      await conn.query("DELETE FROM manufacturing_member_schemes WHERE invoice_id = ?", [relatedNumber]);
    }

    // ---- 7) old items (URD purchase) ----
    if (oldItems.length) {
      await conn.query(
        `INSERT INTO manufacturing_old_items
           (id, invoice_id, product, metal, purity, hsn_code, gross, dust, ml_percent, net_wt,
            remarks, rate, total_amount, total_old_amount)
         VALUES ?
         ON DUPLICATE KEY UPDATE
           invoice_id = VALUES(invoice_id), product = VALUES(product), metal = VALUES(metal),
           purity = VALUES(purity), hsn_code = VALUES(hsn_code), gross = VALUES(gross),
           dust = VALUES(dust), ml_percent = VALUES(ml_percent), net_wt = VALUES(net_wt),
           remarks = VALUES(remarks), rate = VALUES(rate), total_amount = VALUES(total_amount),
           total_old_amount = VALUES(total_old_amount)`,
        [oldItems.map((i) => [
          v(i.id), relatedNumber, v(i.product), v(i.metal), v(i.purity), v(i.hsn_code), v(i.gross),
          v(i.dust), v(i.ml_percent), v(i.net_wt), v(i.remarks), v(i.rate), v(i.total_amount), totalOldAmount,
        ])]
      );
    }

    // ---- 8) member schemes ----
    if (memberSchemes.length) {
      await conn.query(
        `INSERT INTO manufacturing_member_schemes
           (id, invoice_id, scheme, member_name, member_number, scheme_name, installments_paid,
            duration_months, paid_months, pending_months, pending_amount, paid_amount, schemes_total_amount)
         VALUES ?`,
        [memberSchemes.map((s) => [
          v(s.id), relatedNumber, v(s.scheme), v(s.member_name), v(s.member_number),
          v(s.scheme_name), v(s.installments_paid), v(s.duration_months), v(s.paid_months),
          v(s.pending_months), v(s.pending_amount), v(s.paid_amount), schemesTotalAmount,
        ])]
      );
    }

    // ---- 9) optional stock reservation (off by default) ----
    if (RESERVE_TAGS) {
      for (const item of orderDetails) {
        if (item.opentag_id) {
          await conn.query("UPDATE opening_tags_entry SET Status = 'Reserved' WHERE opentag_id = ?", [item.opentag_id]);
        }
      }
    }

    await conn.commit();
    res.json({ message: "Data saved successfully", order_number: relatedNumber });
  } catch (err) {
    await conn.rollback();
    console.error("save-manufacturing-details error:", err);
    res.status(500).json({ message: "Error saving data to the database", error: err.message });
  } finally {
    if (locked) await conn.query("SELECT RELEASE_LOCK('manufacturing_number')").catch(() => {});
    conn.release();
  }
});

// ------------------------------------------------------------------
// LIST: one row per manufacturing number (latest row) + product count
// ------------------------------------------------------------------
router.get("/get-unique-manufacturing-details", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT r1.*,
              (SELECT COUNT(*) FROM manufacturing_details x WHERE x.order_number = r1.order_number) AS product_count
       FROM manufacturing_details r1
       WHERE r1.id = (SELECT MAX(r2.id) FROM manufacturing_details r2 WHERE r2.order_number = r1.order_number)
       ORDER BY r1.id DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error("get-unique-manufacturing-details error:", err);
    res.status(500).json({ message: "Error fetching data" });
  }
});

// ------------------------------------------------------------------
// ONE manufacturing: { uniqueData, repeatedData, oldItems, memberSchemes }
// ------------------------------------------------------------------
router.get("/get-manufacturing-details/:order_number", async (req, res) => {
  try {
    const { order_number } = req.params;
    const [rows] = await pool.query("SELECT * FROM manufacturing_details WHERE order_number = ? ORDER BY id", [order_number]);
    if (!rows.length) return res.status(404).json({ message: "No data found for the given number" });

    const [oldItems] = await pool.query("SELECT * FROM manufacturing_old_items WHERE invoice_id = ?", [order_number]);
    const [memberSchemes] = await pool.query("SELECT * FROM manufacturing_member_schemes WHERE invoice_id = ?", [order_number]);

    const uniqueData = {};
    HEADER_FIELDS.forEach((f) => (uniqueData[f] = rows[0][f]));
    const repeatedData = rows.map((r) => ({
      ...r,
      product_image: r.product_image ? `/uploads/${r.product_image}` : null,
    }));

    res.json({ uniqueData, repeatedData, oldItems, memberSchemes });
  } catch (err) {
    console.error("get-manufacturing-details error:", err);
    res.status(500).json({ message: "Error fetching data" });
  }
});

// raw rows (same role as /getorders/:order_number)
router.get("/getmanufacturing/:order_number", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM manufacturing_details WHERE order_number = ?", [req.params.order_number]);
    if (!rows.length) return res.status(404).json({ message: "No details found" });
    res.json(rows);
  } catch (err) {
    console.error("getmanufacturing error:", err);
    res.status(500).json({ message: "Error fetching data from the database" });
  }
});

// everything (same role as /get/repair-details)
router.get("/get/manufacturing-details", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM manufacturing_details ORDER BY id DESC");
    res.status(200).json(rows);
  } catch (err) {
    console.error("get/manufacturing-details error:", err);
    res.status(500).json({ message: "Failed to fetch data", error: err.message });
  }
});

// ------------------------------------------------------------------
// STATUS  body: { order_number, manufacturing_status, worker_name? }
// ------------------------------------------------------------------
router.put("/update-manufacturing-status", async (req, res) => {
  const { order_number, manufacturing_status, worker_name } = req.body;
  if (!order_number || !manufacturing_status) {
    return res.status(400).json({ error: "order_number and manufacturing_status are required" });
  }
  if (!STATUSES.includes(manufacturing_status)) {
    return res.status(400).json({ error: `Status must be one of: ${STATUSES.join(", ")}` });
  }
  try {
    const sets = ["manufacturing_status = ?"];
    const params = [manufacturing_status];

    // Receive from Workshop sends the worker -> keep it on every row of the order
    if (worker_name) {
      sets.push("worker_name = ?");
      params.push(worker_name);
    }
    params.push(order_number);

    const [result] = await pool.query(
      `UPDATE manufacturing_details SET ${sets.join(", ")} WHERE order_number = ?`,
      params
    );
    if (!result.affectedRows) return res.status(404).json({ error: "No record found with the given order_number" });
    res.status(200).json({ message: "Manufacturing status updated successfully" });
  } catch (err) {
    console.error("update-manufacturing-status error:", err);
    res.status(500).json({ error: "Failed to update manufacturing status" });
  }
});

// ------------------------------------------------------------------
// RECEIVE one item  body: { receiving_item_wt, worker_name? }
// ------------------------------------------------------------------
router.put("/receive-manufacturing-item/:id", async (req, res) => {
  const received = parseFloat(req.body.receiving_item_wt);
  const { worker_name } = req.body;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[item]] = await conn.query(
      `SELECT order_number, gross_weight, receiving_item_wt, manufacturing_status
       FROM manufacturing_details WHERE id = ? FOR UPDATE`,
      [req.params.id]
    );

    let error = "";
    if (!item) error = "Item not found";
    else if (item.receiving_item_wt !== null) error = "This item is already received";
    else if (LOCKED_STATUSES.includes(item.manufacturing_status))
      error = `This manufacturing is already ${item.manufacturing_status}`;
    else if (!(received > 0) || received > Number(item.gross_weight))
      error = "Receiving weight must be more than 0 and not more than given gross weight";

    if (error) {
      await conn.rollback();
      return res.status(400).json({ message: error });
    }

    const returnWt = (Number(item.gross_weight) - received).toFixed(3);
    await conn.query(
      "UPDATE manufacturing_details SET receiving_item_wt = ?, receiving_return_wt = ? WHERE id = ?",
      [received, returnWt, req.params.id]
    );

    const [[{ pending }]] = await conn.query(
      "SELECT COUNT(*) AS pending FROM manufacturing_details WHERE order_number = ? AND receiving_item_wt IS NULL",
      [item.order_number]
    );
    await conn.query(
      "UPDATE manufacturing_details SET manufacturing_status = ?, worker_name = COALESCE(?, worker_name) WHERE order_number = ?",
      [pending ? "In Progress" : "Completed", worker_name || null, item.order_number]
    );

    await conn.commit();
    res.json({ receiving_return_wt: returnWt, order_completed: !pending });
  } catch (err) {
    await conn.rollback();
    console.error("receive-manufacturing-item error:", err);
    res.status(500).json({ message: "Failed to save received weight" });
  } finally {
    conn.release();
  }
});

// ------------------------------------------------------------------
// EDIT (PUT) or DELETE one item that has not been received yet
// PUT body: { qty, gross_weight }
// ------------------------------------------------------------------
const changeItem = async (req, res) => {
  const isDelete = req.method === "DELETE";
  const conn = await pool.getConnection();
  const fail = async (message) => {
    await conn.rollback();
    res.status(400).json({ message });
  };
  try {
    await conn.beginTransaction();

    const [[item]] = await conn.query(
      "SELECT * FROM manufacturing_details WHERE id = ? FOR UPDATE",
      [req.params.id]
    );
    if (!item) return await fail("Item not found");
    if (item.receiving_item_wt !== null) return await fail("This item is already received");
    if (LOCKED_STATUSES.includes(item.manufacturing_status)) {
      return await fail(`This manufacturing is already ${item.manufacturing_status}`);
    }
    const orderNo = item.order_number;

    if (isDelete) {
      const [[{ total }]] = await conn.query(
        "SELECT COUNT(*) AS total FROM manufacturing_details WHERE order_number = ?",
        [orderNo]
      );
      if (total <= 1) {
        return await fail("This is the only item. Delete the whole order from the table instead.");
      }
      await conn.query("DELETE FROM manufacturing_details WHERE id = ?", [item.id]);
    } else {
      const qty = parseInt(req.body.qty, 10);
      const gross = parseFloat(req.body.gross_weight);
      if (!(qty >= 1) || !(gross > 0)) {
        return await fail("Invalid Pcs or Gross Weight");
      }
      const net = gross.toFixed(3);
      const charges = (num(item.mc_per_gram) * (item.mc_on === "Per Piece" ? qty : gross)).toFixed(2);
      await conn.query(
        `UPDATE manufacturing_details SET qty = ?, gross_weight = ?, stone_weight = NULL,
           weight_bw = ?, total_weight_av = ?, making_charges = ?, total_price = ?,
           original_total_price = ? WHERE id = ?`,
        [qty, gross, net, net, charges, charges, charges, item.id]
      );
    }

    // recalculate the order totals
    const [rows] = await conn.query("SELECT * FROM manufacturing_details WHERE order_number = ?", [orderNo]);
    const taxable = rows.reduce(
      (s, i) => s + num(i.stone_price) + num(i.making_charges) + num(i.rate_amt) + num(i.hm_charges) - num(i.disscount), 0);
    const tax = rows.reduce((s, i) => s + num(i.tax_amt), 0);
    const h = rows[0];
    const bill = Math.round(
      taxable + tax -
        (num(h.old_exchange_amt) + num(h.scheme_amt) + num(h.sale_return_amt) + num(h.advance_amt))
    );
    await conn.query(
      `UPDATE manufacturing_details SET taxable_amount = ?, tax_amount = ?, net_amount = ?,
         net_bill_amount = ?, bal_amt = ? - COALESCE(paid_amt, 0) WHERE order_number = ?`,
      [taxable, tax, taxable + tax, bill, bill, orderNo]
    );

    // deleting the last pending item completes the order
    const completed = rows.every((r) => r.receiving_item_wt !== null);
    if (completed) {
      await conn.query(
        "UPDATE manufacturing_details SET manufacturing_status = 'Completed' WHERE order_number = ?",
        [orderNo]
      );
    }

    await conn.commit();
    res.json({ order_completed: completed });
  } catch (err) {
    await conn.rollback();
    console.error("manufacturing-item error:", err);
    res.status(500).json({ message: "Failed to change the item" });
  } finally {
    conn.release();
  }
};

router.put("/manufacturing-item/:id", changeItem);
router.delete("/manufacturing-item/:id", changeItem);

// ------------------------------------------------------------------
// DELETE a whole manufacturing (rows + old items + schemes)
// ------------------------------------------------------------------
router.delete("/manufacturing-details/:orderNumber", async (req, res) => {
  const { orderNumber } = req.params;
  const { skipMessage } = req.query;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (RESERVE_TAGS) {
      const [tags] = await conn.query(
        "SELECT opentag_id FROM manufacturing_details WHERE order_number = ? AND opentag_id IS NOT NULL",
        [orderNumber]
      );
      if (tags.length) {
        await conn.query("UPDATE opening_tags_entry SET Status = 'Available' WHERE opentag_id IN (?)", [tags.map((t) => t.opentag_id)]);
      }
    }

    const [result] = await conn.query("DELETE FROM manufacturing_details WHERE order_number = ?", [orderNumber]);
    await conn.query("DELETE FROM manufacturing_old_items WHERE invoice_id = ?", [orderNumber]);
    await conn.query("DELETE FROM manufacturing_member_schemes WHERE invoice_id = ?", [orderNumber]);
    await conn.commit();

    if (!result.affectedRows) return res.status(404).json({ message: "Manufacturing not found" });
    if (skipMessage === "true") return res.sendStatus(204);
    res.status(200).json({ message: "Manufacturing details deleted successfully" });
  } catch (err) {
    await conn.rollback();
    console.error("delete manufacturing error:", err);
    res.status(500).json({ message: "Failed to delete data", error: err.message });
  } finally {
    conn.release();
  }
});

module.exports = router;