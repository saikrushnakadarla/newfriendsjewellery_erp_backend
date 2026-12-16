const repairModel = require("./../../models/sales/orders");
const fs = require("fs");
const path = require("path");

const uploadDir = path.join(__dirname, "../../uploads/");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// SAVE ORDER
exports.saveorderDetails = (req, res) => {
  try {
    const {
      orderDetails,
      oldItems = [],
      memberSchemes = [],
      salesNetAmount,
      advanceAmount,
      customerImage,
    } = req.body;

    if (!Array.isArray(orderDetails) || orderDetails.length === 0) {
      return res.status(400).json({
        message: "No data to save",
      });
    }

    const files = req.files || [];

    orderDetails.forEach((detail, index) => {
      detail.product_image = files[index]?.filename || null;
    });

    repairModel.orderinsert(
      orderDetails,
      oldItems,
      memberSchemes,
      salesNetAmount,
      advanceAmount,
      customerImage,
      (err, result) => {
        if (err) {
          console.error("Database error:", err);

          return res.status(500).json({
            message: "Error saving data to the database",
            error: err.message,
          });
        }

        return res.json({
          success: true,
          message: "Data saved successfully",
          data: result,
        });
      }
    );
  } catch (error) {
    console.error("Error processing request:", error);

    return res.status(400).json({
      message: "Invalid data format",
    });
  }
};

// GET UNIQUE ORDERS
exports.getAllUniqueRepairDetails = (req, res) => {
  repairModel.getAllUniqueInvoices((err, results) => {
    if (err) {
      console.error("Error fetching orders:", err);

      return res.status(500).json({
        message: "Error fetching data",
      });
    }

    return res.json(results);
  });
};

// GET ORDER DETAILS
exports.getRepairDetailsByInvoiceNumber = (req, res) => {
  const { order_number } = req.params;

  if (!order_number) {
    return res.status(400).json({
      message: "Order number is required",
    });
  }

  repairModel.getByInvoiceNumber(order_number, (err, results) => {
    if (err) {
      console.error("Error fetching order details:", err);

      return res.status(500).json({
        message: "Error fetching data",
      });
    }

    if (!results || results.length === 0) {
      return res.status(404).json({
        message: "No data found for the given order number",
      });
    }

    const first = results[0];

    const uniqueData = {
      customer_id: first.customer_id,
      mobile: first.mobile,
      account_name: first.account_name,
      email: first.email,
      address1: first.address1,
      address2: first.address2,
      city: first.city,
      pincode: first.pincode,
      state: first.state,
      state_code: first.state_code,
      aadhar_card: first.aadhar_card,
      gst_in: first.gst_in,
      pan_card: first.pan_card,

      worker_name: first.worker_name,
      worker_mobile: first.worker_mobile,

      terms: first.terms,
      date: first.date,
      order_number: first.order_number,
      invoice_number: first.invoice_number,
      cash_amount: first.cash_amount,
      card_amount: first.card_amount,
      card_amt: first.card_amt,
      chq: first.chq,
      chq_amt: first.chq_amt,
      online: first.online,
      online_amt: first.online_amt,
      transaction_status: first.transaction_status,
      qty: first.qty,
      taxable_amount: first.taxable_amount,
      tax_amount: first.tax_amount,
      net_amount: first.net_amount,
      invoice: first.invoice,
    };

    const repeatedData = results.map((row) => ({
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
      order_number: row.order_number,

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
      product_image: row.product_image
        ? `/uploads/${row.product_image}`
        : null,
      imagePreview: row.imagePreview,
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
      advance_amt: row.advance_amt,
      receipts_amt: row.receipts_amt,
      bal_after_receipts: row.bal_after_receipts,
      bal_amt: row.bal_amt,
      net_bill_amount: row.net_bill_amount,
      paid_amt: row.paid_amt,
      piece_taxable_amt: row.piece_taxable_amt,
      original_piece_taxable_amt: row.original_piece_taxable_amt,
      customerImage: row.customerImage,
      size: row.size,

      // Worker details
      worker_name: row.worker_name || "",
      worker_mobile: row.worker_mobile || "",

      // Existing worker assignment details
      assigning: row.assigning,
      account_name_assigned: row.account_name_assigned,
      account_name: row.account_name,
      account_id: row.account_id,
    }));

    return res.json({
      uniqueData,
      repeatedData,
    });
  });
};

// GET ALL ORDER DETAILS BY ORDER NUMBER
exports.getAllRepairDetailsByInvoiceNumber = (req, res) => {
  try {
    const { order_number } = req.params;

    if (!order_number) {
      return res.status(400).json({
        message: "Order number is required",
      });
    }

    repairModel.getAllRepairDetailsByInvoiceNumber(
      order_number,
      (err, results) => {
        if (err) {
          console.error("Database error:", err);

          return res.status(500).json({
            message: "Error fetching data from the database",
          });
        }

        if (!results || results.length === 0) {
          return res.status(404).json({
            message: "No order details found",
          });
        }

        return res.json(results);
      }
    );
  } catch (error) {
    console.error("Error processing request:", error);

    return res.status(400).json({
      message: "Invalid request",
    });
  }
};

// GET ALL REPAIR DETAILS
exports.getAllRepairDetails = (req, res) => {
  repairModel.getRepairDetails((err, results) => {
    if (err) {
      console.error("Error fetching data:", err.message);

      return res.status(500).json({
        message: "Failed to fetch data",
        error: err.message,
      });
    }

    return res.status(200).json(results);
  });
};

// UPDATE ORDER STATUS
exports.updateOrderStatus = async (req, res) => {
  const { order_number, order_status } = req.body;

  if (!order_number || !order_status) {
    return res.status(400).json({
      error: "order_number and order_status are required",
    });
  }

  try {
    const result = await repairModel.updateStatus(
      order_number,
      order_status
    );

    if (result) {
      return res.status(200).json({
        success: true,
        message: "Order status updated successfully",
      });
    }

    return res.status(404).json({
      error: "No record found with the given order_number",
    });
  } catch (error) {
    console.error("Error updating order status:", error);

    return res.status(500).json({
      error: "Failed to update the order status",
    });
  }
};

// DELETE ORDER
exports.deleteOrderDetails = (req, res) => {
  const { orderNumber } = req.params;
  const { skipMessage } = req.query;

  if (!orderNumber) {
    return res.status(400).json({
      success: false,
      message: "Order number is required",
    });
  }

  repairModel.deleteOrderDetailsByInvoice(
    orderNumber,
    (err, result) => {
      if (err) {
        console.error("Error deleting order:", err);

        return res.status(500).json({
          success: false,
          message: "Failed to delete order from database",
          error: err.message,
        });
      }

      if (!result || result.deletedRows === 0) {
        return res.status(404).json({
          success: false,
          message: "No order records found to delete",
        });
      }

      if (skipMessage === "true") {
        return res.sendStatus(204);
      }

      return res.status(200).json({
        success: true,
        message: "Order deleted successfully from database",
        deletedRows: result.deletedRows,
      });
    }
  );
};