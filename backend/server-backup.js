const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcryptjs'); // This must be at the top!
require('dotenv').config();
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

const app = express();

// Middleware
app.use(cors());
app.use(express.json()); // Allows us to receive JSON data from the frontend

// Create MySQL Connection
const db = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

// Connect to the Database
db.connect((err) => {
    if (err) {
        console.error('Database connection failed! Check your password in the .env file.', err);
        return;
    }
    console.log('Connected to MySQL database successfully!');
});
// --- OTP SETUP & EMAIL TRANSPORTER ---
// We use a simple JavaScript Map to temporarily store OTPs (email -> { otp, expires })
const otpStore = new Map();

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});
// -------------------------------------

// --- 1. SEND REGISTRATION OTP API ---
app.post('/api/send-registration-otp', (req, res) => {
    const { email, phone } = req.body;

    // First, check if this email is already registered!
    const checkSql = `SELECT * FROM users WHERE email = ?`;
    db.query(checkSql, [email], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        if (results.length > 0) return res.status(400).json({ error: "Email is already registered. Please login." });

        // Generate the 6-digit OTP
        const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();

        // Save it in memory for 10 minutes
        otpStore.set(email, {
            otp: generatedOtp,
            expires: Date.now() + 10 * 60 * 1000
        });

        // Send Email
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: email,
            subject: 'BDMS Registration Verification Code',
            text: `Welcome to BDMS! Your registration verification code is: ${generatedOtp}. It is valid for 10 minutes.`
        };

        transporter.sendMail(mailOptions, (error, info) => {
            if (error) {
                console.error("Email error:", error);
                return res.status(500).json({ error: "Failed to send OTP email." });
            }

            // SMS Simulation
            console.log(`\n=========================================`);
            console.log(`📱 SMS SIMULATION TO: ${phone}`);
            console.log(`Message: Your BDMS registration code is ${generatedOtp}`);
            console.log(`=========================================\n`);

            res.status(200).json({ message: "OTP sent to your email and phone!" });
        });
    });
});

// --- 2. VERIFY OTP & REGISTER USER API ---
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password, role, phone, address, pincode, blood_group, otp } = req.body;

        // Verify the OTP first!
        const storedData = otpStore.get(email);
        if (!storedData) return res.status(400).json({ error: "OTP expired or not requested." });
        if (Date.now() > storedData.expires) {
            otpStore.delete(email);
            return res.status(400).json({ error: "OTP has expired." });
        }
        if (storedData.otp !== otp) return res.status(400).json({ error: "Invalid OTP." });

        // OTP is correct! Now we hash the password and save the user
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Update this SQL line in your /api/register route:
        const sql = `INSERT INTO users (name, email, password, role, phone, address, pincode, blood_group, latitude, longitude) 
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
        const values = [name, email, hashedPassword, role, phone, address, pincode, blood_group, req.body.latitude, req.body.longitude];

        db.query(sql, values, (err, result) => {
            if (err) return res.status(500).json({ error: "Database error during registration." });

            // Clean up the OTP so it can't be reused
            otpStore.delete(email);
            res.status(201).json({ message: "Email verified and User registered successfully!" });
        });

    } catch (error) {
        console.error("Server error:", error);
        res.status(500).json({ error: "Internal server error" });
    }
});

// --- 3. STANDARD LOGIN API (Reverted) ---
app.post('/api/login', (req, res) => {
    try {
        const { email, password } = req.body;
        const sql = `SELECT * FROM users WHERE email = ?`;

        db.query(sql, [email], async (err, results) => {
            if (err) return res.status(500).json({ error: "Database error" });
            if (results.length === 0) return res.status(404).json({ error: "User not found!" });

            const user = results[0];
            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) return res.status(400).json({ error: "Invalid credentials!" });

            const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

            res.status(200).json({
                message: "Login successful!", token: token,
                user: { id: user.id, name: user.name, email: user.email, role: user.role }
            });
        });
    } catch (error) {
        res.status(500).json({ error: "Internal server error" });
    }
});
// ----------------------------------------
// -----------------------------
// --- BLOOD BANK INVENTORY APIs ---

// --- NEW BATCH TRACKING INVENTORY APIs ---

// 1. ADD NEW BATCH (Always inserts a new row!)
app.post('/api/inventory/add', (req, res) => {
    const { blood_bank_id, blood_group, units, collection_date, expiry_date } = req.body;

    const insertSql = `INSERT INTO inventory (blood_bank_id, blood_group, units, collection_date, expiry_date) VALUES (?, ?, ?, ?, ?)`;

    db.query(insertSql, [blood_bank_id, blood_group, units, collection_date, expiry_date], (err, result) => {
        if (err) return res.status(500).json({ error: "Failed to add blood batch" });
        res.status(201).json({ message: "New blood batch added successfully!" });
    });
});

// 2. GET SUMMARY (Automatically subtracts expired blood!)
app.get('/api/inventory/summary/:id', (req, res) => {
    const bloodBankId = req.params.id;

    // We use SUM() to add the units together, but ONLY if the expiry date is today or in the future!
    const sql = `
        SELECT blood_group, SUM(units) as total_active_units 
        FROM inventory 
        WHERE blood_bank_id = ? AND expiry_date >= CURDATE()
        GROUP BY blood_group
    `;

    db.query(sql, [bloodBankId], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

// 3. GET ALL BATCHES (Shows every single entry and its expiry date)
app.get('/api/inventory/batches/:id', (req, res) => {
    const bloodBankId = req.params.id;
    // Order by expiry date so the ones expiring soonest show up at the top
    const sql = `SELECT * FROM inventory WHERE blood_bank_id = ? ORDER BY expiry_date ASC`;

    db.query(sql, [bloodBankId], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});
// -----------------------------------------
// ---------------------------------
// --- HOSPITAL BLOOD SEARCH API (Upgraded for Batch Tracking) ---
app.get('/api/search-blood', (req, res) => {
    const { blood_group } = req.query;

    // We use SUM(i.units) to add all safe batches together into one big number!
    // We use expiry_date >= CURDATE() to completely hide the expired batches!
    // We use GROUP BY to merge them into a single row per Blood Bank!
    const sql = `
        SELECT u.id as blood_bank_id, u.name, u.phone, u.address, i.blood_group, SUM(i.units) as units 
        FROM inventory i 
        JOIN users u ON i.blood_bank_id = u.id 
        WHERE i.blood_group = ? AND i.units > 0 AND i.expiry_date >= CURDATE()
        GROUP BY u.id, u.name, u.phone, u.address, i.blood_group
    `;

    db.query(sql, [blood_group], (err, results) => {
        if (err) {
            console.error("Search error:", err);
            return res.status(500).json({ error: "Database error during search" });
        }
        res.status(200).json(results);
    });
});
// ---------------------------------
// --- HOSPITAL REQUEST BLOOD API ---
app.post('/api/request-blood', (req, res) => {
    // Grab the details sent by the React frontend
    const { hospital_id, blood_bank_id, blood_group, units } = req.body;

    // SQL command to insert a new request into the 'requests' table.
    // 'assigned_to_id' is the blood bank. 'request_type' is 'bank'. 'status' starts as 'pending'.
    const sql = `
        INSERT INTO requests (hospital_id, requested_blood_group, units_needed, assigned_to_id, request_type, status) 
        VALUES (?, ?, ?, ?, 'bank', 'pending')
    `;

    db.query(sql, [hospital_id, blood_group, units, blood_bank_id], (err, result) => {
        if (err) {
            console.error("Request error:", err);
            return res.status(500).json({ error: "Failed to send request to the Blood Bank." });
        }
        res.status(201).json({ message: "Blood request sent successfully!" });
    });
});
// ----------------------------------
// --- BLOOD BANK: GET INCOMING REQUESTS API ---
app.get('/api/requests/:blood_bank_id', (req, res) => {
    const bloodBankId = req.params.blood_bank_id;

    // We JOIN the users table so we can see the Hospital's name!
    const sql = `
        SELECT r.id, r.hospital_id, u.name as hospital_name, u.phone as hospital_phone, 
               r.requested_blood_group, r.units_needed, r.status, r.created_at
        FROM requests r
        JOIN users u ON r.hospital_id = u.id
        WHERE r.assigned_to_id = ?
        ORDER BY r.created_at DESC
    `;

    db.query(sql, [bloodBankId], (err, results) => {
        if (err) {
            console.error("Error fetching requests:", err);
            return res.status(500).json({ error: "Database error" });
        }
        res.status(200).json(results);
    });
});

// --- BLOOD BANK: UPDATE REQUEST STATUS API ---
app.put('/api/requests/:request_id/status', (req, res) => {
    const requestId = req.params.request_id;
    const { status } = req.body; // e.g., "accepted"

    const sql = `UPDATE requests SET status = ? WHERE id = ?`;

    db.query(sql, [status, requestId], (err, result) => {
        if (err) {
            console.error("Error updating status:", err);
            return res.status(500).json({ error: "Failed to update request status" });
        }
        res.status(200).json({ message: `Request marked as ${status}!` });
    });
});
// ---------------------------------------------
// --- HOSPITAL: GET OWN REQUESTS API ---
// --- HOSPITAL: GET OWN REQUESTS API ---
app.get('/api/hospital-requests/:hospital_id', (req, res) => {
    const hospitalId = req.params.hospital_id;

    // We use LEFT JOIN and explicitly exclude the donor request types.
    // This guarantees your actual Blood Bank orders (even older ones) will show up perfectly!
    const sql = `
        SELECT r.id, r.assigned_to_id, u.name as bank_name, u.phone as bank_phone, 
               r.requested_blood_group, r.units_needed, r.status, r.created_at
        FROM requests r
        LEFT JOIN users u ON r.assigned_to_id = u.id
        WHERE r.hospital_id = ? 
        AND (r.request_type IS NULL OR r.request_type NOT IN ('donor', 'donor_accepted'))
        ORDER BY r.created_at DESC
    `;

    db.query(sql, [hospitalId], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

// --- HOSPITAL: MARK AS RECEIVED & DEDUCT INVENTORY API ---
app.put('/api/requests/:request_id/receive', (req, res) => {
    const requestId = req.params.request_id;
    const { blood_bank_id, blood_group, units } = req.body;

    // Step 1: Change the request status to 'received'
    const updateRequestSql = `UPDATE requests SET status = 'received' WHERE id = ?`;

    db.query(updateRequestSql, [requestId], (err, result) => {
        if (err) return res.status(500).json({ error: "Failed to update request status" });

        // Step 2: Automatically deduct the units from the Blood Bank's inventory!
        // Notice the "units = units - ?" math right in the SQL query
        const deductInventorySql = `
            UPDATE inventory 
            SET units = units - ? 
            WHERE blood_bank_id = ? AND blood_group = ?
        `;

        db.query(deductInventorySql, [units, blood_bank_id, blood_group], (err, updateResult) => {
            if (err) return res.status(500).json({ error: "Failed to deduct inventory" });
            res.status(200).json({ message: "Blood marked as received! Inventory automatically updated." });
        });
    });
});
// ---------------------------------------------------------
// --- GET USER PROFILE API (For Donor Dashboard) ---
app.get('/api/users/:id', (req, res) => {
    const userId = req.params.id;

    // We fetch their details, including the 'is_verified' tag
    const sql = `SELECT name, email, phone, blood_group, is_verified FROM users WHERE id = ?`;

    db.query(sql, [userId], (err, results) => {
        if (err) {
            console.error("Profile fetch error:", err);
            return res.status(500).json({ error: "Database error" });
        }
        if (results.length === 0) {
            return res.status(404).json({ error: "User not found" });
        }
        res.status(200).json(results[0]);
    });
});
// --------------------------------------------------
// --- ADMIN: GET UNVERIFIED USERS API ---
app.get('/api/admin/unverified', (req, res) => {
    // Fetch hospitals and blood banks that are NOT verified yet (is_verified = 0 or false)
    const sql = `
        SELECT id, name, email, role, phone, address, created_at 
        FROM users 
        WHERE role IN ('hospital', 'blood_bank') AND is_verified = FALSE
        ORDER BY created_at ASC
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Admin fetch error:", err);
            return res.status(500).json({ error: "Database error" });
        }
        res.status(200).json(results);
    });
});

// --- ADMIN: VERIFY A USER API ---
app.put('/api/admin/verify/:id', (req, res) => {
    const userId = req.params.id;

    // Change their status to TRUE (1 in MySQL)
    const sql = `UPDATE users SET is_verified = TRUE WHERE id = ?`;

    db.query(sql, [userId], (err, result) => {
        if (err) return res.status(500).json({ error: "Failed to verify user" });
        res.status(200).json({ message: "Organization verified successfully!" });
    });
});

// ==========================================
// --- NEW DONOR & HOSPITAL FEATURES ---
// ==========================================

// 1. HOSPITAL: Broadcast an urgent request to all Donors
// 1. HOSPITAL: Broadcast an urgent request to all Donors AND send Emails!
app.post('/api/urgent-requests', (req, res) => {
    const { hospital_id, blood_group, units } = req.body;

    // Step 1: Insert the request into the database
    const insertSql = `
        INSERT INTO requests (hospital_id, requested_blood_group, units_needed, assigned_to_id, request_type, status) 
        VALUES (?, ?, ?, NULL, 'donor', 'pending')
    `;

    db.query(insertSql, [hospital_id, blood_group, units], (err, result) => {
        if (err) return res.status(500).json({ error: "MySQL Says: " + err.sqlMessage });

        // Step 2: Fetch the Hospital's GPS coordinates and name to find nearby donors
        db.query(`SELECT name, address, latitude, longitude FROM users WHERE id = ?`, [hospital_id], (err, hospResults) => {
            if (err || hospResults.length === 0) return res.status(201).json({ message: "Broadcast sent! (Email failed)" });

            const hospital = hospResults[0];

            // Step 3: Determine which blood types can actually donate to this request!
            const eligibleDonorsMap = {
                'O-': ['O-'],
                'O+': ['O+', 'O-'],
                'A-': ['A-', 'O-'],
                'A+': ['A+', 'A-', 'O+', 'O-'],
                'B-': ['B-', 'O-'],
                'B+': ['B+', 'B-', 'O+', 'O-'],
                'AB-': ['AB-', 'A-', 'B-', 'O-'],
                'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
            };
            const compatibleBloodGroups = eligibleDonorsMap[blood_group] || [blood_group];
            const placeholders = compatibleBloodGroups.map(() => '?').join(',');

            // Step 4: Find all donors who match the blood type AND are within 5km!
            const donorSql = `
                SELECT name, email 
                FROM users 
                WHERE role = 'donor' AND blood_group IN (${placeholders})
                AND ( 6371 * acos( cos( radians(?) ) * cos( radians( latitude ) ) 
                    * cos( radians( longitude ) - radians(?) ) + sin( radians(?) ) 
                    * sin( radians( latitude ) ) ) ) <= 5
            `;

            const queryParams = [...compatibleBloodGroups, hospital.latitude, hospital.longitude, hospital.latitude];

            db.query(donorSql, queryParams, (err, donors) => {
                if (!err && donors.length > 0) {
                    // Step 5: Extract all their emails and send a mass BCC email!
                    const donorEmails = donors.map(d => d.email).join(',');

                    const mailOptions = {
                        from: process.env.EMAIL_USER,
                        bcc: donorEmails, // BCC keeps their emails private from each other!
                        subject: `🚨 URGENT: ${blood_group} Blood Needed at ${hospital.name}`,
                        text: `Hello Hero,\n\n${hospital.name} has a medical emergency and urgently needs ${units} unit(s) of ${blood_group} blood.\n\nAddress: ${hospital.address}\n\nYou are receiving this alert because you are a medical match and are within 5km of the hospital.\n\nPlease log in to your BDMS Donor Dashboard immediately to accept the request and navigate to the hospital.\n\nThank you for saving lives!`
                    };

                    transporter.sendMail(mailOptions, (mailErr) => {
                        if (mailErr) console.error("Failed to send broadcast emails:", mailErr);
                        else console.log(`Emergency Emails sent successfully to ${donors.length} donors!`);
                    });
                }
            });

            res.status(201).json({ message: "Urgent broadcast sent! Eligible nearby donors have been emailed." });
        });
    });
});

// 2. DONOR: Get urgent requests WITHIN 5 KM RADIUS!
// 2. DONOR: Get urgent requests WITHIN 5 KM RADIUS!
app.get('/api/urgent-requests/:donor_id', (req, res) => {
    const donorId = req.params.donor_id;

    db.query(`SELECT latitude, longitude FROM users WHERE id = ?`, [donorId], (err, donorResults) => {
        if (err || donorResults.length === 0) return res.status(500).json({ error: "Donor not found" });

        const donorLat = donorResults[0].latitude;
        const donorLon = donorResults[0].longitude;

        // UPDATED: Changed 'ORDER BY distance ASC' to 'ORDER BY r.created_at DESC' 
        // so the newest requests are always at the top!
        // UPDATED: Added "AND r.created_at >= NOW() - INTERVAL 24 HOUR"
        // This automatically hides any broadcast older than 24 hours from the Donor Dashboard!
        const sql = `
            SELECT r.id, r.hospital_id, u.name as hospital_name, u.address as hospital_address, 
                   r.requested_blood_group, r.units_needed, r.created_at,
                   ( 6371 * acos( cos( radians(?) ) * cos( radians( u.latitude ) ) 
                   * cos( radians( u.longitude ) - radians(?) ) + sin( radians(?) ) 
                   * sin( radians( u.latitude ) ) ) ) AS distance
            FROM requests r
            JOIN users u ON r.hospital_id = u.id
            WHERE r.request_type = 'donor' 
            AND r.status = 'pending'
            AND r.created_at >= NOW() - INTERVAL 24 HOUR
            HAVING distance <= 5
            ORDER BY r.created_at DESC
        `;

        db.query(sql, [donorLat, donorLon, donorLat], (err, results) => {
            if (err) return res.status(500).json({ error: "Database error" });
            res.status(200).json(results);
        });
    });
});
// 3. HOSPITAL: Search for a Donor by Email
app.get('/api/donors/search', (req, res) => {
    const { email } = req.query;
    const sql = `SELECT id, name, email, phone, blood_group, is_verified FROM users WHERE role = 'donor' AND email = ?`;

    db.query(sql, [email], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        if (results.length === 0) return res.status(404).json({ error: "No donor found with this email." });
        res.status(200).json(results[0]);
    });
});

// 4. HOSPITAL: Verify a Donor
app.put('/api/donors/:id/verify', (req, res) => {
    const donorId = req.params.id;
    const sql = `UPDATE users SET is_verified = TRUE WHERE id = ?`;

    db.query(sql, [donorId], (err, result) => {
        if (err) return res.status(500).json({ error: "Failed to verify donor" });
        res.status(200).json({ message: "Donor successfully verified!" });
    });
});
// ==========================================
// ---------------------------------------
// 5. DONOR: Accept an urgent request
app.post('/api/urgent-requests/:id/accept', (req, res) => {
    const requestId = req.params.id;
    const { donor_id } = req.body;

    // First, get the hospital ID from the original broadcast request
    const getReqSql = `SELECT hospital_id, requested_blood_group FROM requests WHERE id = ?`;

    db.query(getReqSql, [requestId], (err, results) => {
        if (err || results.length === 0) return res.status(500).json({ error: "Request not found" });

        const originalReq = results[0];

        // Check if this donor already accepted this request (prevents spam clicking!)
        const checkSql = `SELECT * FROM requests WHERE hospital_id = ? AND assigned_to_id = ? AND request_type = 'donor_accepted'`;
        db.query(checkSql, [originalReq.hospital_id, donor_id], (err3, exists) => {
            if (exists.length > 0) return res.status(200).json({ message: "Hospital is already notified!" });

            // Insert a new record telling the hospital this specific donor is coming
            const insertSql = `
                INSERT INTO requests (hospital_id, requested_blood_group, units_needed, assigned_to_id, request_type, status)
                VALUES (?, ?, 1, ?, 'donor_accepted', 'on_the_way')
            `;
            db.query(insertSql, [originalReq.hospital_id, originalReq.requested_blood_group, donor_id], (err2, result2) => {
                if (err2) return res.status(500).json({ error: "Failed to notify hospital" });
                res.status(200).json({ message: "Hospital notified successfully!" });
            });
        });
    });
});

// 6. HOSPITAL: Get a list of donors who accepted the broadcast
app.get('/api/hospital-urgent-responses/:hospital_id', (req, res) => {
    const hospitalId = req.params.hospital_id;

    // Notice we added "r.status" to the SELECT line!
    const sql = `
        SELECT r.id, u.name as donor_name, u.phone as donor_phone, u.blood_group, r.created_at, r.status
        FROM requests r
        JOIN users u ON r.assigned_to_id = u.id
        WHERE r.hospital_id = ? AND r.request_type = 'donor_accepted'
        ORDER BY r.created_at DESC
    `;

    db.query(sql, [hospitalId], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        res.status(200).json(results);
    });
});

// 7. HOSPITAL: Mark donor arrival as complete AND close the broadcast!
app.put('/api/urgent-requests/:id/complete', (req, res) => {
    const acceptedRequestId = req.params.id;

    // Step 1: Find this specific donor's tracking row to see which hospital and blood group it was for
    const findSql = `SELECT hospital_id, requested_blood_group FROM requests WHERE id = ?`;

    db.query(findSql, [acceptedRequestId], (err, results) => {
        if (err || results.length === 0) return res.status(500).json({ error: "Request not found" });

        const hospitalId = results[0].hospital_id;
        const bloodGroup = results[0].requested_blood_group;

        // Step 2: Mark this specific donor's trip as 'completed'
        const completeDonorSql = `UPDATE requests SET status = 'completed' WHERE id = ?`;
        db.query(completeDonorSql, [acceptedRequestId], (err2) => {
            if (err2) return res.status(500).json({ error: "Failed to update donor status" });

            // Step 3: MAGIC! Close the ORIGINAL broadcast so it disappears from all other Donors' screens!
            const closeBroadcastSql = `
                UPDATE requests 
                SET status = 'completed' 
                WHERE hospital_id = ? AND requested_blood_group = ? AND request_type = 'donor' AND status = 'pending'
            `;
            db.query(closeBroadcastSql, [hospitalId, bloodGroup], (err3) => {
                res.status(200).json({ message: "Donor arrived! Broadcast successfully closed for all other donors." });
            });
        });
    });
});
// Start the Server
// --- START THE SERVER ---
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Backend server is running on port ${PORT}`);
});

