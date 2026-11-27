const db = require("./../db");

// Helper function to round to whole numbers
const roundToWholeNumber = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  let num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return 0;
  return Math.round(num);
};

const roundTo3 = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  let num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return 0;
  return Math.round(num * 1000) / 1000;
};

// Get all ledger entries
const getAllLedgerEntries = (callback) => {
  const query = 'SELECT * FROM ledger ORDER BY transaction_date DESC, id DESC';
  db.query(query, (err, results) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, results);
  });
};

// Get ledger entry by ID
const getLedgerEntryById = (id, callback) => {
  const query = 'SELECT * FROM ledger WHERE id = ?';
  db.query(query, [id], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, results[0]);
  });
};

// Get ledger entries by account ID
const getLedgerEntriesByAccountId = (account_id, callback) => {
  const query = 'SELECT * FROM ledger WHERE account_id = ? ORDER BY transaction_date ASC, id ASC';
  db.query(query, [account_id], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, results);
  });
};

// Get ledger entries by invoice number
const getLedgerEntriesByInvoiceNumber = (invoice_number, callback) => {
  const query = 'SELECT * FROM ledger WHERE invoice_number = ? ORDER BY transaction_date ASC, id ASC';
  db.query(query, [invoice_number], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, results);
  });
};

// Get latest balance for a specific account_id
const getLatestBalanceByAccountId = (account_id, callback) => {
  const query = 'SELECT balance FROM ledger WHERE account_id = ? ORDER BY transaction_date DESC, id DESC LIMIT 1';
  db.query(query, [account_id], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    if (results && results[0] && results[0].balance) {
      results[0].balance = Math.round(parseFloat(results[0].balance));
    }
    callback(null, results[0]);
  });
};

// Create multiple ledger entries (for sales with tax breakdown)
// Create multiple ledger entries (for sales with tax breakdown)
const createLedgerEntries = (entries, callback) => {
  if (!entries || entries.length === 0) {
    return callback(new Error("No entries to insert"), null);
  }

  const query = `INSERT INTO ledger 
    (transaction_date, transaction_type, invoice_number, account_id, account_name, 
     amount, dc, credit, debit, balance, net_wt, gross_wt, short_narrative, ot1, ot2, ot3) 
    VALUES ?`;

  const values = entries.map(entry => [
    entry.transaction_date,
    entry.transaction_type,
    entry.invoice_number,
    entry.account_id || null,
    entry.account_name || null,
    roundToWholeNumber(entry.amount),
    entry.dc,
    roundToWholeNumber(entry.credit),
    roundToWholeNumber(entry.debit),
    roundToWholeNumber(entry.balance),
    roundTo3(entry.net_wt),
    roundTo3(entry.gross_wt),
    entry.short_narrative || null,
    entry.ot1 || null,
    entry.ot2 || null,
    entry.ot3 || null
  ]);

  console.log("Inserting entries:", JSON.stringify(values, null, 2));

  db.query(query, [values], (err, result) => {
    if (err) {
      console.error("Database insert error:", err);
      return callback(err, null);
    }
    callback(null, result);
  });
};

// Create single ledger entry (for backward compatibility)
const createLedgerEntry = (data, callback) => {
  const roundedCredit = roundToWholeNumber(data.credit);
  const roundedDebit = roundToWholeNumber(data.debit);
  const roundedBalance = roundToWholeNumber(data.balance);
  const roundedNetWt = roundTo3(data.net_wt);
  const roundedGrossWt = roundTo3(data.gross_wt);
  const roundedAmount = roundToWholeNumber(data.amount);

  const query = `INSERT INTO ledger 
    (transaction_date, transaction_type, invoice_number, account_id, account_name, 
     amount, dc, credit, debit, balance, net_wt, gross_wt, short_narrative, ot1, ot2, ot3) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  db.query(
    query,
    [
      data.transaction_date,
      data.transaction_type,
      data.invoice_number || null,
      data.account_id || null,
      data.account_name || null,
      roundedAmount,
      data.dc || null,
      roundedCredit,
      roundedDebit,
      roundedBalance,
      roundedNetWt,
      roundedGrossWt,
      data.short_narrative || null,
      data.ot1 || null,
      data.ot2 || null,
      data.ot3 || null
    ],
    (err, result) => {
      if (err) {
        console.error("Database insert error:", err);
        return callback(err, null);
      }
      callback(null, result.insertId);
    }
  );
};

// Update ledger entry
const updateLedgerEntry = (id, data, callback) => {
  const query = `UPDATE ledger SET 
    transaction_date = COALESCE(?, transaction_date),
    transaction_type = COALESCE(?, transaction_type),
    invoice_number = COALESCE(?, invoice_number),
    account_id = COALESCE(?, account_id),
    account_name = COALESCE(?, account_name),
    amount = COALESCE(?, amount),
    dc = COALESCE(?, dc),
    credit = COALESCE(?, credit),
    debit = COALESCE(?, debit),
    balance = COALESCE(?, balance),
    net_wt = COALESCE(?, net_wt),
    gross_wt = COALESCE(?, gross_wt),
    short_narrative = COALESCE(?, short_narrative),
    ot1 = COALESCE(?, ot1),
    ot2 = COALESCE(?, ot2),
    ot3 = COALESCE(?, ot3)
    WHERE id = ?`;

  db.query(
    query,
    [
      data.transaction_date,
      data.transaction_type,
      data.invoice_number,
      data.account_id,
      data.account_name,
      data.amount,
      data.dc,
      data.credit,
      data.debit,
      data.balance,
      data.net_wt,
      data.gross_wt,
      data.short_narrative,
      data.ot1,
      data.ot2,
      data.ot3,
      id
    ],
    (err, result) => {
      if (err) {
        return callback(err, null);
      }
      callback(null, result);
    }
  );
};

// Delete ledger entry
const deleteLedgerEntry = (id, callback) => {
  const query = 'DELETE FROM ledger WHERE id = ?';
  db.query(query, [id], (err, result) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, result);
  });
};

// Delete ledger entries by invoice number
const deleteLedgerEntriesByInvoiceNumber = (invoice_number, callback) => {
  const query = 'DELETE FROM ledger WHERE invoice_number = ?';
  db.query(query, [invoice_number], (err, result) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, result);
  });
};

// Get ledger entries by transaction type
const getLedgerEntriesByType = (transaction_type, callback) => {
  const query = 'SELECT * FROM ledger WHERE transaction_type = ? ORDER BY transaction_date DESC';
  db.query(query, [transaction_type], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, results);
  });
};

// Get ledger entries by date range
const getLedgerEntriesByDateRange = (start_date, end_date, callback) => {
  const query = 'SELECT * FROM ledger WHERE transaction_date BETWEEN ? AND ? ORDER BY transaction_date DESC';
  db.query(query, [start_date, end_date], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, results);
  });
};

// Get ledger entries by date range and account ID
const getLedgerEntriesByDateRangeAndAccount = (start_date, end_date, account_id, callback) => {
  const query = 'SELECT * FROM ledger WHERE transaction_date BETWEEN ? AND ? AND account_id = ? ORDER BY transaction_date DESC';
  db.query(query, [start_date, end_date, account_id], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, results);
  });
};

// Get ledger summary by account ID
const getLedgerSummaryByAccountId = (account_id, callback) => {
  const query = `SELECT 
    SUM(credit) as total_credit,
    SUM(debit) as total_debit,
    MAX(balance) as current_balance,
    SUM(net_wt) as total_net_wt,
    SUM(gross_wt) as total_gross_wt,
    SUM(amount) as total_amount,
    COUNT(*) as total_entries
    FROM ledger WHERE account_id = ?`;

  db.query(query, [account_id], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    callback(null, results[0]);
  });
};

// Get customer ledger with running balance
const getCustomerLedgerWithBalance = (customer_id, callback) => {
  const query = `
    SELECT 
      l.*,
      a.account_name as customer_name,
      a.mobile
    FROM ledger l
    LEFT JOIN account_details a ON l.account_id = a.account_id
    WHERE l.account_id = ? 
    ORDER BY l.transaction_date ASC, l.id ASC
  `;
  
  db.query(query, [customer_id], (err, results) => {
    if (err) {
      return callback(err, null);
    }
    
    // Calculate running balance
    let runningBalance = 0;
    const ledgerWithBalance = results.map(row => {
      const debit = parseFloat(row.debit) || 0;
      const credit = parseFloat(row.credit) || 0;
      runningBalance = runningBalance + debit - credit;
      return {
        ...row,
        running_balance: runningBalance
      };
    });
    
    callback(null, ledgerWithBalance);
  });
};

module.exports = {
  getAllLedgerEntries,
  getLedgerEntryById,
  getLedgerEntriesByAccountId,
  getLedgerEntriesByInvoiceNumber,
  getLatestBalanceByAccountId,
  createLedgerEntry,
  createLedgerEntries,
  updateLedgerEntry,
  deleteLedgerEntry,
  deleteLedgerEntriesByInvoiceNumber,
  getLedgerEntriesByType,
  getLedgerEntriesByDateRange,
  getLedgerEntriesByDateRangeAndAccount,
  getLedgerSummaryByAccountId,
  getCustomerLedgerWithBalance
};