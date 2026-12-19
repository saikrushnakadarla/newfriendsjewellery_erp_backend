// const accountDetailsModel = require('../models/Accountdetails');

// // Controller to insert data into account_details table
// const addAccountDetails = (req, res) => {
//     const data = req.body;

//     accountDetailsModel.insertAccountDetails(data, (err, result) => {
//         if (err) {
//             console.error('Error inserting data:', err.message);
//             return res.status(500).json({ message: 'Failed to insert data', error: err.message });
//         }
//         res.status(200).json({ message: 'Data inserted successfully', id: result.insertId });
//     });
// };

// // Controller to fetch all account details
// const getAllAccountDetails = (req, res) => {
//     accountDetailsModel.getAllAccountDetails((err, results) => {
//         if (err) {
//             console.error('Error fetching data:', err.message);
//             return res.status(500).json({ message: 'Failed to fetch data', error: err.message });
//         }
//         res.status(200).json(results);
//     });
// };

// // Controller to fetch account details by ID
// const getAccountDetailsById = (req, res) => {
//     const { id } = req.params;

//     accountDetailsModel.getAccountDetailsById(id, (err, result) => {
//         if (err) {
//             console.error('Error fetching data:', err.message);
//             return res.status(500).json({ message: 'Failed to fetch data', error: err.message });
//         }
//         if (result.length === 0) {
//             return res.status(404).json({ message: 'Record not found' });
//         }
//         res.status(200).json(result[0]);
//     });
// };

// // Controller to update an account detail
// const updateAccountDetails = (req, res) => {
//     const { id } = req.params;
//     const data = req.body;

//     accountDetailsModel.updateAccountDetails(id, data, (err, result) => {
//         if (err) {
//             console.error('Error updating data:', err.message);
//             return res.status(500).json({ message: 'Failed to update data', error: err.message });
//         }
//         if (result.affectedRows === 0) {
//             return res.status(404).json({ message: 'Record not found' });
//         }
//         res.status(200).json({ message: 'Record updated successfully' });
//     });
// };

// // Controller to delete an account detail
// const deleteAccountDetails = (req, res) => {
//     const { id } = req.params;

//     accountDetailsModel.deleteAccountDetails(id, (err, result) => {
//         if (err) {
//             console.error('Error deleting data:', err.message);
//             return res.status(500).json({ message: 'Failed to delete data', error: err.message });
//         }
//         if (result.affectedRows === 0) {
//             return res.status(404).json({ message: 'Record not found' });
//         }
//         res.status(200).json({ message: 'Record deleted successfully' });
//     });
// };

// module.exports = {
//     addAccountDetails,
//     getAllAccountDetails,
//     getAccountDetailsById,
//     updateAccountDetails,
//     deleteAccountDetails
// };


const accountDetailsModel = require('../models/Accountdetails');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads/');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'customer-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter for images
const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|pdf/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);
  
  if (extname && mimetype) {
    cb(null, true);
  } else {
    cb(new Error('Only .jpeg, .jpg, .png and .pdf formats are allowed!'));
  }
};

// Initialize multer
exports.upload = multer({ 
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// Helper function to process images
const processImages = (req) => {
  if (!req.files || req.files.length === 0) {
    return null;
  }
  
  // For multiple files
  if (Array.isArray(req.files)) {
    return req.files.map(file => file.filename);
  }
  
  // For single file
  return req.files[0].filename;
};

// Controller to insert data into account_details table
const addAccountDetails = (req, res) => {
  const data = req.body;
  const images = processImages(req);

  // Add images to data if they exist
  if (images) {
    data.images = Array.isArray(images) ? images.join(',') : images;
  }

  accountDetailsModel.insertAccountDetails(data, (err, result) => {
    if (err) {
      // Clean up uploaded files if DB operation fails
      if (images) {
        const uploadDir = path.join(__dirname, '../uploads/');
        if (Array.isArray(images)) {
          images.forEach(img => fs.unlinkSync(path.join(uploadDir, img)));
        } else {
          fs.unlinkSync(path.join(uploadDir, images));
        }
      }
      
      console.error('Error inserting data:', err.message);
      return res.status(500).json({ message: 'Failed to insert data', error: err.message });
    }
    res.status(200).json({ 
      message: 'Data inserted successfully', 
      id: result.insertId,
      images: data.images 
    });
  });
};

// Controller to fetch all account details
const getAllAccountDetails = (req, res) => {
  accountDetailsModel.getAllAccountDetails((err, results) => {
    if (err) {
      console.error('Error fetching data:', err.message);
      return res.status(500).json({ message: 'Failed to fetch data', error: err.message });
    }
    
    // Process results to include full image URLs
    const processedResults = results.map(item => {
      if (item.images) {
        const imageArray = item.images.split(',');
        item.images = imageArray.map(img => ({
          filename: img,
          url: `${req.protocol}://${req.get('host')}/uploads/${img}`
        }));
      }
      return item;
    });
    
    res.status(200).json(processedResults);
  });
};

// Controller to fetch account details by ID
const getAccountDetailsById = (req, res) => {
  const { id } = req.params;

  accountDetailsModel.getAccountDetailsById(id, (err, result) => {
    if (err) {
      console.error('Error fetching data:', err.message);
      return res.status(500).json({ message: 'Failed to fetch data', error: err.message });
    }
    if (result.length === 0) {
      return res.status(404).json({ message: 'Record not found' });
    }
    
    // Process images
    const item = result[0];
    if (item.images) {
      const imageArray = item.images.split(',');
      item.images = imageArray.map(img => ({
        filename: img,
        url: `${req.protocol}://${req.get('host')}/uploads/${img}`
      }));
    }
    
    res.status(200).json(item);
  });
};

// Controller to update an account detail
// Update the updateAccountDetails function
// BACKEND: replace updateAccountDetails in controllers/accountdetails.js with this.

const updateAccountDetails = (req, res) => {
  const { id } = req.params;
  const data = req.body;
  const uploadDir = path.join(__dirname, '../uploads/');
  const newImages = req.files ? req.files.map((file) => file.filename) : [];

  const removeFiles = (files) => {
    files.forEach((img) => {
      try {
        const filePath = path.join(uploadDir, img);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (e) {
        console.error('Error deleting image:', img, e);
      }
    });
  };

  accountDetailsModel.getAccountDetailsById(id, (err, existingRecord) => {
    if (err) {
      removeFiles(newImages);
      console.error('Error fetching existing record:', err.message);
      return res.status(500).json({ message: 'Failed to fetch existing data', error: err.message });
    }

    if (existingRecord.length === 0) {
      removeFiles(newImages);
      return res.status(404).json({ message: 'Record not found' });
    }

    const existingImages = existingRecord[0].images
      ? existingRecord[0].images.split(',').filter(Boolean)
      : [];

    // Which existing images should stay?
    // If the client sent imagesToKeep (even "[]"), follow it exactly.
    // If it was not sent at all, keep everything (old behaviour).
    let keptExisting = existingImages;
    if (req.body.imagesToKeep !== undefined) {
      try {
        const keepList = JSON.parse(req.body.imagesToKeep);
        if (Array.isArray(keepList)) {
          keptExisting = existingImages.filter((img) => keepList.includes(img));
        }
      } catch (e) {
        console.error('Error parsing imagesToKeep:', e);
      }
    }

    const imagesToDelete = existingImages.filter((img) => !keptExisting.includes(img));
    const finalImages = [...keptExisting, ...newImages];

    // '' becomes NULL in the model (data.images || null)
    data.images = finalImages.join(',');

    accountDetailsModel.updateAccountDetails(id, data, (err, result) => {
      if (err) {
        removeFiles(newImages); // DB failed -> discard freshly uploaded files
        console.error('Error updating data:', err.message);
        return res.status(500).json({ message: 'Failed to update data', error: err.message });
      }

      if (result.affectedRows === 0) {
        removeFiles(newImages);
        return res.status(404).json({ message: 'Record not found' });
      }

      // DB updated -> now delete removed files from disk
      removeFiles(imagesToDelete);

      res.status(200).json({
        message: 'Record updated successfully',
        images: data.images,
      });
    });
  });
};

// Controller to delete an account detail
const deleteAccountDetails = (req, res) => {
  const { id } = req.params;

  // First get the record to delete associated images
  accountDetailsModel.getAccountDetailsById(id, (err, result) => {
    if (err) {
      console.error('Error fetching data to delete:', err.message);
      return res.status(500).json({ message: 'Failed to fetch data for deletion', error: err.message });
    }
    
    if (result.length === 0) {
      return res.status(404).json({ message: 'Record not found' });
    }
    
    const imagesToDelete = result[0].images ? result[0].images.split(',') : [];
    
    // Delete the record
    accountDetailsModel.deleteAccountDetails(id, (err, result) => {
      if (err) {
        console.error('Error deleting data:', err.message);
        return res.status(500).json({ message: 'Failed to delete data', error: err.message });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Record not found' });
      }
      
      // Delete associated images
      if (imagesToDelete.length > 0) {
        const uploadDir = path.join(__dirname, '../uploads/');
        imagesToDelete.forEach(img => {
          try {
            fs.unlinkSync(path.join(uploadDir, img));
          } catch (e) {
            console.error('Error deleting image:', img, e);
          }
        });
      }
      
      res.status(200).json({ message: 'Record deleted successfully' });
    });
  });
};

module.exports = {
  addAccountDetails,
  getAllAccountDetails,
  getAccountDetailsById,
  updateAccountDetails,
  deleteAccountDetails,
  upload: exports.upload
};