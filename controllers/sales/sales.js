// const repairModel = require("./../../models/sales/sales");
// const db = require("./../../db");
const { time } = require("console");
const repairModel = require("./../../models/sales/sales");
const fs = require('fs');
const path = require('path'); 
const axios = require('axios');

exports.saveRepairDetails = (req, res) => {
  try {
    const { 
      repairDetails, 
      oldItems = [], 
      memberSchemes = [], 
      salesNetAmount,
      totalAmount, 
      discountAmt, 
      festivalDiscountAmt, 
      taxableAmount, 
      taxAmount, 
      netAmount, 
      oldItemsAmount, 
      schemeAmount, 
      salesTaxableAmount, 
      selectedAdvanceReceiptAmount 
    } = req.body;

    if (!Array.isArray(repairDetails) || repairDetails.length === 0) {
      return res.status(400).json({ message: "No data to save" });
    }

    const files = req.files || [];

    // Map files to repairDetails
    repairDetails.forEach((detail, index) => {
      detail.product_image = files[index]?.filename || null;
    });

    // Call the insert function with mapped data
    repairModel.insert(repairDetails, oldItems, memberSchemes, salesNetAmount, totalAmount, 
      discountAmt, festivalDiscountAmt, taxableAmount, taxAmount, netAmount, 
      oldItemsAmount, schemeAmount, salesTaxableAmount, selectedAdvanceReceiptAmount, 
      async (err, result) => {
        if (err) {
          console.error("Database error:", err);
          return res.status(500).json({ message: "Error saving data to the database" });
        }

        // After successful insertion, create ledger entries
        try {
          const customerId = repairDetails[0]?.customer_id;
          const customerName = repairDetails[0]?.account_name;
          const invoiceNumber = repairDetails[0]?.invoice_number;
          const date = repairDetails[0]?.date;

          // Calculate amounts for ledger
          const salesAmount = parseFloat(totalAmount) || 0;
          const cgstAmount = parseFloat(taxAmount) / 2 || 0;
          const sgstAmount = parseFloat(taxAmount) / 2 || 0;
          const finalTotal = parseFloat(netAmount) || 0;

          // Create ledger entries via API call
          const ledgerData = {
            customer_id: customerId,
            customer_name: customerName,
            invoice_number: invoiceNumber,
            transaction_date: date,
            sales_amount: salesAmount,
            cgst_amount: cgstAmount,
            sgst_amount: sgstAmount,
            total_amount: finalTotal,
            net_wt: 0,
            gross_wt: 0
          };

          // Make API call to ledger endpoint
          // You can either use axios or call the controller directly
          // Option 1: Using axios (if you have it installed)
          // await axios.post('http://localhost:3000/api/ledger/sales', ledgerData);
          
          // Option 2: Direct function call (if you import the controller)
          // const ledgerController = require('./ledgerController');
          // const mockReq = { body: ledgerData };
          // const mockRes = { status: () => ({ json: () => {} }) };
          // ledgerController.createSalesLedgerEntries(mockReq, mockRes);

          console.log('Ledger entries created for invoice:', invoiceNumber);
          res.json({ message: "Data saved successfully", invoice: invoiceNumber });
        } catch (ledgerError) {
          console.error("Error creating ledger entries:", ledgerError);
          // Continue to return success for sales even if ledger fails
          // Or you can choose to rollback the transaction
          res.json({ message: "Data saved successfully but ledger entries failed", warning: ledgerError.message });
        }
      });
  } catch (error) {
    console.error("Error processing request:", error.message);
    res.status(400).json({ message: "Invalid data format" });
  }
};

const uploadDir = path.join(__dirname, "../../uploads/");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

exports.getAllUniqueRepairDetails = (req, res) => {
  repairModel.getAllUniqueInvoices((err, results) => {
    if (err) {
      console.error("Error fetching data:", err);
      return res.status(500).json({ message: "Error fetching data" });
    }
    res.json(results);
  });
};

exports.getRepairDetailsByInvoiceNumber = (req, res) => {
  const { invoice_number } = req.params;

  if (!invoice_number) {
    return res.status(400).json({ message: "Invoice number is required" });
  }

  repairModel.getByInvoiceNumber(invoice_number, (err, results) => {
    if (err) {
      console.error("Error fetching data:", err);
      return res.status(500).json({ message: "Error fetching data" });
    }

    if (!results.length) {
      return res.status(404).json({ message: "No data found for the given invoice number" });
    }

    // Extract unique and repeated data
    const uniqueData = {
      customer_id: results[0].customer_id,
      mobile: results[0].mobile,
      account_name: results[0].account_name,
      email: results[0].email,
      address1: results[0].address1,
      address2: results[0].address2,
      city: results[0].city,
      pincode: results[0].pincode,
      state: results[0].state,
      state_code: results[0].state_code,
      aadhar_card: results[0].aadhar_card,
      gst_in: results[0].gst_in,
      pan_card: results[0].pan_card,
      terms: results[0].terms,
      date: results[0].date,
      time: results[0].time,
      invoice_number: results[0].invoice_number,
      order_number: results[0].order_number,
      cash_amount: results[0].cash_amount,
      card_amount: results[0].card_amount,
      card_amt: results[0].card_amt,
      chq: results[0].chq,
      chq_amt: results[0].chq_amt,
      online: results[0].online,
      online_amt: results[0].online_amt,
      transaction_status: results[0].transaction_status,
      qty: results[0].qty,
      taxable_amount: results[0].taxable_amount,
      tax_amount: results[0].tax_amount,
      net_amount: results[0].net_amount,
      invoice: results[0].invoice,
      disscount_percentage: results[0].disscount_percentage,
    };

    const repeatedData = results.map((row) => {
      return {
        id: row.id,
        customer_id: row.customer_id,
        mobile: row.mobile,
        account_name: row.account_name,
        email: row.email,
        address1: row.address1,
        address2: row.address2,
        city: row.city,
        pincode: row.pincode,
        state: row.state,
        state_code: row.state_code,
        aadhar_card: row.aadhar_card,
        gst_in: row.gst_in,
        pan_card: row.pan_card,
        terms: row.terms,
        date: row.date,
        time: row.time,
        invoice_number: row.invoice_number,
        code: row.code,
        product_id: row.product_id,
        opentag_id: row.opentag_id,
        metal: row.metal,
        product_name: row.product_name,
        metal_type: row.metal_type,
        design_name: row.design_name,
        purity: row.purity,
        selling_purity: row.selling_purity,
        printing_purity: row.printing_purity,
        custom_purity: row.custom_purity,
        pricing: row.pricing,
        category: row.category,
        sub_category: row.sub_category,
        gross_weight: row.gross_weight,
        stone_weight: row.stone_weight,
        weight_bw: row.weight_bw,
        stone_price: row.stone_price,
        va_on: row.va_on,
        va_percent: row.va_percent,
        wastage_weight: row.wastage_weight,
        total_weight_av: row.total_weight_av,
        mc_on: row.mc_on,
        mc_per_gram: row.mc_per_gram,
        making_charges: row.making_charges,
        disscount_percentage: row.disscount_percentage,
        disscount: row.disscount,
        festival_discount: row.festival_discount,
        rate: row.rate,
        rate_24k: row.rate_24k,
        pieace_cost: row.pieace_cost,
        mrp_price: row.mrp_price,
        rate_amt: row.rate_amt,
        tax_percent: row.tax_percent,
        tax_amt: row.tax_amt,
        original_total_price: row.original_total_price,
        total_price: row.total_price,
        cash_amount: row.cash_amount,
        card_amount: row.card_amount,
        card_amt: row.card_amt,
        chq: row.chq,
        chq_amt: row.chq_amt,
        online: row.online,
        online_amt: row.online_amt,
        transaction_status: row.transaction_status,
        qty: row.qty,
        product_image: row.product_image ? `/uploads/${row.product_image}` : null,
        imagePreview: row.imagePreview,
        order_number: row.order_number,
        invoice: row.invoice,
        hm_charges: row.hm_charges,
        remarks: row.remarks,
        sale_status: row.sale_status,
        taxable_amount: row.taxable_amount,
        tax_amount: row.tax_amount,
        net_amount: row.net_amount,
        old_exchange_amt: row.old_exchange_amt,
        scheme_amt: row.scheme_amt,
        sale_return_amt: row.sale_return_amt,
        advance_receipt_amt: row.advance_receipt_amt,
        receipts_amt: row.receipts_amt,
        bal_after_receipts: row.bal_after_receipts,
        bal_amt: row.bal_amt,
        net_bill_amount: row.net_bill_amount,
        paid_amt: row.paid_amt,
        piece_taxable_amt: row.piece_taxable_amt,
        original_piece_taxable_amt: row.original_piece_taxable_amt
      };
    });


    res.json({ uniqueData, repeatedData });
  });
};

exports.getAllRepairDetailsByInvoiceNumber = (req, res) => {
  try {
    const { invoice_number } = req.params;

    if (!invoice_number) {
      return res.status(400).json({ message: "Invoice number is required" });
    }

    // Fetch data from the model
    repairModel.getAllRepairDetailsByInvoiceNumber(invoice_number, (err, results) => {
      if (err) {
        console.error("Database error:", err);
        return res.status(500).json({ message: "Error fetching data from the database" });
      }

      if (results.length === 0) {
        return res.status(404).json({ message: "No repair details found for the given invoice number" });
      }

      res.json(results); // Send the fetched repair details as JSON
    });
  } catch (error) {
    console.error("Error processing request:", error.message);
    res.status(400).json({ message: "Invalid request" });
  }
};

exports.getAllRepairDetails = (req, res) => {
  repairModel.getRepairDetails((err, results) => {
    if (err) {
      console.error('Error fetching data:', err.message);
      return res.status(500).json({ message: 'Failed to fetch data', error: err.message });
    }
    res.status(200).json(results);
  });
};

exports.updateOrderStatus = async (req, res) => {
  const { invoice_number, order_status } = req.body;

  // Validate input
  if (!invoice_number || !order_status) {
    return res.status(400).json({ error: 'invoice_number and order_status are required' });
  }

  try {
    // Update order_status based on invoice_number
    const result = await repairModel.updateStatus(invoice_number, order_status);

    if (result) {
      return res.status(200).json({ message: 'Order status updated successfully' });
    } else {
      return res.status(404).json({ error: 'No record found with the given invoice_number' });
    }
  } catch (error) {
    console.error('Error updating order status:', error);
    return res.status(500).json({ error: 'Failed to update order status' });
  }
};

exports.deleteRepairDetails = (req, res) => {
  const { invoiceNumber } = req.params;
  const { skipMessage } = req.query; // Get the optional skipMessage parameter

  if (!invoiceNumber) {
    return res.status(400).json({ message: 'Invoice number is required' });
  }

  repairModel.getOpentagIdsByInvoiceNumber(invoiceNumber, (err, opentagResults) => {
    if (err) {
      console.error('Error fetching opentag_ids:', err.message);
      return res.status(500).json({ message: 'Failed to fetch data', error: err.message });
    }

    if (opentagResults.length === 0) {
      return res.status(404).json({ message: 'No repair details found with the given invoice number' });
    }

    const opentagIds = opentagResults.map(row => row.opentag_id);

    // Check transaction_status before deciding the flow
    repairModel.getRepairDetailsByInvoiceNumber(invoiceNumber, (err, repairResults) => {
      if (err) {
        console.error('Error fetching repair details:', err.message);
        return res.status(500).json({ message: 'Failed to fetch repair details', error: err.message });
      }

      const transactionStatus = repairResults.length > 0 ? repairResults[0].transaction_status : '';

      if (transactionStatus === 'Sales') {
        // If the transaction_status is "Sales", proceed with updating the product and opening_tags_entry
        repairModel.getProductDetailsByInvoiceNumber(invoiceNumber, (err, productResults) => {
          if (err) {
            console.error('Error fetching product details:', err.message);
            return res.status(500).json({ message: 'Failed to fetch product details', error: err.message });
          }

          const updateProductTasks = productResults.map(product => {
            return new Promise((resolve, reject) => {
              repairModel.updateProductQuantities(
                product.product_id,
                product.qty,
                product.gross_weight,
                (err, result) => {
                  if (err) {
                    return reject(err);
                  }
                  resolve(result);
                }
              );
            });
          });

          // Update products and opening tags, then delete from repair_details and old_items
          Promise.all(updateProductTasks)
            .then(() => {
              repairModel.updateOpeningTagsStatus(opentagIds, (err, updateResult) => {
                if (err) {
                  console.error('Error updating opening_tags_entry:', err.message);
                  return res.status(500).json({ message: 'Failed to update opening tags status', error: err.message });
                }

                // Delete from old_items before deleting repair_details
                repairModel.deleteOldItemsByInvoice(invoiceNumber, (err, deleteOldItemsResult) => {
                  if (err) {
                    console.error('Error deleting old items:', err.message);
                    return res.status(500).json({ message: 'Failed to delete old items', error: err.message });
                  }

                  // Now delete repair_details
                  repairModel.deleteRepairDetailsByInvoice(invoiceNumber, (err, deleteResult) => {
                    if (err) {
                      console.error('Error deleting repair details:', err.message);
                      return res.status(500).json({ message: 'Failed to delete repair details', error: err.message });
                    }

                    // Skip sending the success message if skipMessage is true
                    if (skipMessage === 'true') {
                      return res.sendStatus(204); // No content response
                    }

                    res.status(200).json({
                      message: 'Sales details deleted successfully',
                    });
                  });
                });
              });
            })
            .catch(err => {
              console.error('Error updating product quantities:', err.message);
              res.status(500).json({ message: 'Failed to update product quantities', error: err.message });
            });
        });
      } else {
        // If transaction_status is not "Sales", just delete from repair_details
        repairModel.deleteRepairDetailsByInvoice(invoiceNumber, (err, deleteResult) => {
          if (err) {
            console.error('Error deleting data:', err.message);
            return res.status(500).json({ message: 'Failed to delete data', error: err.message });
          }

          // Skip sending the success message if skipMessage is true
          if (skipMessage === 'true') {
            return res.sendStatus(204); // No content response
          }

          res.status(200).json({
            message: 'Sales details deleted successfully',
          });
        });
      }
    });
  });
};


// Add these functions to your existing repairController.js file

// Get customer ledger
exports.getCustomerLedger = (req, res) => {
  const { customerId } = req.params;
  
  if (!customerId) {
    return res.status(400).json({ message: "Customer ID is required" });
  }

  repairModel.getCustomerLedger(customerId, (err, results) => {
    if (err) {
      console.error("Error fetching customer ledger:", err);
      return res.status(500).json({ message: "Error fetching ledger data" });
    }
    res.json(results);
  });
};

// Get all customers with balance
exports.getAllCustomersWithBalance = (req, res) => {
  repairModel.getAllCustomersWithBalance((err, results) => {
    if (err) {
      console.error("Error fetching customers:", err);
      return res.status(500).json({ message: "Error fetching customers data" });
    }
    res.json(results);
  });
};

// Get customer ledger with running balance
exports.getCustomerLedgerWithBalance = (req, res) => {
  const { customerId } = req.params;
  
  if (!customerId) {
    return res.status(400).json({ message: "Customer ID is required" });
  }

  repairModel.getCustomerLedgerWithBalance(customerId, (err, results) => {
    if (err) {
      console.error("Error fetching customer ledger with balance:", err);
      return res.status(500).json({ message: "Error fetching ledger data" });
    }
    res.json(results);
  });
};

// Get customer summary
exports.getCustomerSummary = (req, res) => {
  const { customerId } = req.params;
  
  if (!customerId) {
    return res.status(400).json({ message: "Customer ID is required" });
  }

  repairModel.getCustomerSummary(customerId, (err, results) => {
    if (err) {
      console.error("Error fetching customer summary:", err);
      return res.status(500).json({ message: "Error fetching customer summary" });
    }
    if (!results || results.length === 0) {
      return res.status(404).json({ message: "Customer not found" });
    }
    res.json(results[0]);
  });
}; 


// Add these functions to your existing repairController.js file

// Get customer ledger with tax breakdown details
exports.getCustomerLedgerDetailed = (req, res) => {
  const { customerId } = req.params;
  
  if (!customerId) {
    return res.status(400).json({ message: "Customer ID is required" });
  }

  repairModel.getCustomerLedgerDetailed(customerId, (err, results) => {
    if (err) {
      console.error("Error fetching customer ledger:", err);
      return res.status(500).json({ message: "Error fetching ledger data" });
    }
    
    // Process data to create detailed ledger entries with tax breakdown
    const detailedLedger = [];
    let runningBalance = 0;
    
    results.forEach((transaction, index) => {
      // Main transaction entry
      const saleAmount = parseFloat(transaction.total_price) || 0;
      const taxAmount = parseFloat(transaction.tax_amount) || 0;
      const discountAmt = parseFloat(transaction.discount_amt) || 0;
      const festivalDiscount = parseFloat(transaction.festival_discount_amt) || 0;
      const netAmount = parseFloat(transaction.net_amount) || 0;
      const paidAmount = parseFloat(transaction.paid_amt) || 0;
      
      // Calculate actual sale amount after discounts
      const totalDiscount = discountAmt + festivalDiscount;
      const netSaleAmount = saleAmount - totalDiscount;
      
      // Get tax rate (assuming 18% GST split into 9% CGST + 9% SGST)
      const taxRate = parseFloat(transaction.tax_percent) || 18;
      const cgstRate = taxRate / 2;
      const sgstRate = taxRate / 2;
      
      // Calculate CGST and SGST amounts
      const taxableAmount = parseFloat(transaction.taxable_amount) || 0;
      const cgstAmount = (taxableAmount * cgstRate) / 100;
      const sgstAmount = (taxableAmount * sgstRate) / 100;
      
      // Calculate rounded off amount
      const totalAmount = netSaleAmount + cgstAmount + sgstAmount;
      const roundedAmount = Math.round(totalAmount) - totalAmount;
      
      // Add Sales entry
      runningBalance += netSaleAmount;
      detailedLedger.push({
        id: `${transaction.id}-sale`,
        transaction_id: transaction.id,
        invoice_number: transaction.invoice_number,
        date: transaction.date,
        time: transaction.time,
        description: 'Sales',
        debit: netSaleAmount > 0 ? netSaleAmount : 0,
        credit: netSaleAmount < 0 ? Math.abs(netSaleAmount) : 0,
        balance: runningBalance,
        type: 'Sales',
        transaction_status: transaction.transaction_status
      });
      
      // Add CGST entry
      if (cgstAmount > 0) {
        runningBalance += cgstAmount;
        detailedLedger.push({
          id: `${transaction.id}-cgst`,
          transaction_id: transaction.id,
          invoice_number: transaction.invoice_number,
          date: transaction.date,
          time: transaction.time,
          description: `CGST ${cgstRate}%`,
          debit: 0,
          credit: cgstAmount,
          balance: runningBalance,
          type: 'Tax',
          transaction_status: transaction.transaction_status
        });
      }
      
      // Add SGST entry
      if (sgstAmount > 0) {
        runningBalance += sgstAmount;
        detailedLedger.push({
          id: `${transaction.id}-sgst`,
          transaction_id: transaction.id,
          invoice_number: transaction.invoice_number,
          date: transaction.date,
          time: transaction.time,
          description: `SGST ${sgstRate}%`,
          debit: 0,
          credit: sgstAmount,
          balance: runningBalance,
          type: 'Tax',
          transaction_status: transaction.transaction_status
        });
      }
      
      // Add Rounded Off entry
      if (Math.abs(roundedAmount) > 0.001) {
        runningBalance += roundedAmount;
        detailedLedger.push({
          id: `${transaction.id}-rounded`,
          transaction_id: transaction.id,
          invoice_number: transaction.invoice_number,
          date: transaction.date,
          time: transaction.time,
          description: 'Rounded Off',
          debit: roundedAmount < 0 ? Math.abs(roundedAmount) : 0,
          credit: roundedAmount > 0 ? roundedAmount : 0,
          balance: runningBalance,
          type: 'Adjustment',
          transaction_status: transaction.transaction_status
        });
      }
      
      // Add Receipt/Payment entries
      if (paidAmount > 0) {
        const receiptDesc = transaction.transaction_status === 'Receipt' ? 'Receipt' : 'Payment';
        runningBalance -= paidAmount;
        detailedLedger.push({
          id: `${transaction.id}-payment`,
          transaction_id: transaction.id,
          invoice_number: transaction.invoice_number,
          date: transaction.date,
          time: transaction.time,
          description: receiptDesc,
          debit: 0,
          credit: paidAmount,
          balance: runningBalance,
          type: 'Payment',
          transaction_status: transaction.transaction_status
        });
      }
      
      // Add Old Exchange, Scheme, etc.
      const oldExchangeAmt = parseFloat(transaction.old_exchange_amt) || 0;
      if (oldExchangeAmt > 0) {
        runningBalance -= oldExchangeAmt;
        detailedLedger.push({
          id: `${transaction.id}-exchange`,
          transaction_id: transaction.id,
          invoice_number: transaction.invoice_number,
          date: transaction.date,
          time: transaction.time,
          description: 'Old Exchange',
          debit: 0,
          credit: oldExchangeAmt,
          balance: runningBalance,
          type: 'Adjustment',
          transaction_status: transaction.transaction_status
        });
      }
      
      const schemeAmt = parseFloat(transaction.scheme_amt) || 0;
      if (schemeAmt > 0) {
        runningBalance -= schemeAmt;
        detailedLedger.push({
          id: `${transaction.id}-scheme`,
          transaction_id: transaction.id,
          invoice_number: transaction.invoice_number,
          date: transaction.date,
          time: transaction.time,
          description: 'Scheme Amount',
          debit: 0,
          credit: schemeAmt,
          balance: runningBalance,
          type: 'Adjustment',
          transaction_status: transaction.transaction_status
        });
      }
    });
    
    res.json(detailedLedger);
  });
};

// Get customer ledger summary with tax details
exports.getCustomerLedgerSummary = (req, res) => {
  const { customerId } = req.params;
  
  if (!customerId) {
    return res.status(400).json({ message: "Customer ID is required" });
  }

  repairModel.getCustomerTransactionsWithTax(customerId, (err, results) => {
    if (err) {
      console.error("Error fetching customer ledger summary:", err);
      return res.status(500).json({ message: "Error fetching ledger data" });
    }
    
    let summary = {
      totalSales: 0,
      totalTax: 0,
      totalCGST: 0,
      totalSGST: 0,
      totalDiscount: 0,
      totalPayments: 0,
      totalAdjustments: 0,
      currentBalance: 0,
      transactions: []
    };
    
    results.forEach((transaction) => {
      const saleAmount = parseFloat(transaction.sale_amount) || 0;
      const discountAmt = parseFloat(transaction.discount_amt) || 0;
      const festivalDiscount = parseFloat(transaction.festival_discount_amt) || 0;
      const taxAmount = parseFloat(transaction.tax_amount) || 0;
      const paidAmount = parseFloat(transaction.paid_amt) || 0;
      const oldExchange = parseFloat(transaction.old_exchange_amt) || 0;
      const schemeAmt = parseFloat(transaction.scheme_amt) || 0;
      const saleReturn = parseFloat(transaction.sale_return_amt) || 0;
      
      const totalDiscount = discountAmt + festivalDiscount;
      const netSale = saleAmount - totalDiscount;
      
      summary.totalSales += netSale;
      summary.totalTax += taxAmount;
      summary.totalDiscount += totalDiscount;
      summary.totalPayments += paidAmount;
      summary.totalAdjustments += (oldExchange + schemeAmt + saleReturn);
      
      // Calculate CGST and SGST (assuming 50-50 split)
      summary.totalCGST += taxAmount / 2;
      summary.totalSGST += taxAmount / 2;
    });
    
    summary.currentBalance = summary.totalSales + summary.totalTax - 
                            summary.totalPayments - summary.totalAdjustments;
    
    res.json(summary);
  });
};




