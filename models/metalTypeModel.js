// models/metalTypeModel.js
const db = require('../db');

const createMetalType = (data, callback) => {
  const sql = `
    INSERT INTO metaltype (
      metal_name, 
      hsn_code, 
      description, 
      default_purity, 
      default_purity_for_rate_entry, 
      default_purity_for_old_metal, 
      default_issue_purity
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  // Convert empty strings to NULL for decimal fields
  const formatValue = (value) => (value === "" ? null : value);

  db.query(
    sql,
    [
      data.metal_name,
      data.hsn_code,
      data.description,
      formatValue(data.default_purity),
      formatValue(data.default_purity_for_rate_entry),
      formatValue(data.default_purity_for_old_metal),
      formatValue(data.default_issue_purity)
    ],
    callback
  );
};


// Get all MetalTypes
// const getAllMetalTypes = (callback) => {
//   const sql = 'SELECT * FROM metaltype';
//   db.query(sql, callback);
// };

// Get all MetalTypes
const getAllMetalTypes = (callback) => {
  const sql = `
    SELECT
      metal_type_id,
      metal_name,
      hsn_code,
      description,
      CAST(default_purity AS DECIMAL(10,2)) AS default_purity,
      CAST(default_purity_for_rate_entry AS DECIMAL(10,2)) AS default_purity_for_rate_entry,
      CAST(default_purity_for_old_metal AS DECIMAL(10,2)) AS default_purity_for_old_metal,
      CAST(default_issue_purity AS DECIMAL(10,2)) AS default_issue_purity
    FROM metaltype
  `;
  db.query(sql, callback);
};

// Get metaltype by ID
const getMetalTypeById = (id, callback) => {
  const sql = `
    SELECT
      metal_type_id,
      metal_name,
      hsn_code,
      description,
      CAST(default_purity AS DECIMAL(10,2)) AS default_purity,
      CAST(default_purity_for_rate_entry AS DECIMAL(10,2)) AS default_purity_for_rate_entry,
      CAST(default_purity_for_old_metal AS DECIMAL(10,2)) AS default_purity_for_old_metal,
      CAST(default_issue_purity AS DECIMAL(10,2)) AS default_issue_purity
    FROM metaltype
    WHERE metal_type_id = ?
  `;
  db.query(sql, [id], callback);
};

// // Get metaltype by ID
// const getMetalTypeById = (id, callback) => {
//   const sql = 'SELECT * FROM metaltype WHERE metal_type_id = ?';
//   db.query(sql, [id], callback);
// };

// models/metalTypeModel.js
const updateMetalType = (id, data, callback) => {
  const sql = `
    UPDATE metaltype
    SET
      metal_name = ?,
      hsn_code = ?,
      description = ?,
      default_purity = ?,
      default_purity_for_rate_entry = ?,
      default_purity_for_old_metal = ?,
      default_issue_purity = ?
    WHERE metal_type_id = ?
  `;

  // Convert undefined/empty to null; keep numbers/strings as-is
  const safe = (v) =>
    v === undefined || v === null || v === "" ? null : v;

  const safeStr = (v) => (v === undefined || v === null ? "" : String(v));

  db.query(
    sql,
    [
      safeStr(data.metal_name),
      safeStr(data.hsn_code),
      safeStr(data.description),
      safe(data.default_purity),
      safe(data.default_purity_for_rate_entry),
      safe(data.default_purity_for_old_metal),
      safe(data.default_issue_purity),
      id,
    ],
    callback
  );
};


// Delete metaltype by ID
const deleteMetalType = (id, callback) => {
  const sql = 'DELETE FROM metaltype WHERE metal_type_id = ?';
  db.query(sql, [id], callback);
};

module.exports = {
  createMetalType,
  getAllMetalTypes,
  getMetalTypeById,
  updateMetalType,
  deleteMetalType
};
