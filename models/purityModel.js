const db = require('../db');

// Convert "", undefined, whitespace-only -> NULL; otherwise trimmed string
const clean = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};

// Build the values array in the exact column order used by the queries
const toValues = (d) => [
  clean(d.name),
  clean(d.metal),
  clean(d.purity_percentage), // stored as text, e.g. "91.6 %"
  clean(d.purity),
  clean(d.urd_purity),
  clean(d.desc),
  clean(d.old_purity_desc),
  clean(d.cut_issue),
  clean(d.skin_print),
];

const createPurity = (data, callback) => {
  const sql = `
    INSERT INTO purity
      (name, metal, purity_percentage, purity, urd_purity, \`desc\`,
       old_purity_desc, cut_issue, skin_print)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  db.query(sql, toValues(data), callback);
};

const getAllPurities = (callback) => {
  db.query('SELECT * FROM purity ORDER BY purity_id ASC', callback);
};

const getPurityById = (id, callback) => {
  db.query('SELECT * FROM purity WHERE purity_id = ?', [id], callback);
};

const updatePurityById = (id, data, callback) => {
  const sql = `
    UPDATE purity
    SET name = ?, metal = ?, purity_percentage = ?, purity = ?, urd_purity = ?,
        \`desc\` = ?, old_purity_desc = ?, cut_issue = ?, skin_print = ?
    WHERE purity_id = ?
  `;
  db.query(sql, [...toValues(data), id], callback);
};

const deletePurityById = (id, callback) => {
  db.query('DELETE FROM purity WHERE purity_id = ?', [id], callback);
};

module.exports = {
  createPurity,
  getAllPurities,
  getPurityById,
  updatePurityById,
  deletePurityById,
};