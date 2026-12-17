const db = require('../db');

const AssignedRepairDetails = {
    bulkInsert: (data) => {
        return new Promise((resolve, reject) => {
            const query = `
                INSERT INTO assigned_repairdetails (repair_id, item_name, purity, qty, weight, rate_type, rate, amount)
                VALUES ?
            `;
            const values = data.map((item) => [
                item.repair_id,
                item.item_name,
                item.purity,
                item.qty,
                item.weight,
                item.rate_type,
                item.rate,
                item.amount,
            ]);

            db.query(query, [values], (error, results) => {
                if (error) reject(error);
                else resolve(results);
            });
        });
    },

    updateRepairStatus: (repairIds, workerId, workerMobile) => {
        return new Promise((resolve, reject) => {
            const query = `
                UPDATE repairs
                SET status = 'Assign to Workshop', worker_id = ?, worker_mobile = ?
                WHERE repair_id IN (?)
            `;

            db.query(query, [workerId || null, workerMobile || null, repairIds], (error, results) => {
                if (error) reject(error);
                else resolve(results);
            });
        });
    },

    fetchAssignedRepairDetails: async () => {
        const query = `SELECT * FROM assigned_repairdetails`;
        return new Promise((resolve, reject) => {
            db.query(query, (error, results) => {
                if (error) return reject(error);
                resolve(results);
            });
        });
    },

    deleteAssignedRepairDetailById: async (repairId) => {
        const query = 'DELETE FROM assigned_repairdetails WHERE id = ?';
        return new Promise((resolve, reject) => {
            db.query(query, [repairId], (err, result) => {
                if (err) return reject(err);
                resolve(result);
            });
        });
    },

    updateRepairDetails: async (repairId, grossWtAfterRepair, totalAmt, mc_for_repair, workerId, workerMobile) => {
        const query = `
            UPDATE repairs 
            SET gross_wt_after_repair = ?,
                total_amt = ?,
                making_charge = ?,
                worker_id = COALESCE(?, worker_id),
                worker_mobile = COALESCE(?, worker_mobile),
                status = 'Receive from Workshop'
            WHERE repair_id = ?
        `;

        return new Promise((resolve, reject) => {
            db.query(
                query,
                [grossWtAfterRepair, totalAmt, mc_for_repair, workerId || null, workerMobile || null, repairId],
                (err, result) => {
                    if (err) reject(err);
                    else resolve(result);
                }
            );
        });
    },

    updateStatus: async (repairId, status) => {
        const query = `
          UPDATE repairs
          SET status = ?
          WHERE repair_id = ?
        `;
        return new Promise((resolve, reject) => {
            db.query(query, [status, repairId], (err, result) => {
                if (err) return reject(err);
                resolve(result);
            });
        });
    },

    fetchAssignedRepairDetailsById: async (id) => {
        const query = `SELECT * FROM assigned_repairdetails WHERE repair_id = ?`;
        return new Promise((resolve, reject) => {
            db.query(query, [id], (error, results) => {
                if (error) return reject(error);
                resolve(results);
            });
        });
    },

    updateAssignedRepairDetail: (id, item_name, purity, qty, weight, rate_type, rate, amount) => {
        return new Promise((resolve, reject) => {
            const query = `
                UPDATE assigned_repairdetails 
                SET item_name = ?, purity = ?, qty = ?, weight = ?, rate_type = ?, rate = ?, amount = ?
                WHERE id = ?
            `;
            db.query(query, [item_name, purity, qty, weight, rate_type, rate, amount, id], (error, results) => {
                if (error) reject(error);
                else resolve(results);
            });
        });
    },

    // FIX: find which repair an assigned row belongs to
    getRepairIdByDetailId: (id) => {
        return new Promise((resolve, reject) => {
            db.query(
                'SELECT repair_id FROM assigned_repairdetails WHERE id = ?',
                [id],
                (error, results) => {
                    if (error) return reject(error);
                    resolve(results[0] ? results[0].repair_id : null);
                }
            );
        });
    },

    // FIX: re-sum assigned rows into repairs (only for already-received repairs;
    // for others the Receive modal's Submit writes the totals)
    recalculateRepairTotals: (repairId) => {
        return new Promise((resolve, reject) => {
            const query = `
                UPDATE repairs r
                SET r.gross_wt_after_repair =
                        COALESCE(r.gross_weight, 0) - COALESCE(r.estimated_dust, 0) +
                        (SELECT COALESCE(SUM(a.weight), 0)
                           FROM assigned_repairdetails a WHERE a.repair_id = r.repair_id),
                    r.total_amt =
                        (SELECT COALESCE(SUM(a.amount), 0)
                           FROM assigned_repairdetails a WHERE a.repair_id = r.repair_id)
                        + COALESCE(r.making_charge, 0)
                WHERE r.repair_id = ? AND r.status = 'Receive from Workshop'
            `;
            db.query(query, [repairId], (error, results) => {
                if (error) reject(error);
                else resolve(results);
            });
        });
    },
};

module.exports = AssignedRepairDetails;