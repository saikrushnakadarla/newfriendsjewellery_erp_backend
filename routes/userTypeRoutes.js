const express = require("express");
const router = express.Router();
const db = require("../db");

router.get("/user-types", (req, res) => {
  res.set("Cache-Control", "no-store");
  db.query("SELECT id, user_type FROM usertype ORDER BY id", (err, rows) => {
    if (err) {
      console.error("Error fetching user types:", err);
      return res.status(500).json({ message: "Error fetching user types" });
    }
    res.json(rows);
  });
});

router.post("/user-types", (req, res) => {
  const name = String(req.body.user_type || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

  if (!name) return res.status(400).json({ message: "User type is required" });
  if (name.length > 50) {
    return res.status(400).json({ message: "User type is too long (max 50)" });
  }

  db.query(
    "SELECT id FROM usertype WHERE LOWER(user_type) = ?",
    [name],
    (err, rows) => {
      if (err) {
        console.error("Error checking user type:", err);
        return res.status(500).json({ message: "Error saving user type" });
      }
      if (rows.length > 0) {
        return res.status(409).json({ message: "User type already exists" });
      }
      db.query(
        "INSERT INTO usertype (user_type) VALUES (?)",
        [name],
        (err2, result) => {
          if (err2) {
            console.error("Error inserting user type:", err2);
            return res.status(500).json({ message: "Error saving user type" });
          }
          res.status(201).json({ id: result.insertId, user_type: name });
        }
      );
    }
  );
});

module.exports = router;