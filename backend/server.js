require('dotenv').config();
const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

const app = express();

// ==========================================
// ZONE 1: SETUP & CONFIGURATION
// ==========================================

// Middleware
app.use(cors());
app.use(express.json());

// MySQL Connection
const db = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

db.connect((err) => {
    if (err) {
        console.error('Database connection failed! Check your .env file.', err);
        return;
    }
    console.log('Connected to MySQL database successfully!');
});

// Email Transporter & OTP Store
const otpStore = new Map();
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// ==========================================
// ZONE 2: AUTHENTICATION APIs
// ==========================================

// 1. Send Registration OTP
app.post('/api/send-registration-otp', (req, res) => {
    const { email, phone } = req.body;

    const checkSql = `SELECT * FROM users WHERE email = ?`;
    db.query(checkSql, [email], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        if (results.length > 0) return res.status(400).json({ error: "Email is already registered. Please login." });

        const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
        otpStore.set(email, { otp: generatedOtp, expires: Date.now() + 10 * 60 * 1000 });

        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: email,
            subject: 'BDMS Registration Verification Code',
            text: `Welcome to BDMS! Your registration verification code is: ${generatedOtp}. It is valid for 10 minutes.`
        };

        transporter.sendMail(mailOptions, (error) => {
            if (error) return res.status(500).json({ error: "Failed to send OTP email." });

            console.log(`\n--- SMS SIMULATION TO: ${phone} ---`);
            console.log(`Message: Your BDMS registration code is ${generatedOtp}\n`);

            res.status(200).json({ message: "OTP sent to your email and phone!" });
        });
    });
});

// 2. Verify OTP & Register
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password, role, phone, address, pincode, blood_group, otp, latitude, longitude } = req.body;

        const storedData = otpStore.get(email);
        if (!storedData) return res.status(400).json({ error: "OTP expired or not requested." });
        if (Date.now() > storedData.expires) {
            otpStore.delete(email);
            return res.status(400).json({ error: "OTP has expired." });
        }
        if (storedData.otp !== otp) return res.status(400).json({ error: "Invalid OTP." });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const sql = `INSERT INTO users (name, email, password, role, phone, address, pincode, blood_group, latitude, longitude) 
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
        const values = [name, email, hashedPassword, role, phone, address, pincode, blood_group, latitude, longitude];

        db.query(sql, values, (err) => {
            if (err) return res.status(500).json({ error: "Database error during registration." });
            otpStore.delete(email);
            res.status(201).json({ message: "Email verified and User registered successfully!" });
        });
    } catch (error) {
        res.status(500).json({ error: "Internal server error" });
    }
});

// 3. Login User
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    db.query(`SELECT * FROM users WHERE email = ?`, [email], async (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        if (results.length === 0) return res.status(404).json({ error: "User not found!" });

        const user = results[0];
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ error: "Invalid credentials!" });

        // --- NEW: THE SECURITY CHECK ---
        // If they are a hospital or blood bank, and is_verified is false (0), kick them out!
        if ((user.role === 'hospital' || user.role === 'blood_bank') && !user.is_verified) {
            return res.status(403).json({ error: "Your account is pending Admin verification. Please wait for approval." });
        }
        // -------------------------------

        const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });
        res.status(200).json({
            message: "Login successful!", token,
            user: { id: user.id, name: user.name, email: user.email, role: user.role }
        });
    });
});

// ==========================================
// ZONE 3: BLOOD BANK APIs (Inventory)
// ==========================================

// 1. Add New Blood Batch
app.post('/api/inventory/add', (req, res) => {
    const { blood_bank_id, blood_group, units, collection_date, expiry_date } = req.body;
    const insertSql = `INSERT INTO inventory (blood_bank_id, blood_group, units, collection_date, expiry_date) VALUES (?, ?, ?, ?, ?)`;

    db.query(insertSql, [blood_bank_id, blood_group, units, collection_date, expiry_date], (err) => {
        if (err) return res.status(500).json({ error: "Failed to add blood batch" });
        res.status(201).json({ message: "New blood batch added successfully!" });
    });
});

// 2. Get Safe Inventory Summary (Hides Expired)
app.get('/api/inventory/summary/:id', (req, res) => {
    const sql = `
        SELECT blood_group, SUM(units) as total_active_units 
        FROM inventory 
        WHERE blood_bank_id = ? AND expiry_date >= CURDATE()
        GROUP BY blood_group
    `;
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

// 3. Get Detailed Batch History
app.get('/api/inventory/batches/:id', (req, res) => {
    const sql = `SELECT * FROM inventory WHERE blood_bank_id = ? ORDER BY expiry_date ASC`;
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

// 4. View Incoming Hospital Requests
app.get('/api/requests/:blood_bank_id', (req, res) => {
    const sql = `
        SELECT r.id, r.hospital_id, u.name as hospital_name, u.phone as hospital_phone, 
               r.requested_blood_group, r.units_needed, r.status, r.created_at
        FROM requests r
        JOIN users u ON r.hospital_id = u.id
        WHERE r.assigned_to_id = ?
        ORDER BY r.created_at DESC
    `;
    db.query(sql, [req.params.blood_bank_id], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

// 5. Accept Hospital Request
app.put('/api/requests/:request_id/status', (req, res) => {
    const { status } = req.body;
    db.query(`UPDATE requests SET status = ? WHERE id = ?`, [status, req.params.request_id], (err) => {
        if (err) return res.status(500).json({ error: "Failed to update request status" });
        res.status(200).json({ message: `Request marked as ${status}!` });
    });
});

// ==========================================
// ZONE 4: HOSPITAL APIs (Standard Requests)
// ==========================================

// 1. Search Safe Blood Inventory
app.get('/api/search-blood', (req, res) => {
    const sql = `
        SELECT u.id as blood_bank_id, u.name, u.phone, u.address, i.blood_group, SUM(i.units) as units 
        FROM inventory i 
        JOIN users u ON i.blood_bank_id = u.id 
        WHERE i.blood_group = ? AND i.units > 0 AND i.expiry_date >= CURDATE()
        GROUP BY u.id, u.name, u.phone, u.address, i.blood_group
    `;
    db.query(sql, [req.query.blood_group], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error during search" });
        res.status(200).json(results);
    });
});

// 2. Request Blood from Bank
app.post('/api/request-blood', (req, res) => {
    const { hospital_id, blood_bank_id, blood_group, units } = req.body;
    const sql = `INSERT INTO requests (hospital_id, requested_blood_group, units_needed, assigned_to_id, request_type, status) 
                 VALUES (?, ?, ?, ?, 'bank', 'pending')`;
    db.query(sql, [hospital_id, blood_group, units, blood_bank_id], (err) => {
        if (err) return res.status(500).json({ error: "Failed to send request" });
        res.status(201).json({ message: "Blood request sent successfully!" });
    });
});

// 3. View Own Requests to Banks
app.get('/api/hospital-requests/:hospital_id', (req, res) => {
    const sql = `
        SELECT r.id, r.assigned_to_id, u.name as bank_name, u.phone as bank_phone, 
               r.requested_blood_group, r.units_needed, r.status, r.created_at
        FROM requests r
        LEFT JOIN users u ON r.assigned_to_id = u.id
        WHERE r.hospital_id = ? AND (r.request_type IS NULL OR r.request_type NOT IN ('donor', 'donor_accepted'))
        ORDER BY r.created_at DESC
    `;
    db.query(sql, [req.params.hospital_id], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

// 4. Mark Bank Blood as Received & Deduct Inventory
app.put('/api/requests/:request_id/receive', (req, res) => {
    const { blood_bank_id, blood_group, units } = req.body;

    db.query(`UPDATE requests SET status = 'received' WHERE id = ?`, [req.params.request_id], (err) => {
        if (err) return res.status(500).json({ error: "Failed to update status" });

        const deductSql = `UPDATE inventory SET units = GREATEST(0, units - ?) WHERE blood_bank_id = ? AND blood_group = ? ORDER BY expiry_date ASC LIMIT 1`;
        db.query(deductSql, [units, blood_bank_id, blood_group], (err) => {
            if (err) return res.status(500).json({ error: "Failed to deduct inventory" });
            res.status(200).json({ message: "Blood marked as received! Inventory automatically updated." });
        });
    });
});

// ==========================================
// ZONE 5: EMERGENCY BROADCAST APIs (Donors)
// ==========================================

// 1. Broadcast Emergency & Send Emails
app.post('/api/urgent-requests', (req, res) => {
    const { hospital_id, blood_group, units } = req.body;

    const insertSql = `INSERT INTO requests (hospital_id, requested_blood_group, units_needed, assigned_to_id, request_type, status) 
                       VALUES (?, ?, ?, NULL, 'donor', 'pending')`;

    db.query(insertSql, [hospital_id, blood_group, units], (err) => {
        if (err) return res.status(500).json({ error: "Database error" });

        db.query(`SELECT name, address, latitude, longitude FROM users WHERE id = ?`, [hospital_id], (err, hospResults) => {
            if (err || hospResults.length === 0) return res.status(201).json({ message: "Broadcast sent! (Email failed)" });

            const hospital = hospResults[0];
            const eligibleDonorsMap = {
                'O-': ['O-'], 'O+': ['O+', 'O-'], 'A-': ['A-', 'O-'], 'A+': ['A+', 'A-', 'O+', 'O-'],
                'B-': ['B-', 'O-'], 'B+': ['B+', 'B-', 'O+', 'O-'], 'AB-': ['AB-', 'A-', 'B-', 'O-'],
                'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
            };

            const compatibleGroups = eligibleDonorsMap[blood_group] || [blood_group];
            const placeholders = compatibleGroups.map(() => '?').join(',');

            const donorSql = `
                SELECT name, email FROM users 
                WHERE role = 'donor' AND blood_group IN (${placeholders})
                AND ( 6371 * acos( cos( radians(?) ) * cos( radians( latitude ) ) 
                    * cos( radians( longitude ) - radians(?) ) + sin( radians(?) ) 
                    * sin( radians( latitude ) ) ) ) <= 5
            `;

            db.query(donorSql, [...compatibleGroups, hospital.latitude, hospital.longitude, hospital.latitude], (err, donors) => {
                if (!err && donors.length > 0) {
                    const mailOptions = {
                        from: process.env.EMAIL_USER,
                        bcc: donors.map(d => d.email).join(','),
                        subject: `🚨 URGENT: ${blood_group} Blood Needed at ${hospital.name}`,
                        text: `Hello Hero,\n\n${hospital.name} urgently needs ${units} unit(s) of ${blood_group} blood.\n\nAddress: ${hospital.address}\n\nYou are receiving this because you are a match within 5km.\nPlease log in to your BDMS Dashboard to accept and navigate.\n\nThank you!`
                    };
                    transporter.sendMail(mailOptions, (mailErr) => {
                        if (mailErr) console.error("Email failed:", mailErr);
                    });
                }
            });

            res.status(201).json({ message: "Urgent broadcast sent & emails dispatched!" });
        });
    });
});

// 2. Fetch Active Broadcasts (5km Radius, 24hr Expiry)
app.get('/api/urgent-requests/:donor_id', (req, res) => {
    db.query(`SELECT latitude, longitude FROM users WHERE id = ?`, [req.params.donor_id], (err, donorResults) => {
        if (err || donorResults.length === 0) return res.status(500).json({ error: "Donor not found" });

        const { latitude: dLat, longitude: dLon } = donorResults[0];

        const sql = `
            SELECT r.id, r.hospital_id, u.name as hospital_name, u.address as hospital_address, 
                   r.requested_blood_group, r.units_needed, r.created_at,
                   ( 6371 * acos( cos( radians(?) ) * cos( radians( u.latitude ) ) 
                   * cos( radians( u.longitude ) - radians(?) ) + sin( radians(?) ) 
                   * sin( radians( u.latitude ) ) ) ) AS distance
            FROM requests r
            JOIN users u ON r.hospital_id = u.id
            WHERE r.request_type = 'donor' AND r.status = 'pending' AND r.created_at >= NOW() - INTERVAL 24 HOUR
            HAVING distance <= 5
            ORDER BY r.created_at DESC
        `;
        db.query(sql, [dLat, dLon, dLat], (err, results) => {
            if (err) return res.status(500).json({ error: "Database error" });
            res.status(200).json(results);
        });
    });
});

// 3. Donor Accepts Broadcast
app.post('/api/urgent-requests/:id/accept', (req, res) => {
    db.query(`SELECT hospital_id, requested_blood_group FROM requests WHERE id = ?`, [req.params.id], (err, results) => {
        if (err || results.length === 0) return res.status(500).json({ error: "Request not found" });

        const reqData = results[0];
        const checkSql = `SELECT * FROM requests WHERE hospital_id = ? AND assigned_to_id = ? AND request_type = 'donor_accepted'`;

        db.query(checkSql, [reqData.hospital_id, req.body.donor_id], (err, exists) => {
            if (exists.length > 0) return res.status(200).json({ message: "Hospital is already notified!" });

            const insertSql = `INSERT INTO requests (hospital_id, requested_blood_group, units_needed, assigned_to_id, request_type, status)
                               VALUES (?, ?, 1, ?, 'donor_accepted', 'on_the_way')`;
            db.query(insertSql, [reqData.hospital_id, reqData.requested_blood_group, req.body.donor_id], (err) => {
                if (err) return res.status(500).json({ error: "Failed to notify hospital" });
                res.status(200).json({ message: "Hospital notified successfully!" });
            });
        });
    });
});

// 4. Hospital Views Responding Donors
app.get('/api/hospital-urgent-responses/:hospital_id', (req, res) => {
    const sql = `
        SELECT r.id, u.name as donor_name, u.phone as donor_phone, u.blood_group, r.created_at, r.status
        FROM requests r
        JOIN users u ON r.assigned_to_id = u.id
        WHERE r.hospital_id = ? AND r.request_type = 'donor_accepted'
        ORDER BY r.created_at DESC
    `;
    db.query(sql, [req.params.hospital_id], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

// 5. Mark Donor Arrived & Close Original Broadcast
app.put('/api/urgent-requests/:id/complete', (req, res) => {
    db.query(`SELECT hospital_id, requested_blood_group FROM requests WHERE id = ?`, [req.params.id], (err, results) => {
        if (err || results.length === 0) return res.status(500).json({ error: "Request not found" });

        const { hospital_id, requested_blood_group } = results[0];

        db.query(`UPDATE requests SET status = 'completed' WHERE id = ?`, [req.params.id], (err) => {
            if (err) return res.status(500).json({ error: "Failed to update donor status" });

            const closeSql = `UPDATE requests SET status = 'completed' 
                              WHERE hospital_id = ? AND requested_blood_group = ? AND request_type = 'donor' AND status = 'pending'`;
            db.query(closeSql, [hospital_id, requested_blood_group], (err) => {
                res.status(200).json({ message: "Donor arrived! Broadcast successfully closed." });
            });
        });
    });
});


// ==========================================
// ZONE 6: ADMIN & PROFILE APIs
// ==========================================

app.get('/api/users/:id', (req, res) => {
    db.query(`SELECT name, email, phone, blood_group, is_verified FROM users WHERE id = ?`, [req.params.id], (err, results) => {
        if (err || results.length === 0) return res.status(404).json({ error: "User not found" });
        res.status(200).json(results[0]);
    });
});

app.get('/api/donors/search', (req, res) => {
    db.query(`SELECT id, name, email, phone, blood_group, is_verified FROM users WHERE role = 'donor' AND email = ?`, [req.query.email], (err, results) => {
        if (err || results.length === 0) return res.status(404).json({ error: "No donor found." });
        res.status(200).json(results[0]);
    });
});

app.put('/api/donors/:id/verify', (req, res) => {
    db.query(`UPDATE users SET is_verified = TRUE WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: "Failed to verify donor" });
        res.status(200).json({ message: "Donor successfully verified!" });
    });
});

app.get('/api/admin/unverified', (req, res) => {
    const sql = `SELECT id, name, email, role, phone, address, created_at FROM users 
                 WHERE role IN ('hospital', 'blood_bank') AND is_verified = FALSE ORDER BY created_at ASC`;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

app.put('/api/admin/verify/:id', (req, res) => {
    db.query(`UPDATE users SET is_verified = TRUE WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: "Failed to verify organization" });
        res.status(200).json({ message: "Organization verified successfully!" });
    });
});

// ==========================================
// SERVER START
// ==========================================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Backend server is running on port ${PORT}`);
});