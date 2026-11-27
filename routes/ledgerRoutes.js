const express = require('express');
const router = express.Router();
const ledgerController = require('./../controllers/ledgerController');

// ============================================
// GET ROUTES - SPECIFIC FIRST, GENERIC LAST
// ============================================

// 1. FINANCIAL REPORTS (MOST SPECIFIC)
router.get('/ledger/profit-loss', ledgerController.getProfitAndLoss);
router.get('/ledger/balance-sheet', ledgerController.getBalanceSheet);
router.get('/ledger/trial-balance', ledgerController.getTrialBalance);
router.get('/ledger/account-groups', ledgerController.getAccountGroups);

// 2. ACCOUNT-BASED ROUTES (WITH PARAMETERS)
router.get('/ledger/account/:account_id', ledgerController.getLedgerEntriesByAccountId);
router.get('/ledger/summary/:account_id', ledgerController.getLedgerSummaryByAccountId);
router.get('/ledger/customer/:customer_id/balance', ledgerController.getCustomerLedgerWithBalance);

// 3. INVOICE-BASED ROUTES
router.get('/ledger/invoice/:invoice_number', ledgerController.getLedgerEntriesByInvoiceNumber);

// 4. TYPE-BASED ROUTES
router.get('/ledger/type/:transaction_type', ledgerController.getLedgerEntriesByType);

// 5. DATE RANGE ROUTES (WITH QUERY PARAMETERS)
router.get('/ledger/date-range', ledgerController.getLedgerEntriesByDateRange);
router.get('/ledger/date-range/account', ledgerController.getLedgerEntriesByDateRangeAndAccount);

// 6. GENERIC ROUTES - MUST COME LAST
router.get('/ledger/:id', ledgerController.getLedgerEntryById);
router.get('/ledger', ledgerController.getAllLedgerEntries);

// ============================================
// POST ROUTES
// ============================================
router.post('/ledger/sales', ledgerController.createSalesLedgerEntries);
router.post('/ledger/purchase', ledgerController.createPurchaseLedgerEntries);
router.post('/ledger/payment', ledgerController.createPaymentLedgerEntries);
router.post('/ledger/receipt', ledgerController.createReceiptLedgerEntries);
router.post('/ledger', ledgerController.createLedgerEntry);

// ============================================
// PUT ROUTE
// ============================================
router.put('/ledger/:id', ledgerController.updateLedgerEntry);

// ============================================
// DELETE ROUTES
// ============================================
router.delete('/ledger/invoice/:invoice_number', ledgerController.deleteLedgerEntriesByInvoiceNumber);
router.delete('/ledger/:id', ledgerController.deleteLedgerEntry); 

// Add this route alongside your existing routes
// router.get('/ledger/daily-profit-loss', ledgerController.getDailyProfitAndLoss); 

// Add this route alongside your existing routes
router.get('/ledger/daily-profit-loss', ledgerController.getDailyProfitAndLoss);

module.exports = router;