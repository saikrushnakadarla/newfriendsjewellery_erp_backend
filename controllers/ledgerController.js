const ledgerModel = require('./../models/ledgerModel');
const db = require('./../db');

// Helper function to round to whole numbers
const roundToWholeNumber = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  let num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return 0;
  return Math.round(num);
};

// Get all ledger entries
const getAllLedgerEntries = (req, res) => {
  ledgerModel.getAllLedgerEntries((err, results) => {
    if (err) {
      console.error('Error fetching ledger entries:', err);
      return res.status(500).json({ error: 'Database query failed' });
    }
    res.json(results);
  });
};

// Get ledger entry by ID
const getLedgerEntryById = (req, res) => {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({ error: "ID is required" });
  }

  ledgerModel.getLedgerEntryById(id, (err, result) => {
    if (err) {
      console.error('Error fetching ledger entry:', err);
      return res.status(500).json({ error: 'Database query failed' });
    }
    if (!result) {
      return res.status(404).json({ error: 'Ledger entry not found' });
    }
    res.json(result);
  });
};

// Get ledger entries by account ID
const getLedgerEntriesByAccountId = (req, res) => {
  const { account_id } = req.params;

  if (!account_id) {
    return res.status(400).json({ error: "Account ID is required" });
  }

  ledgerModel.getLedgerEntriesByAccountId(account_id, (err, results) => {
    if (err) {
      console.error('Error fetching ledger entries by account ID:', err);
      return res.status(500).json({ error: 'Database query failed' });
    }
    res.json(results);
  });
};

// Get ledger entries by invoice number
const getLedgerEntriesByInvoiceNumber = (req, res) => {
  const { invoice_number } = req.params;

  if (!invoice_number) {
    return res.status(400).json({ error: "Invoice number is required" });
  }

  ledgerModel.getLedgerEntriesByInvoiceNumber(invoice_number, (err, results) => {
    if (err) {
      console.error('Error fetching ledger entries by invoice number:', err);
      return res.status(500).json({ error: 'Database query failed' });
    }
    res.json(results);
  });
};

// Create ledger entries for sales with tax breakdown
// Create ledger entries for sales with tax breakdown
// Create ledger entries for sales with tax breakdown
const createSalesLedgerEntries = async (req, res) => {
  try {
    const {
      customer_id,
      customer_name,
      invoice_number,
      transaction_date,
      sales_amount,
      cgst_amount,
      sgst_amount,
      total_amount,
      net_wt,
      gross_wt,
      transaction_type = 'Sales'
    } = req.body;

    console.log("========== LEDGER SALES API CALL ==========");
    console.log("Raw received data:", JSON.stringify(req.body, null, 2));

    // Validate required fields
    if (!customer_id) {
      return res.status(400).json({ error: "Customer ID is required." });
    }
    if (!invoice_number) {
      return res.status(400).json({ error: "Invoice number is required." });
    }
    if (!transaction_date) {
      return res.status(400).json({ error: "Transaction date is required." });
    }

    // Get customer details from account_details table
    const customerQuery = 'SELECT account_id, account_name FROM account_details WHERE account_id = ?';
    const customerResult = await new Promise((resolve, reject) => {
      db.query(customerQuery, [customer_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!customerResult || customerResult.length === 0) {
      return res.status(404).json({ error: "Customer not found in account_details." });
    }

    const customerAccountId = customerResult[0].account_id;
    const customerAccountName = customerResult[0].account_name;

    // Get Sales account ID from account_details
    const salesQuery = 'SELECT account_id, account_name FROM account_details WHERE account_name = "Sales"';
    const salesResult = await new Promise((resolve, reject) => {
      db.query(salesQuery, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!salesResult || salesResult.length === 0) {
      return res.status(404).json({ error: "Sales account not found in account_details." });
    }

    const salesAccountId = salesResult[0].account_id;
    const salesAccountName = salesResult[0].account_name;

    // Get CGST account ID from account_details
    const cgstQuery = 'SELECT account_id, account_name FROM account_details WHERE account_name = "CGST"';
    const cgstResult = await new Promise((resolve, reject) => {
      db.query(cgstQuery, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    // Get SGST account ID from account_details
    const sgstQuery = 'SELECT account_id, account_name FROM account_details WHERE account_name = "SGST"';
    const sgstResult = await new Promise((resolve, reject) => {
      db.query(sgstQuery, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    // Round all amounts
    const roundedSalesAmount = roundToWholeNumber(sales_amount);
    const roundedCgst = roundToWholeNumber(cgst_amount);
    const roundedSgst = roundToWholeNumber(sgst_amount);
    const roundedTotal = roundToWholeNumber(total_amount);
    const roundedNetWt = parseFloat(net_wt) || 0;
    const roundedGrossWt = parseFloat(gross_wt) || 0;

    // Get previous balance for this customer
    let previousBalance = 0;
    const latestBalance = await new Promise((resolve, reject) => {
      ledgerModel.getLatestBalanceByAccountId(customerAccountId, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    previousBalance = latestBalance ? roundToWholeNumber(latestBalance.balance) : 0;

    console.log(`Previous balance for customer ${customerAccountId}: ${previousBalance}`);

    // Prepare ledger entries
    const entries = [];
    let runningBalance = previousBalance;

    // ENTRY 1: Customer (Total Amount - Debit)
    runningBalance = runningBalance + roundedTotal;
    entries.push({
      transaction_date: transaction_date,
      transaction_type: transaction_type,
      invoice_number: invoice_number,
      account_id: customerAccountId,  // Customer account_id from account_details
      account_name: customerAccountName,
      amount: roundedTotal,
      dc: 'D',
      credit: 0,
      debit: roundedTotal,
      balance: runningBalance,
      net_wt: roundedNetWt,
      gross_wt: roundedGrossWt,
      short_narrative: 'Sales',
      ot1: null,
      ot2: null,
      ot3: null
    });

    // ENTRY 2: Sales Account (Sales Amount - Credit)
    runningBalance = runningBalance - roundedSalesAmount;
    entries.push({
      transaction_date: transaction_date,
      transaction_type: transaction_type,
      invoice_number: invoice_number,
      account_id: salesAccountId,  // Sales account_id from account_details
      account_name: salesAccountName,
      amount: roundedSalesAmount,
      dc: 'C',
      credit: roundedSalesAmount,
      debit: 0,
      balance: runningBalance,
      net_wt: roundedNetWt,
      gross_wt: roundedGrossWt,
      short_narrative: 'Sales',
      ot1: null,
      ot2: null,
      ot3: null
    });

    // ENTRY 3: CGST (CGST Amount - Credit)
    if (roundedCgst > 0 && cgstResult && cgstResult.length > 0) {
      runningBalance = runningBalance - roundedCgst;
      entries.push({
        transaction_date: transaction_date,
        transaction_type: transaction_type,
        invoice_number: invoice_number,
        account_id: cgstResult[0].account_id,  // CGST account_id from account_details
        account_name: cgstResult[0].account_name,
        amount: roundedCgst,
        dc: 'C',
        credit: roundedCgst,
        debit: 0,
        balance: runningBalance,
        net_wt: 0,
        gross_wt: 0,
        short_narrative: 'CGST',
        ot1: null,
        ot2: null,
        ot3: null
      });
    }

    // ENTRY 4: SGST (SGST Amount - Credit)
    if (roundedSgst > 0 && sgstResult && sgstResult.length > 0) {
      runningBalance = runningBalance - roundedSgst;
      entries.push({
        transaction_date: transaction_date,
        transaction_type: transaction_type,
        invoice_number: invoice_number,
        account_id: sgstResult[0].account_id,  // SGST account_id from account_details
        account_name: sgstResult[0].account_name,
        amount: roundedSgst,
        dc: 'C',
        credit: roundedSgst,
        debit: 0,
        balance: runningBalance,
        net_wt: 0,
        gross_wt: 0,
        short_narrative: 'SGST',
        ot1: null,
        ot2: null,
        ot3: null
      });
    }

    console.log("Entries to insert:", JSON.stringify(entries, null, 2));

    // Insert all entries
    const result = await new Promise((resolve, reject) => {
      ledgerModel.createLedgerEntries(entries, (err, result) => {
        if (err) {
          console.error("Database insert error:", err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });

    console.log(`Ledger entries created: ${entries.length} entries`);
    console.log("========== LEDGER SALES API END ==========");

    res.status(201).json({
      success: true,
      message: "Ledger entries created successfully.",
      entries_count: entries.length,
      previous_balance: previousBalance,
      current_balance: runningBalance,
      entries: entries
    });

  } catch (error) {
    console.error("Error creating ledger entries:", error);
    return res.status(500).json({
      error: "Database error while creating ledger entries.",
      details: error.message,
      stack: error.stack
    });
  }
};

// Create generic ledger entry (for other transactions)
// Create generic ledger entry (for other transactions)
const createLedgerEntry = async (req, res) => {
  try {
    const {
      transaction_date,
      transaction_type,
      invoice_number,
      account_id,
      account_name,
      amount,
      dc,
      net_wt,
      gross_wt,
      short_narrative,
      ot1,
      ot2,
      ot3
    } = req.body;

    console.log("========== LEDGER API CALL ==========");
    console.log("Raw received data:", JSON.stringify(req.body, null, 2));

    // Validate required fields
    if (!transaction_date || !transaction_type) {
      return res.status(400).json({ error: "Transaction date and transaction type are required." });
    }

    if (!account_id) {
      return res.status(400).json({ error: "Account ID is required for ledger entry." });
    }

    // Verify account exists in account_details
    const accountQuery = 'SELECT account_id, account_name FROM account_details WHERE account_id = ?';
    const accountResult = await new Promise((resolve, reject) => {
      db.query(accountQuery, [account_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!accountResult || accountResult.length === 0) {
      return res.status(404).json({ error: "Account not found in account_details." });
    }

    const validAccountId = accountResult[0].account_id;
    const validAccountName = accountResult[0].account_name;

    // Round all numeric values
    const validAmount = roundToWholeNumber(amount);
    const validNetWt = parseFloat(net_wt) || 0;
    const validGrossWt = parseFloat(gross_wt) || 0;

    // Determine debit/credit based on DC
    let debit = 0;
    let credit = 0;
    if (dc === 'D') {
      debit = validAmount;
    } else if (dc === 'C') {
      credit = validAmount;
    }

    // Get previous balance for this account
    let previousBalance = 0;
    const latestBalance = await new Promise((resolve, reject) => {
      ledgerModel.getLatestBalanceByAccountId(validAccountId, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    previousBalance = latestBalance ? roundToWholeNumber(latestBalance.balance) : 0;

    // Calculate new balance
    const newBalance = roundToWholeNumber(previousBalance + debit - credit);

    const entryData = {
      transaction_date: transaction_date,
      transaction_type: transaction_type,
      invoice_number: invoice_number || null,
      account_id: validAccountId,
      account_name: validAccountName,
      amount: validAmount,
      dc: dc,
      credit: credit,
      debit: debit,
      balance: newBalance,
      net_wt: validNetWt,
      gross_wt: validGrossWt,
      short_narrative: short_narrative || null,
      ot1: ot1 || null,
      ot2: ot2 || null,
      ot3: ot3 || null
    };

    console.log("Data to insert:", JSON.stringify(entryData, null, 2));

    // Create ledger entry
    const entryId = await new Promise((resolve, reject) => {
      ledgerModel.createLedgerEntry(entryData, (err, entry_id) => {
        if (err) {
          console.error("Database insert error:", err);
          reject(err);
        } else {
          resolve(entry_id);
        }
      });
    });

    console.log(`Ledger entry created with ID: ${entryId}`);
    console.log("========== LEDGER API END ==========");

    res.status(201).json({
      success: true,
      message: "Ledger entry created successfully.",
      entry_id: entryId,
      previous_balance: previousBalance,
      current_balance: newBalance
    });

  } catch (error) {
    console.error("Error creating ledger entry:", error);
    return res.status(500).json({
      error: "Database error while creating ledger entry.",
      details: error.message,
      stack: error.stack
    });
  }
};
// Update ledger entry by ID
const updateLedgerEntry = (req, res) => {
  const { id } = req.params;
  const updateData = req.body;

  if (!id) {
    return res.status(400).json({ error: "ID is required" });
  }

  ledgerModel.updateLedgerEntry(id, updateData, (err, result) => {
    if (err) {
      console.error("Error updating ledger entry:", err);
      return res.status(500).json({ error: "Database error." });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Ledger entry not found" });
    }

    res.status(200).json({
      message: "Ledger entry updated successfully.",
    });
  });
};

// Delete ledger entry by ID
const deleteLedgerEntry = (req, res) => {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({ error: "ID is required" });
  }

  ledgerModel.deleteLedgerEntry(id, (err, result) => {
    if (err) {
      console.error("Error deleting ledger entry:", err);
      return res.status(500).json({ error: "Database error." });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Ledger entry not found" });
    }

    res.status(200).json({
      message: "Ledger entry deleted successfully.",
    });
  });
};

// Delete ledger entries by invoice number
const deleteLedgerEntriesByInvoiceNumber = (req, res) => {
  const { invoice_number } = req.params;

  if (!invoice_number) {
    return res.status(400).json({ error: "Invoice number is required" });
  }

  ledgerModel.deleteLedgerEntriesByInvoiceNumber(invoice_number, (err, result) => {
    if (err) {
      console.error("Error deleting ledger entries:", err);
      return res.status(500).json({ error: "Database error." });
    }

    res.status(200).json({
      message: `Ledger entries deleted successfully. ${result.affectedRows} entries removed.`,
    });
  });
};

// Get ledger entries by transaction type
const getLedgerEntriesByType = (req, res) => {
  const { transaction_type } = req.params;

  if (!transaction_type) {
    return res.status(400).json({ error: "Transaction type is required" });
  }

  ledgerModel.getLedgerEntriesByType(transaction_type, (err, results) => {
    if (err) {
      console.error("Error fetching ledger entries by type:", err);
      return res.status(500).json({ error: "Database error." });
    }
    res.status(200).json(results);
  });
};

// Get ledger entries by date range
const getLedgerEntriesByDateRange = (req, res) => {
  const { start_date, end_date } = req.query;

  if (!start_date || !end_date) {
    return res.status(400).json({ error: "Start date and end date are required" });
  }

  ledgerModel.getLedgerEntriesByDateRange(start_date, end_date, (err, results) => {
    if (err) {
      console.error("Error fetching ledger entries by date range:", err);
      return res.status(500).json({ error: "Database error." });
    }
    res.status(200).json(results);
  });
};

// Get ledger entries by date range and account ID
const getLedgerEntriesByDateRangeAndAccount = (req, res) => {
  const { start_date, end_date, account_id } = req.query;

  if (!start_date || !end_date) {
    return res.status(400).json({ error: "Start date and end date are required" });
  }

  if (!account_id) {
    return res.status(400).json({ error: "Account ID is required" });
  }

  ledgerModel.getLedgerEntriesByDateRangeAndAccount(start_date, end_date, account_id, (err, results) => {
    if (err) {
      console.error("Error fetching ledger entries by date range and account:", err);
      return res.status(500).json({ error: "Database error." });
    }
    res.status(200).json(results);
  });
};

// Get ledger summary by account ID
const getLedgerSummaryByAccountId = (req, res) => {
  const { account_id } = req.params;

  if (!account_id) {
    return res.status(400).json({ error: "Account ID is required" });
  }

  ledgerModel.getLedgerSummaryByAccountId(account_id, (err, results) => {
    if (err) {
      console.error("Error fetching ledger summary:", err);
      return res.status(500).json({ error: "Database error." });
    }
    res.status(200).json(results);
  });
};

// Get customer ledger with running balance
const getCustomerLedgerWithBalance = (req, res) => {
  const { customer_id } = req.params;

  if (!customer_id) {
    return res.status(400).json({ error: "Customer ID is required" });
  }

  ledgerModel.getCustomerLedgerWithBalance(customer_id, (err, results) => {
    if (err) {
      console.error("Error fetching customer ledger:", err);
      return res.status(500).json({ error: "Database error." });
    }
    res.status(200).json(results);
  });
};


// Create ledger entries for purchase with tax breakdown
const createPurchaseLedgerEntries = async (req, res) => {
  try {
    const {
      supplier_id,
      supplier_name,
      invoice_number,
      transaction_date,
      purchase_amount,
      cgst_amount,
      sgst_amount,
      total_amount,
      net_wt,
      gross_wt,
      transaction_type = 'Purchase'
    } = req.body;

    console.log("========== LEDGER PURCHASE API CALL ==========");
    console.log("Raw received data:", JSON.stringify(req.body, null, 2));

    // Validate required fields
    if (!supplier_id) {
      return res.status(400).json({ error: "Supplier ID is required." });
    }
    if (!invoice_number) {
      return res.status(400).json({ error: "Invoice number is required." });
    }
    if (!transaction_date) {
      return res.status(400).json({ error: "Transaction date is required." });
    }

    // Get supplier details from account_details table
    const supplierQuery = 'SELECT account_id, account_name FROM account_details WHERE account_id = ?';
    const supplierResult = await new Promise((resolve, reject) => {
      db.query(supplierQuery, [supplier_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!supplierResult || supplierResult.length === 0) {
      return res.status(404).json({ error: "Supplier not found in account_details." });
    }

    const supplierAccountId = supplierResult[0].account_id;
    const supplierAccountName = supplierResult[0].account_name;

    // Get Purchase account ID from account_details
    const purchaseQuery = 'SELECT account_id, account_name FROM account_details WHERE account_name = "Purchase"';
    const purchaseResult = await new Promise((resolve, reject) => {
      db.query(purchaseQuery, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!purchaseResult || purchaseResult.length === 0) {
      return res.status(404).json({ error: "Purchase account not found in account_details." });
    }

    const purchaseAccountId = purchaseResult[0].account_id;
    const purchaseAccountName = purchaseResult[0].account_name;

    // Get CGST account ID from account_details
    const cgstQuery = 'SELECT account_id, account_name FROM account_details WHERE account_name = "CGST"';
    const cgstResult = await new Promise((resolve, reject) => {
      db.query(cgstQuery, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    // Get SGST account ID from account_details
    const sgstQuery = 'SELECT account_id, account_name FROM account_details WHERE account_name = "SGST"';
    const sgstResult = await new Promise((resolve, reject) => {
      db.query(sgstQuery, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    // Round all amounts
    const roundedPurchaseAmount = roundToWholeNumber(purchase_amount);
    const roundedCgst = roundToWholeNumber(cgst_amount);
    const roundedSgst = roundToWholeNumber(sgst_amount);
    const roundedTotal = roundToWholeNumber(total_amount);
    const roundedNetWt = parseFloat(net_wt) || 0;
    const roundedGrossWt = parseFloat(gross_wt) || 0;

    // Get previous balance for this supplier
    let previousBalance = 0;
    const latestBalance = await new Promise((resolve, reject) => {
      ledgerModel.getLatestBalanceByAccountId(supplierAccountId, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    previousBalance = latestBalance ? roundToWholeNumber(latestBalance.balance) : 0;

    console.log(`Previous balance for supplier ${supplierAccountId}: ${previousBalance}`);

    // Prepare ledger entries
    const entries = [];
    let runningBalance = previousBalance;

    // ENTRY 1: Supplier (Total Amount - Credit) - Supplier is getting money
    runningBalance = runningBalance - roundedTotal;
    entries.push({
      transaction_date: transaction_date,
      transaction_type: transaction_type,
      invoice_number: invoice_number,
      account_id: supplierAccountId,
      account_name: supplierAccountName,
      amount: roundedTotal,
      dc: 'C', // Credit - Supplier is owed money
      credit: roundedTotal,
      debit: 0,
      balance: runningBalance,
      net_wt: roundedNetWt,
      gross_wt: roundedGrossWt,
      short_narrative: 'Purchase',
      ot1: null,
      ot2: null,
      ot3: null
    });

    // ENTRY 2: Purchase Account (Purchase Amount - Debit) - Purchase expense
    runningBalance = runningBalance + roundedPurchaseAmount;
    entries.push({
      transaction_date: transaction_date,
      transaction_type: transaction_type,
      invoice_number: invoice_number,
      account_id: purchaseAccountId,
      account_name: purchaseAccountName,
      amount: roundedPurchaseAmount,
      dc: 'D', // Debit - Purchase expense
      credit: 0,
      debit: roundedPurchaseAmount,
      balance: runningBalance,
      net_wt: roundedNetWt,
      gross_wt: roundedGrossWt,
      short_narrative: 'Purchase',
      ot1: null,
      ot2: null,
      ot3: null
    });

    // ENTRY 3: CGST (CGST Amount - Debit) - Input tax credit
    if (roundedCgst > 0 && cgstResult && cgstResult.length > 0) {
      runningBalance = runningBalance + roundedCgst;
      entries.push({
        transaction_date: transaction_date,
        transaction_type: transaction_type,
        invoice_number: invoice_number,
        account_id: cgstResult[0].account_id,
        account_name: cgstResult[0].account_name,
        amount: roundedCgst,
        dc: 'D', // Debit - Input tax credit
        credit: 0,
        debit: roundedCgst,
        balance: runningBalance,
        net_wt: 0,
        gross_wt: 0,
        short_narrative: 'CGST',
        ot1: null,
        ot2: null,
        ot3: null
      });
    }

    // ENTRY 4: SGST (SGST Amount - Debit) - Input tax credit
    if (roundedSgst > 0 && sgstResult && sgstResult.length > 0) {
      runningBalance = runningBalance + roundedSgst;
      entries.push({
        transaction_date: transaction_date,
        transaction_type: transaction_type,
        invoice_number: invoice_number,
        account_id: sgstResult[0].account_id,
        account_name: sgstResult[0].account_name,
        amount: roundedSgst,
        dc: 'D', // Debit - Input tax credit
        credit: 0,
        debit: roundedSgst,
        balance: runningBalance,
        net_wt: 0,
        gross_wt: 0,
        short_narrative: 'SGST',
        ot1: null,
        ot2: null,
        ot3: null
      });
    }

    console.log("Entries to insert:", JSON.stringify(entries, null, 2));

    // Insert all entries
    const result = await new Promise((resolve, reject) => {
      ledgerModel.createLedgerEntries(entries, (err, result) => {
        if (err) {
          console.error("Database insert error:", err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });

    console.log(`Ledger entries created: ${entries.length} entries`);
    console.log("========== LEDGER PURCHASE API END ==========");

    res.status(201).json({
      success: true,
      message: "Ledger entries created successfully.",
      entries_count: entries.length,
      previous_balance: previousBalance,
      current_balance: runningBalance,
      entries: entries
    });

  } catch (error) {
    console.error("Error creating ledger entries:", error);
    return res.status(500).json({
      error: "Database error while creating ledger entries.",
      details: error.message,
      stack: error.stack
    });
  }
};

// Create ledger entries for payment
const createPaymentLedgerEntries = async (req, res) => {
  try {
    const {
      account_id,
      account_name,
      invoice_number,
      transaction_date,
      payment_amount,
      payment_mode,
      reference_number,
      transaction_type = 'Payment'
    } = req.body;

    console.log("========== LEDGER PAYMENT API CALL ==========");
    console.log("Raw received data:", JSON.stringify(req.body, null, 2));

    // Validate required fields
    if (!account_id) {
      return res.status(400).json({ error: "Account ID is required." });
    }
    if (!invoice_number) {
      return res.status(400).json({ error: "Invoice number is required." });
    }
    if (!transaction_date) {
      return res.status(400).json({ error: "Transaction date is required." });
    }
    if (!payment_amount || payment_amount <= 0) {
      return res.status(400).json({ error: "Payment amount is required and must be greater than 0." });
    }

    // Get account details from account_details table
    const accountQuery = 'SELECT account_id, account_name FROM account_details WHERE account_id = ?';
    const accountResult = await new Promise((resolve, reject) => {
      db.query(accountQuery, [account_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!accountResult || accountResult.length === 0) {
      return res.status(404).json({ error: "Account not found in account_details." });
    }

    const supplierAccountId = accountResult[0].account_id;
    const supplierAccountName = accountResult[0].account_name;

    // Get Cash account ID from account_details
    const cashQuery = 'SELECT account_id, account_name FROM account_details WHERE account_name = "Cash"';
    const cashResult = await new Promise((resolve, reject) => {
      db.query(cashQuery, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!cashResult || cashResult.length === 0) {
      return res.status(404).json({ error: "Cash account not found in account_details." });
    }

    const cashAccountId = cashResult[0].account_id;
    const cashAccountName = cashResult[0].account_name;

    // Round all amounts
    const roundedPaymentAmount = roundToWholeNumber(payment_amount);

    // Get previous balance for this supplier
    let previousBalance = 0;
    const latestBalance = await new Promise((resolve, reject) => {
      ledgerModel.getLatestBalanceByAccountId(supplierAccountId, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    previousBalance = latestBalance ? roundToWholeNumber(latestBalance.balance) : 0;

    console.log(`Previous balance for supplier ${supplierAccountId}: ${previousBalance}`);

    // Prepare ledger entries
    const entries = [];
    let runningBalance = previousBalance;

    // ENTRY 1: Supplier Account (Payment Amount - Credit) - Payment reduces the amount owed
    runningBalance = runningBalance - roundedPaymentAmount;
    entries.push({
      transaction_date: transaction_date,
      transaction_type: transaction_type,
      invoice_number: invoice_number,
      account_id: supplierAccountId,
      account_name: supplierAccountName,
      amount: roundedPaymentAmount,
      dc: 'C', // Credit - Payment reduces liability
      credit: roundedPaymentAmount,
      debit: 0,
      balance: runningBalance,
      net_wt: 0,
      gross_wt: 0,
      short_narrative: `Payment - ${payment_mode || 'Cash'}`,
      ot1: reference_number || null,
      ot2: payment_mode || null,
      ot3: null
    });

    // ENTRY 2: Cash Account (Payment Amount - Debit) - Cash is going out
    // Get cash account's current balance
    let cashBalance = 0;
    const latestCashBalance = await new Promise((resolve, reject) => {
      ledgerModel.getLatestBalanceByAccountId(cashAccountId, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    cashBalance = latestCashBalance ? roundToWholeNumber(latestCashBalance.balance) : 0;

    // Cash account balance decreases (debit entry increases balance for asset accounts)
    const newCashBalance = cashBalance + roundedPaymentAmount;
    entries.push({
      transaction_date: transaction_date,
      transaction_type: transaction_type,
      invoice_number: invoice_number,
      account_id: cashAccountId,
      account_name: cashAccountName,
      amount: roundedPaymentAmount,
      dc: 'D', // Debit - Cash going out
      credit: 0,
      debit: roundedPaymentAmount,
      balance: newCashBalance,
      net_wt: 0,
      gross_wt: 0,
      short_narrative: `Payment - ${payment_mode || 'Cash'}`,
      ot1: reference_number || null,
      ot2: payment_mode || null,
      ot3: null
    });

    console.log("Entries to insert:", JSON.stringify(entries, null, 2));

    // Insert all entries
    const result = await new Promise((resolve, reject) => {
      ledgerModel.createLedgerEntries(entries, (err, result) => {
        if (err) {
          console.error("Database insert error:", err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });

    console.log(`Ledger entries created: ${entries.length} entries`);
    console.log("========== LEDGER PAYMENT API END ==========");

    res.status(201).json({
      success: true,
      message: "Ledger entries created successfully.",
      entries_count: entries.length,
      previous_balance: previousBalance,
      current_balance: runningBalance,
      entries: entries
    });

  } catch (error) {
    console.error("Error creating ledger entries:", error);
    return res.status(500).json({
      error: "Database error while creating ledger entries.",
      details: error.message,
      stack: error.stack
    });
  }
};

// Create ledger entries for receipt (payment received from customer)
const createReceiptLedgerEntries = async (req, res) => {
  try {
    const {
      account_id,
      account_name,
      invoice_number,
      transaction_date,
      receipt_amount,
      receipt_mode,
      reference_number,
      is_advance = false,
      transaction_type = 'Receipt'
    } = req.body;

    console.log("========== LEDGER RECEIPT API CALL ==========");
    console.log("Raw received data:", JSON.stringify(req.body, null, 2));

    // Validate required fields
    if (!account_id) {
      return res.status(400).json({ error: "Account ID is required." });
    }
    if (!invoice_number) {
      return res.status(400).json({ error: "Invoice number is required." });
    }
    if (!transaction_date) {
      return res.status(400).json({ error: "Transaction date is required." });
    }
    if (!receipt_amount || receipt_amount <= 0) {
      return res.status(400).json({ error: "Receipt amount is required and must be greater than 0." });
    }

    // Get account details from account_details table
    const accountQuery = 'SELECT account_id, account_name FROM account_details WHERE account_id = ?';
    const accountResult = await new Promise((resolve, reject) => {
      db.query(accountQuery, [account_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!accountResult || accountResult.length === 0) {
      return res.status(404).json({ error: "Account not found in account_details." });
    }

    const customerAccountId = accountResult[0].account_id;
    const customerAccountName = accountResult[0].account_name;

    // Get Cash account ID from account_details
    const cashQuery = 'SELECT account_id, account_name FROM account_details WHERE account_name = "Cash"';
    const cashResult = await new Promise((resolve, reject) => {
      db.query(cashQuery, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (!cashResult || cashResult.length === 0) {
      return res.status(404).json({ error: "Cash account not found in account_details." });
    }

    const cashAccountId = cashResult[0].account_id;
    const cashAccountName = cashResult[0].account_name;

    // Round all amounts
    const roundedReceiptAmount = roundToWholeNumber(receipt_amount);

    // Get previous balance for this customer
    let previousBalance = 0;
    const latestBalance = await new Promise((resolve, reject) => {
      ledgerModel.getLatestBalanceByAccountId(customerAccountId, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    previousBalance = latestBalance ? roundToWholeNumber(latestBalance.balance) : 0;

    console.log(`Previous balance for customer ${customerAccountId}: ${previousBalance}`);

    // Prepare ledger entries
    const entries = [];
    let runningBalance = previousBalance;

    // ENTRY 1: Customer Account (Receipt Amount - Debit) - Receipt reduces customer's debt
    runningBalance = runningBalance - roundedReceiptAmount;
    entries.push({
      transaction_date: transaction_date,
      transaction_type: is_advance ? 'Advance Receipt' : transaction_type,
      invoice_number: invoice_number,
      account_id: customerAccountId,
      account_name: customerAccountName,
      amount: roundedReceiptAmount,
      dc: 'D', // Debit - Receipt reduces customer's liability
      credit: 0,
      debit: roundedReceiptAmount,
      balance: runningBalance,
      net_wt: 0,
      gross_wt: 0,
      short_narrative: is_advance ? 'Advance Receipt' : `Receipt - ${receipt_mode || 'Cash'}`,
      ot1: reference_number || null,
      ot2: receipt_mode || null,
      ot3: is_advance ? 'Advance' : null
    });

    // ENTRY 2: Cash Account (Receipt Amount - Credit) - Cash is coming in
    // Get cash account's current balance
    let cashBalance = 0;
    const latestCashBalance = await new Promise((resolve, reject) => {
      ledgerModel.getLatestBalanceByAccountId(cashAccountId, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    cashBalance = latestCashBalance ? roundToWholeNumber(latestCashBalance.balance) : 0;

    // Cash account balance increases (credit entry increases balance for asset accounts)
    const newCashBalance = cashBalance - roundedReceiptAmount;
    entries.push({
      transaction_date: transaction_date,
      transaction_type: is_advance ? 'Advance Receipt' : transaction_type,
      invoice_number: invoice_number,
      account_id: cashAccountId,
      account_name: cashAccountName,
      amount: roundedReceiptAmount,
      dc: 'C', // Credit - Cash coming in
      credit: roundedReceiptAmount,
      debit: 0,
      balance: newCashBalance,
      net_wt: 0,
      gross_wt: 0,
      short_narrative: is_advance ? 'Advance Receipt' : `Receipt - ${receipt_mode || 'Cash'}`,
      ot1: reference_number || null,
      ot2: receipt_mode || null,
      ot3: is_advance ? 'Advance' : null
    });

    console.log("Entries to insert:", JSON.stringify(entries, null, 2));

    // Insert all entries
    const result = await new Promise((resolve, reject) => {
      ledgerModel.createLedgerEntries(entries, (err, result) => {
        if (err) {
          console.error("Database insert error:", err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });

    console.log(`Ledger entries created: ${entries.length} entries`);
    console.log("========== LEDGER RECEIPT API END ==========");

    res.status(201).json({
      success: true,
      message: "Ledger entries created successfully.",
      entries_count: entries.length,
      previous_balance: previousBalance,
      current_balance: runningBalance,
      entries: entries
    });

  } catch (error) {
    console.error("Error creating ledger entries:", error);
    return res.status(500).json({
      error: "Database error while creating ledger entries.",
      details: error.message,
      stack: error.stack
    });
  }
};



// Get Profit & Loss Statement
// Get Profit & Loss Statement
// Get Profit & Loss Statement with proper COGS calculation
// Get Profit & Loss Statement with proper COGS calculation
const getProfitAndLoss = async (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    if (!start_date || !end_date) {
      return res.status(400).json({
        error: "Start date and end date are required"
      });
    }

    // ============================================================
    // 1. SALES REVENUE (from Customer Account debits - total amount)
    // ============================================================
    const salesQuery = `
      SELECT 
        l.account_id,
        l.account_name,
        SUM(l.debit) as total_debit,
        SUM(l.credit) as total_credit
      FROM ledger l
      WHERE l.transaction_date BETWEEN ? AND ?
        AND l.transaction_type = 'Sales'
        AND (
          l.account_name LIKE '%Customer%' 
          OR l.account_id IN (
            SELECT account_id FROM account_details WHERE account_group = 'CUSTOMERS'
          )
        )
      GROUP BY l.account_id, l.account_name
    `;

    const salesResults = await new Promise((resolve, reject) => {
      db.query(salesQuery, [start_date, end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    let totalSalesRevenue = 0;
    salesResults.forEach(row => {
      const netAmount = (parseFloat(row.total_debit) || 0) - (parseFloat(row.total_credit) || 0);
      if (netAmount > 0) {
        totalSalesRevenue += netAmount;
      }
    });

    // ============================================================
    // 2. OPENING STOCK (stock available at START of period)
    //    = Tags created before start_date
    //    - Tags sold before start_date
    // ============================================================
    const openingStockQuery = `
      SELECT 
        SUM(
          (COALESCE(ot.pur_rate_cut, 0) * COALESCE(ot.pur_TotalWeight_AW, ot.pur_Weight_BW, 0))
          + COALESCE(ot.pur_Making_Charges, 0)
          + COALESCE(ot.pur_Stones_Price, 0)
        ) as total_purchase_value,
        COUNT(*) as total_products
      FROM opening_tags_entry ot
      WHERE ot.date < ?
        AND ot.opentag_id NOT IN (
          SELECT rd.opentag_id
          FROM repair_details rd
          WHERE rd.transaction_status = 'Sales'
            AND rd.date < ?
            AND rd.opentag_id IS NOT NULL
        )
    `;

    const openingStockResult = await new Promise((resolve, reject) => {
      db.query(
        openingStockQuery,
        [`${start_date} 00:00:00`, `${start_date} 00:00:00`],
        (err, results) => {
          if (err) reject(err);
          else resolve(results[0] || { total_purchase_value: 0, total_products: 0 });
        }
      );
    });

    let openingStock = roundToWholeNumber(parseFloat(openingStockResult.total_purchase_value) || 0);

    // ============================================================
    // 3. PURCHASES (value of tags ADDED during the period)
    // ============================================================
    const purchasesQuery = `
      SELECT 
        SUM(
          (COALESCE(pur_rate_cut, 0) * COALESCE(pur_TotalWeight_AW, pur_Weight_BW, 0))
          + COALESCE(pur_Making_Charges, 0)
          + COALESCE(pur_Stones_Price, 0)
        ) as total_purchase_value,
        COUNT(*) as total_products
      FROM opening_tags_entry
      WHERE date BETWEEN ? AND ?
    `;

    const purchasesResult = await new Promise((resolve, reject) => {
      db.query(
        purchasesQuery,
        [`${start_date} 00:00:00`, `${end_date} 23:59:59`],
        (err, results) => {
          if (err) reject(err);
          else resolve(results[0] || { total_purchase_value: 0, total_products: 0 });
        }
      );
    });

    let totalPurchases = roundToWholeNumber(parseFloat(purchasesResult.total_purchase_value) || 0);

    // ============================================================
    // 4. CLOSING STOCK (stock available at END of period)
    //    = Tags created on/before end_date
    //    - Tags sold on/before end_date
    // ============================================================
    const closingStockQuery = `
      SELECT 
        SUM(
          (COALESCE(ot.pur_rate_cut, 0) * COALESCE(ot.pur_TotalWeight_AW, ot.pur_Weight_BW, 0))
          + COALESCE(ot.pur_Making_Charges, 0)
          + COALESCE(ot.pur_Stones_Price, 0)
        ) as total_purchase_value,
        COUNT(*) as total_products
      FROM opening_tags_entry ot
      WHERE ot.date <= ?
        AND ot.opentag_id NOT IN (
          SELECT rd.opentag_id
          FROM repair_details rd
          WHERE rd.transaction_status = 'Sales'
            AND rd.date <= ?
            AND rd.opentag_id IS NOT NULL
        )
    `;

    const closingStockResult = await new Promise((resolve, reject) => {
      db.query(
        closingStockQuery,
        [`${end_date} 23:59:59`, `${end_date} 23:59:59`],
        (err, results) => {
          if (err) reject(err);
          else resolve(results[0] || { total_purchase_value: 0, total_products: 0 });
        }
      );
    });

    let closingStock = roundToWholeNumber(parseFloat(closingStockResult.total_purchase_value) || 0);

    // ============================================================
    // 5. COST OF GOODS SOLD = Opening Stock + Purchases - Closing Stock
    // ============================================================
    const costOfGoodsSold = Math.max(0, openingStock + totalPurchases - closingStock);

    // ============================================================
    // 6. GROSS PROFIT = Sales Revenue - COGS
    // ============================================================
    const grossProfit = totalSalesRevenue - costOfGoodsSold;

    // ============================================================
    // 7. OPERATING EXPENSES (from ledger - Supplier Account credits)
    // ============================================================
    const expenseQuery = `
      SELECT 
        account_id,
        account_name,
        SUM(debit) as total_debit,
        SUM(credit) as total_credit,
        transaction_type,
        short_narrative
      FROM ledger 
      WHERE transaction_date BETWEEN ? AND ?
        AND (transaction_type = 'Purchase'
          OR account_name IN ('Purchase', 'CGST', 'SGST')
          OR account_name LIKE '%Supplier%')
      GROUP BY account_id, account_name, transaction_type, short_narrative
    `;

    const expenseResults = await new Promise((resolve, reject) => {
      db.query(expenseQuery, [start_date, end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    let totalOperatingExpenses = 0;
    const expenseDetails = [];

    expenseResults.forEach(row => {
      // Only include Supplier Account credits (total purchase value) to avoid double counting
      if (row.account_name.includes('Supplier')) {
        const creditAmount = parseFloat(row.total_credit) || 0;
        if (creditAmount > 0) {
          totalOperatingExpenses += creditAmount;
          expenseDetails.push({
            account_name: 'Purchase (Supplier)',
            amount: roundToWholeNumber(creditAmount),
            transaction_type: row.transaction_type,
            original_name: row.account_name
          });
        }
      }
    });

    // Fallback: If no supplier entries, use Purchase account debits
    if (expenseDetails.length === 0) {
      const directPurchaseQuery = `
        SELECT 
          account_name,
          SUM(debit) as total_debit,
          SUM(credit) as total_credit
        FROM ledger 
        WHERE transaction_date BETWEEN ? AND ?
          AND account_name = 'Purchase'
        GROUP BY account_name
      `;

      const directPurchaseResults = await new Promise((resolve, reject) => {
        db.query(directPurchaseQuery, [start_date, end_date], (err, results) => {
          if (err) reject(err);
          else resolve(results);
        });
      });

      directPurchaseResults.forEach(row => {
        const netAmount = (parseFloat(row.total_debit) || 0) - (parseFloat(row.total_credit) || 0);
        if (netAmount > 0) {
          totalOperatingExpenses += netAmount;
          expenseDetails.push({
            account_name: 'Purchase',
            amount: roundToWholeNumber(netAmount),
            transaction_type: 'Purchase',
            original_name: row.account_name
          });
        }
      });
    }

    // ============================================================
    // 8. NET PROFIT = Gross Profit - Operating Expenses
    // ============================================================
    const netProfit = grossProfit - totalOperatingExpenses;

    // Round everything
    totalSalesRevenue = roundToWholeNumber(totalSalesRevenue);
    totalOperatingExpenses = roundToWholeNumber(totalOperatingExpenses);

    // ============================================================
    // 9. RESPONSE
    // ============================================================
    res.status(200).json({
      success: true,
      period: { start_date, end_date },

      // Sales Revenue
      sales_revenue: totalSalesRevenue,
      income: {
        total: totalSalesRevenue,
        details: totalSalesRevenue > 0 ? [{
          account_name: 'Sales Revenue',
          amount: totalSalesRevenue
        }] : []
      },

      // Cost of Goods Sold breakdown
      cost_of_goods_sold: costOfGoodsSold,
      cogs_breakdown: {
        opening_stock: openingStock,
        opening_stock_count: openingStockResult.total_products || 0,
        purchases: totalPurchases,
        purchases_count: purchasesResult.total_products || 0,
        closing_stock: closingStock,
        closing_stock_count: closingStockResult.total_products || 0
      },

      // Gross Profit
      gross_profit: grossProfit,

      // Operating Expenses
      expenses: {
        total: totalOperatingExpenses,
        details: expenseDetails
      },

      // Net Profit
      net_profit: netProfit,
      profit_percentage: totalSalesRevenue > 0
        ? ((netProfit / totalSalesRevenue) * 100).toFixed(2)
        : 0
    });

  } catch (error) {
    console.error("Error generating Profit & Loss:", error);
    return res.status(500).json({
      error: "Database error while generating Profit & Loss",
      details: error.message
    });
  }
};



// Get Daily Profit & Loss with Opening and Closing Stock
const getDailyProfitAndLoss = async (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    if (!start_date || !end_date) {
      return res.status(400).json({
        error: "Start date and end date are required"
      });
    }

    // Get all product entries with their purchase and selling prices
    const productQuery = `
      SELECT 
        opentag_id,
        PCode_BarCode,
        product_id,
        tag_id,
        pur_Gross_Weight,
        pur_rate_cut,
        pur_Making_Charges,
        pur_Stones_Price,
        pur_TotalWeight_AW,
        Gross_Weight,
        rate,
        Making_Charges,
        Stones_Price,
        TotalWeight_AW,
        total_price,
        pcs,
        added_at,
        DATE(added_at) as entry_date
      FROM opening_tags_entry
      WHERE added_at BETWEEN ? AND ?
      ORDER BY added_at ASC
    `;

    const products = await new Promise((resolve, reject) => {
      db.query(productQuery, [start_date, end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    // Get sales data for the period
    const salesQuery = `
      SELECT 
        DATE(transaction_date) as sale_date,
        SUM(debit) as total_sales,
        COUNT(*) as sales_count
      FROM ledger
      WHERE transaction_type = 'Sales'
        AND transaction_date BETWEEN ? AND ?
      GROUP BY DATE(transaction_date)
    `;

    const salesData = await new Promise((resolve, reject) => {
      db.query(salesQuery, [start_date, end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    // Get purchase data for the period
    // const purchaseQuery = `
    //   SELECT 
    //     DATE(transaction_date) as purchase_date,
    //     SUM(debit) as total_purchases,
    //     COUNT(*) as purchase_count
    //   FROM ledger
    //   WHERE transaction_type = 'Purchase'
    //     AND transaction_date BETWEEN ? AND ?
    //   GROUP BY DATE(transaction_date)
    // `; 

        // ========== EXPENSES: From opening_tags_entry (Purchase values) ==========
    const purchaseQuery = `
      SELECT 
        opentag_id,
        PCode_BarCode,
        category,
        sub_category,
        design_master,
        Gross_Weight,
        pur_Gross_Weight,
        pur_Stones_Weight,
        pur_Weight_BW,
        pur_WastageWeight,
        pur_TotalWeight_AW,
        pur_rate_cut,
        pur_Making_Charges,
        pur_Stones_Price,
        pur_MC_Per_Gram,
        pur_Purity,
        pur_purityPercentage,
        rate,
        Making_Charges,
        Stones_Price,
        TotalWeight_AW,
        pcs,
        pieace_cost,
        date,
        account_name,
        invoice
      FROM opening_tags_entry
      WHERE date BETWEEN ? AND ?
      ORDER BY date ASC
    `;

    const purchaseResults = await new Promise((resolve, reject) => {
      db.query(purchaseQuery, [start_date, end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    const purchaseData = await new Promise((resolve, reject) => {
      db.query(purchaseQuery, [start_date, end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    // Calculate opening stock (products available before start_date)
    const openingStockQuery = `
      SELECT 
        COUNT(*) as total_products,
        SUM(Gross_Weight) as total_gross_weight,
        SUM(TotalWeight_AW) as total_net_weight,
        SUM(total_price) as total_value
      FROM opening_tags_entry
      WHERE added_at < ?
        AND Status = 'Available'
    `;

    const openingStock = await new Promise((resolve, reject) => {
      db.query(openingStockQuery, [start_date], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || { total_products: 0, total_gross_weight: 0, total_net_weight: 0, total_value: 0 });
      });
    });

    // Calculate closing stock (products available at end_date)
    const closingStockQuery = `
      SELECT 
        COUNT(*) as total_products,
        SUM(Gross_Weight) as total_gross_weight,
        SUM(TotalWeight_AW) as total_net_weight,
        SUM(total_price) as total_value
      FROM opening_tags_entry
      WHERE added_at <= ?
        AND Status = 'Available'
    `;

    const closingStock = await new Promise((resolve, reject) => {
      db.query(closingStockQuery, [end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || { total_products: 0, total_gross_weight: 0, total_net_weight: 0, total_value: 0 });
      });
    });

    // Calculate daily details
    const dailyDetails = [];
    let runningOpeningStock = openingStock.total_products;
    let runningOpeningValue = openingStock.total_value;

    // Create a map of sales and purchases by date
    const salesMap = {};
    salesData.forEach(sale => {
      salesMap[sale.sale_date] = {
        total_sales: sale.total_sales,
        sales_count: sale.sales_count
      };
    });

    const purchasesMap = {};
    purchaseData.forEach(purchase => {
      purchasesMap[purchase.purchase_date] = {
        total_purchases: purchase.total_purchases,
        purchase_count: purchase.purchase_count
      };
    });

    // Get all unique dates between start and end date
    const start = new Date(start_date);
    const end = new Date(end_date);
    const dates = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      dates.push(new Date(d));
    }

    // Calculate COGS for products sold
    // For each product sold, we need to know its cost
    const cogsQuery = `
      SELECT 
        l.account_id,
        l.account_name,
        l.debit as sale_amount,
        ot.pur_rate_cut,
        ot.pur_Gross_Weight,
        ot.pur_Making_Charges,
        ot.pur_Stones_Price,
        ot.pur_TotalWeight_AW,
        DATE(l.transaction_date) as sale_date
      FROM ledger l
      LEFT JOIN opening_tags_entry ot ON l.invoice_number = ot.PCode_BarCode
      WHERE l.transaction_type = 'Sales'
        AND l.transaction_date BETWEEN ? AND ?
    `;

    const cogsData = await new Promise((resolve, reject) => {
      db.query(cogsQuery, [start_date, end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    // Calculate daily profit/loss
    dates.forEach(date => {
      const dateStr = date.toISOString().split('T')[0];
      
      // Get products available on this day
      const dayProducts = products.filter(p => p.entry_date <= dateStr);
      
      // Get sales for this day
      const daySales = salesMap[dateStr] || { total_sales: 0, sales_count: 0 };
      
      // Get purchases for this day
      const dayPurchases = purchasesMap[dateStr] || { total_purchases: 0, purchase_count: 0 };
      
      // Calculate COGS for products sold on this day
      const dayCogs = cogsData.filter(c => c.sale_date === dateStr);
      let totalCogs = 0;
      dayCogs.forEach(sale => {
        // Calculate cost of product based on purchase price
        const cost = (sale.pur_rate_cut || 0) * (sale.pur_TotalWeight_AW || 0) + 
                    (sale.pur_Making_Charges || 0) + 
                    (sale.pur_Stones_Price || 0);
        totalCogs += cost;
      });

      // Calculate daily profit/loss
      const dailyRevenue = daySales.total_sales || 0;
      const dailyProfit = dailyRevenue - totalCogs;

      // Calculate closing stock for this day
      const dayClosingStock = dayProducts.length;
      const dayClosingValue = dayProducts.reduce((sum, p) => sum + (p.total_price || 0), 0);

      dailyDetails.push({
        date: dateStr,
        opening_stock: {
          products: runningOpeningStock,
          value: runningOpeningValue
        },
        purchases: {
          count: dayPurchases.purchase_count || 0,
          amount: dayPurchases.total_purchases || 0
        },
        sales: {
          count: daySales.sales_count || 0,
          amount: daySales.total_sales || 0
        },
        cogs: totalCogs,
        gross_profit: dailyProfit,
        closing_stock: {
          products: dayClosingStock,
          value: dayClosingValue
        }
      });

      // Update running opening stock for next day
      runningOpeningStock = dayClosingStock;
      runningOpeningValue = dayClosingValue;
    });

    // Calculate totals
    const totalSales = salesData.reduce((sum, s) => sum + s.total_sales, 0);
    const totalPurchases = purchaseData.reduce((sum, p) => sum + p.total_purchases, 0);
    const totalCogs = cogsData.reduce((sum, c) => {
      const cost = (c.pur_rate_cut || 0) * (c.pur_TotalWeight_AW || 0) + 
                   (c.pur_Making_Charges || 0) + 
                   (c.pur_Stones_Price || 0);
      return sum + cost;
    }, 0);
    const totalProfit = totalSales - totalCogs;

    res.status(200).json({
      success: true,
      period: { start_date, end_date },
      opening_stock: openingStock,
      closing_stock: closingStock,
      summary: {
        total_sales: totalSales,
        total_purchases: totalPurchases,
        total_cogs: totalCogs,
        total_profit: totalProfit,
        profit_percentage: totalSales > 0 ? ((totalProfit / totalSales) * 100).toFixed(2) : 0
      },
      daily_details: dailyDetails
    });

  } catch (error) {
    console.error("Error generating Daily Profit & Loss:", error);
    return res.status(500).json({
      error: "Database error while generating Daily Profit & Loss",
      details: error.message
    });
  }
};

// Get Balance Sheet
// Get Balance Sheet
const getBalanceSheet = async (req, res) => {
  try {
    const { as_on_date } = req.query;

    if (!as_on_date) {
      return res.status(400).json({
        error: "As on date is required"
      });
    }

    // ========== 1. Ledger balances up to as_on_date ==========
    const ledgerQuery = `
      SELECT 
        l.account_id,
        l.account_name,
        SUM(l.debit) as total_debit,
        SUM(l.credit) as total_credit
      FROM ledger l
      WHERE l.transaction_date <= ?
      GROUP BY l.account_id, l.account_name
    `;

    const ledgerResults = await new Promise((resolve, reject) => {
      db.query(ledgerQuery, [`${as_on_date} 23:59:59`], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    // ========== 2. Account groups ==========
    const accountQuery = `
      SELECT account_id, account_group, account_name 
      FROM account_details
    `;
    const accountDetails = await new Promise((resolve, reject) => {
      db.query(accountQuery, (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    const accountMap = {};
    accountDetails.forEach(acc => {
      accountMap[acc.account_id] = {
        group: (acc.account_group || 'UNKNOWN').toUpperCase(),
        name: acc.account_name
      };
    });

    // ========== 3. Get Cash / Bank account balance ==========
    const cashQuery = `
      SELECT 
        SUM(debit) as total_debit,
        SUM(credit) as total_credit
      FROM ledger
      WHERE account_name IN ('Cash', 'Bank')
        AND transaction_date <= ?
    `;
    const cashResult = await new Promise((resolve, reject) => {
      db.query(cashQuery, [`${as_on_date} 23:59:59`], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || { total_debit: 0, total_credit: 0 });
      });
    });
    const cashBalance = (parseFloat(cashResult.total_debit) || 0) - (parseFloat(cashResult.total_credit) || 0);

    // ========== 4. Calculate Debtors (Customers) and Creditors (Suppliers) ==========
    const assets = [];
    const liabilities = [];
    let totalAssets = 0;
    let totalLiabilities = 0;
    let totalEquity = 0;

    // Cash / Bank as an asset
    if (cashBalance !== 0) {
      assets.push({
        account_id: null,
        account_name: 'Cash / Bank',
        balance: cashBalance,
        type: 'Asset'
      });
      totalAssets += cashBalance;
    }

    ledgerResults.forEach(row => {
      const accountInfo = accountMap[row.account_id] || { group: 'UNKNOWN', name: row.account_name };
      const group = accountInfo.group;
      const debit = parseFloat(row.total_debit) || 0;
      const credit = parseFloat(row.total_credit) || 0;
      const balance = debit - credit;
      const absBalance = Math.abs(balance);

      // Skip Cash/Bank (already handled) and skip zero balances
      if (row.account_name === 'Cash' || row.account_name === 'Bank') return;
      if (absBalance === 0) return;

      // -------- Customers = Debtors (asset if debit balance) --------
      if (group === 'CUSTOMERS' || row.account_name.includes('Customer')) {
        if (balance > 0) {
          assets.push({
            account_id: row.account_id,
            account_name: row.account_name,
            balance: absBalance,
            type: 'Asset'
          });
          totalAssets += absBalance;
        } else {
          // Customer has advance → liability
          liabilities.push({
            account_id: row.account_id,
            account_name: `${row.account_name} (Advance)`,
            balance: absBalance,
            type: 'Liability'
          });
          totalLiabilities += absBalance;
        }
        return;
      }

      // -------- Suppliers = Creditors (liability if credit balance) --------
      if (group === 'SUPPLIERS' || row.account_name.includes('Supplier')) {
        if (balance < 0) {
          liabilities.push({
            account_id: row.account_id,
            account_name: row.account_name,
            balance: absBalance,
            type: 'Liability'
          });
          totalLiabilities += absBalance;
        } else {
          // Supplier has debit → advance asset
          assets.push({
            account_id: row.account_id,
            account_name: `${row.account_name} (Advance)`,
            balance: absBalance,
            type: 'Asset'
          });
          totalAssets += absBalance;
        }
        return;
      }

      // -------- Purchase account (debit = expense → reduces profit) --------
      if (row.account_name === 'Purchase') {
        // Don't show as a separate line; it's part of P&L. Skip.
        return;
      }

      // -------- GST accounts --------
      if (row.account_name === 'CGST' || row.account_name === 'SGST') {
        // Net GST position
        if (balance < 0) {
          // Credit → GST payable (liability)
          liabilities.push({
            account_id: row.account_id,
            account_name: row.account_name,
            balance: absBalance,
            type: 'Liability'
          });
          totalLiabilities += absBalance;
        } else {
          // Debit → Input credit (asset)
          assets.push({
            account_id: row.account_id,
            account_name: `${row.account_name} (Input Credit)`,
            balance: absBalance,
            type: 'Asset'
          });
          totalAssets += absBalance;
        }
        return;
      }

      // -------- Sales account — handled in P&L, skip --------
      if (row.account_name === 'Sales') return;

      // -------- Explicit ASSET group --------
      if (group === 'ASSET' || group === 'ASSETS') {
        assets.push({
          account_id: row.account_id,
          account_name: row.account_name,
          balance: absBalance,
          type: 'Asset'
        });
        totalAssets += absBalance;
        return;
      }

      // -------- Explicit LIABILITY group --------
      if (group === 'LIABILITY' || group === 'LIABILITIES') {
        liabilities.push({
          account_id: row.account_id,
          account_name: row.account_name,
          balance: absBalance,
          type: 'Liability'
        });
        totalLiabilities += absBalance;
        return;
      }

      // -------- Equity / Capital --------
      if (group === 'EQUITY' || group === 'CAPITAL') {
        totalEquity += absBalance;
        return;
      }

      // -------- Fallback: treat by sign --------
      if (balance > 0) {
        assets.push({
          account_id: row.account_id,
          account_name: row.account_name,
          balance: absBalance,
          type: 'Asset'
        });
        totalAssets += absBalance;
      } else {
        liabilities.push({
          account_id: row.account_id,
          account_name: row.account_name,
          balance: absBalance,
          type: 'Liability'
        });
        totalLiabilities += absBalance;
      }
    });

    // ========== 5. Closing Stock from opening_tags_entry ==========
    const stockQuery = `
      SELECT 
        COUNT(*) as total_products,
        SUM(Gross_Weight) as total_gross_weight,
        SUM(TotalWeight_AW) as total_net_weight,
        SUM(total_price) as total_value
      FROM opening_tags_entry
      WHERE Status = 'Available'
        AND date <= ?
    `;
    const stockResult = await new Promise((resolve, reject) => {
      db.query(stockQuery, [`${as_on_date} 23:59:59`], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || { total_products: 0, total_value: 0 });
      });
    });

    // Stock value from purchase side of tags
    const stockValueQuery = `
      SELECT 
        SUM(
          (COALESCE(pur_rate_cut, 0) * COALESCE(pur_TotalWeight_AW, pur_Weight_BW, 0))
          + COALESCE(pur_Making_Charges, 0)
          + COALESCE(pur_Stones_Price, 0)
        ) as total_purchase_value
      FROM opening_tags_entry
      WHERE Status = 'Available'
        AND date <= ?
    `;
    const stockValueResult = await new Promise((resolve, reject) => {
      db.query(stockValueQuery, [`${as_on_date} 23:59:59`], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || { total_purchase_value: 0 });
      });
    });

    const closingStock = roundToWholeNumber(
      parseFloat(stockValueResult.total_purchase_value) ||
      parseFloat(stockResult.total_value) ||
      0
    );

    if (closingStock > 0) {
      assets.push({
        account_id: null,
        account_name: 'Closing Stock',
        balance: closingStock,
        type: 'Asset'
      });
      totalAssets += closingStock;
    }

    // ========== 6. Net Profit for the period (Income − Tag Entry Purchase Value) ==========
    const incomeQuery = `
      SELECT 
        SUM(credit) - SUM(debit) as net_income
      FROM ledger
      WHERE transaction_date <= ?
        AND (transaction_type = 'Sales'
          OR account_name IN ('Sales', 'Other Income'))
    `;
    const incomeResult = await new Promise((resolve, reject) => {
      db.query(incomeQuery, [`${as_on_date} 23:59:59`], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || { net_income: 0 });
      });
    });

    const tagPurchaseQuery = `
      SELECT 
        SUM(
          (COALESCE(pur_rate_cut, 0) * COALESCE(pur_TotalWeight_AW, pur_Weight_BW, 0))
          + COALESCE(pur_Making_Charges, 0)
          + COALESCE(pur_Stones_Price, 0)
        ) as total_purchase_value
      FROM opening_tags_entry
      WHERE date <= ?
    `;
    const tagPurchaseResult = await new Promise((resolve, reject) => {
      db.query(tagPurchaseQuery, [`${as_on_date} 23:59:59`], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || { total_purchase_value: 0 });
      });
    });

    const totalIncome = roundToWholeNumber(parseFloat(incomeResult.net_income) || 0);
    const totalTagPurchase = roundToWholeNumber(parseFloat(tagPurchaseResult.total_purchase_value) || 0);
    const netProfit = totalIncome - totalTagPurchase;

    // ========== 7. Total Liabilities + Equity ==========
    const totalEquityWithProfit = totalEquity + netProfit;
    const totalLiabilitiesAndEquity = totalLiabilities + totalEquityWithProfit;

    // ========== 8. Verification ==========
    const difference = totalAssets - totalLiabilitiesAndEquity;

    // Round everything for display
    assets.forEach(a => { a.balance = roundToWholeNumber(a.balance); });
    liabilities.forEach(l => { l.balance = roundToWholeNumber(l.balance); });

    res.status(200).json({
      success: true,
      as_on_date: as_on_date,
      assets: {
        total: roundToWholeNumber(totalAssets),
        details: assets
      },
      liabilities: {
        total: roundToWholeNumber(totalLiabilities),
        details: liabilities
      },
      equity: {
        total: roundToWholeNumber(totalEquity),
        net_profit: roundToWholeNumber(netProfit),
        total_equity: roundToWholeNumber(totalEquityWithProfit)
      },
      verification: {
        total_assets: roundToWholeNumber(totalAssets),
        total_liabilities_equity: roundToWholeNumber(totalLiabilitiesAndEquity),
        difference: roundToWholeNumber(difference),
        is_balanced: Math.abs(difference) < 1
      }
    });

  } catch (error) {
    console.error("Error generating Balance Sheet:", error);
    return res.status(500).json({
      error: "Database error while generating Balance Sheet",
      details: error.message
    });
  }
};

// Get Trial Balance
const getTrialBalance = async (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    if (!start_date || !end_date) {
      return res.status(400).json({
        error: "Start date and end date are required"
      });
    }

    const query = `
      SELECT 
        account_id,
        account_name,
        SUM(debit) as total_debit,
        SUM(credit) as total_credit,
        COUNT(*) as transaction_count
      FROM ledger 
      WHERE transaction_date BETWEEN ? AND ?
      GROUP BY account_id, account_name
      ORDER BY account_name
    `;

    const results = await new Promise((resolve, reject) => {
      db.query(query, [start_date, end_date], (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    let totalDebit = 0;
    let totalCredit = 0;

    const accounts = results.map(row => {
      totalDebit += row.total_debit;
      totalCredit += row.total_credit;
      return {
        account_id: row.account_id,
        account_name: row.account_name,
        debit: row.total_debit,
        credit: row.total_credit,
        balance: row.total_debit - row.total_credit,
        transaction_count: row.transaction_count
      };
    });

    res.status(200).json({
      success: true,
      period: { start_date, end_date },
      accounts: accounts,
      totals: {
        total_debit: totalDebit,
        total_credit: totalCredit,
        difference: totalDebit - totalCredit,
        is_balanced: totalDebit === totalCredit
      }
    });

  } catch (error) {
    console.error("Error generating Trial Balance:", error);
    return res.status(500).json({
      error: "Database error while generating Trial Balance",
      details: error.message
    });
  }
};

// Get account groups summary
const getAccountGroups = async (req, res) => {
  try {
    const query = `
      SELECT DISTINCT account_group 
      FROM account_details 
      WHERE account_group IS NOT NULL
      ORDER BY account_group
    `;

    const results = await new Promise((resolve, reject) => {
      db.query(query, (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    });

    res.status(200).json({
      success: true,
      groups: results.map(row => row.account_group)
    });

  } catch (error) {
    console.error("Error fetching account groups:", error);
    return res.status(500).json({
      error: "Database error while fetching account groups",
      details: error.message
    });
  }
};

module.exports = {
  getAllLedgerEntries,
  getLedgerEntryById,
  getLedgerEntriesByAccountId,
  getLedgerEntriesByInvoiceNumber,
  createSalesLedgerEntries,
  createLedgerEntry,
  createPurchaseLedgerEntries,
  createPaymentLedgerEntries,
  createReceiptLedgerEntries,
  updateLedgerEntry,
  deleteLedgerEntry,
  deleteLedgerEntriesByInvoiceNumber,
  getLedgerEntriesByType,
  getLedgerEntriesByDateRange,
  getLedgerEntriesByDateRangeAndAccount,
  getLedgerSummaryByAccountId,
  getCustomerLedgerWithBalance,
  getProfitAndLoss,
  getBalanceSheet,
  getTrialBalance,
  getAccountGroups,
  getDailyProfitAndLoss
};