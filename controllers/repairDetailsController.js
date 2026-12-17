const AssignedRepairDetails = require('../models/repairDetailsModel');

const assignController = {
    addRepairDetails: async (req, res) => {
        try {
            const requestData = req.body;
            const repairIds = requestData.map((item) => item.repair_id);
            const workerId = requestData[0]?.worker_id || null;
            const workerMobile = requestData[0]?.worker_mobile || null;

            await AssignedRepairDetails.bulkInsert(requestData);
            await AssignedRepairDetails.updateRepairStatus(repairIds, workerId, workerMobile);

            res.status(200).json({ message: 'Data stored and status updated successfully!' });
        } catch (error) {
            console.error('Error storing data:', error);
            res.status(500).json({ error: 'Failed to store data and update status' });
        }
    },

    getAssignedRepairDetails: async (req, res) => {
        try {
            const repairDetails = await AssignedRepairDetails.fetchAssignedRepairDetails();
            res.status(200).json(repairDetails);
        } catch (error) {
            console.error('Error fetching repair details:', error);
            res.status(500).json({ error: 'Failed to fetch data' });
        }
    },

    // FIX: recalculates repairs totals after a delete
    deleteAssignedRepairDetail: async (req, res) => {
        const detailId = req.params.id;

        try {
            const repairId = await AssignedRepairDetails.getRepairIdByDetailId(detailId);

            const result = await AssignedRepairDetails.deleteAssignedRepairDetailById(detailId);

            if (result.affectedRows === 0) {
                return res.status(404).json({ message: 'Repair record not found' });
            }

            if (repairId) await AssignedRepairDetails.recalculateRepairTotals(repairId);

            return res.status(200).json({ message: 'Repair record deleted successfully' });
        } catch (err) {
            console.error('Error deleting repair:', err);
            return res.status(500).json({ error: 'Failed to delete repair record' });
        }
    },

    updateRepairDetails: async (req, res) => {
        const { repair_id } = req.params;
        const { gross_wt_after_repair, total_amt, mc_for_repair, worker_id, worker_mobile } = req.body;

        try {
            const result = await AssignedRepairDetails.updateRepairDetails(
                repair_id,
                gross_wt_after_repair,
                total_amt,
                mc_for_repair,
                worker_id,
                worker_mobile
            );

            if (result.affectedRows === 0) {
                return res.status(404).json({ message: 'Repair not found' });
            }

            res.status(200).json({ message: 'Repair updated successfully' });
        } catch (error) {
            console.error('Error updating repair:', error);
            res.status(500).json({ error: 'Failed to update repair' });
        }
    },

    updateStatus: async (req, res) => {
        const { repairId, status } = req.body;

        if (!repairId || !status) {
            return res.status(400).json({ error: 'repairId and status are required' });
        }

        try {
            const result = await AssignedRepairDetails.updateStatus(repairId, status);

            if (result.affectedRows === 0) {
                return res.status(404).json({ message: 'Repair not found' });
            }

            res.status(200).json({ message: 'Repair status updated successfully' });
        } catch (error) {
            console.error('Error updating repair status:', error);
            res.status(500).json({ error: 'Failed to update repair status' });
        }
    },

    getAssignedRepairDetailsById: async (req, res) => {
        const { id } = req.params;

        try {
            const repairDetails = await AssignedRepairDetails.fetchAssignedRepairDetailsById(id);

            if (!repairDetails || repairDetails.length === 0) {
                return res.status(404).json({ message: 'No repair details found' });
            }

            res.status(200).json(repairDetails);
        } catch (error) {
            console.error('Error fetching repair details:', error);
            res.status(500).json({ error: 'Failed to fetch repair details' });
        }
    },

    // FIX: numbers coerced, amount computed server-side, repairs totals recalculated
    updateAssignedRepairDetail: async (req, res) => {
        const { id } = req.params;
        const { item_name, purity, rate_type } = req.body;

        const qty = parseFloat(req.body.qty) || 0;
        const weight = parseFloat(req.body.weight) || 0;
        const rate = parseFloat(req.body.rate) || 0;
        let amount = 0;
        if (rate_type === 'Rate per Qty') amount = qty * rate;
        else if (rate_type === 'Rate for Weight') amount = weight * rate;
        else amount = parseFloat(req.body.amount) || 0;

        try {
            const result = await AssignedRepairDetails.updateAssignedRepairDetail(
                id, item_name, purity, qty, weight, rate_type, rate, amount
            );

            if (result.affectedRows === 0) {
                return res.status(404).json({ message: 'Repair detail not found' });
            }

            const repairId = await AssignedRepairDetails.getRepairIdByDetailId(id);
            if (repairId) await AssignedRepairDetails.recalculateRepairTotals(repairId);

            res.status(200).json({
                message: 'Repair detail updated successfully',
                repair_id: repairId,
                amount,
            });
        } catch (error) {
            console.error('Error updating repair detail:', error);
            res.status(500).json({ error: 'Failed to update repair detail' });
        }
    },
};

module.exports = assignController;