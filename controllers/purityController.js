const purityModel = require('../models/purityModel');

const FIELDS = [
  'name', 'metal', 'purity_percentage', 'purity', 'urd_purity',
  'desc', 'old_purity_desc', 'cut_issue', 'skin_print',
];

const pickFields = (body = {}) =>
  FIELDS.reduce((acc, key) => {
    acc[key] = body[key];
    return acc;
  }, {});

const isValidId = (id) => /^\d+$/.test(String(id));

// Turn MySQL errors into readable HTTP responses
const handleDbError = (err, res, action) => {
  console.error(`Purity ${action} error:`, err.sqlMessage || err);

  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ message: 'A purity with this name already exists' });
  }
  if (err.code === 'ER_BAD_FIELD_ERROR') {
    return res.status(500).json({ message: `Database column missing: ${err.sqlMessage}` });
  }
  if (err.code === 'ER_DATA_TOO_LONG' || err.code === 'ER_TRUNCATED_WRONG_VALUE') {
    return res.status(400).json({ message: `Invalid data: ${err.sqlMessage}` });
  }
  return res.status(500).json({ message: `Error ${action} data` });
};

const createPurity = (req, res) => {
  const purityData = pickFields(req.body);

  if (!purityData.name || !String(purityData.name).trim()) {
    return res.status(400).json({ message: 'Purity name is required' });
  }

  purityModel.createPurity(purityData, (err, result) => {
    if (err) return handleDbError(err, res, 'inserting');
    res.status(201).json({ id: result.insertId, message: 'Purity record created' });
  });
};

const getAllPurities = (req, res) => {
  purityModel.getAllPurities((err, results) => {
    if (err) return handleDbError(err, res, 'fetching');
    res.status(200).json(results);
  });
};

const getPurityById = (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ message: 'Invalid ID' });

  purityModel.getPurityById(id, (err, results) => {
    if (err) return handleDbError(err, res, 'fetching');
    if (results.length === 0) {
      return res.status(404).json({ message: 'Record not found' });
    }
    res.status(200).json(results[0]);
  });
};

const updatePurityById = (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ message: 'Invalid ID' });

  const purityData = pickFields(req.body);
  if (!purityData.name || !String(purityData.name).trim()) {
    return res.status(400).json({ message: 'Purity name is required' });
  }

  purityModel.updatePurityById(id, purityData, (err, result) => {
    if (err) return handleDbError(err, res, 'updating');
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Record not found' });
    }
    res.status(200).json({ message: 'Purity record updated' });
  });
};

const deletePurityById = (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ message: 'Invalid ID' });

  purityModel.deletePurityById(id, (err, result) => {
    if (err) return handleDbError(err, res, 'deleting');
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Record not found' });
    }
    res.status(200).json({ message: 'Purity record deleted' });
  });
};

module.exports = {
  createPurity,
  getAllPurities,
  getPurityById,
  updatePurityById,
  deletePurityById,
};