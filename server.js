const express = require('express');
const session = require('express-session');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const db = new sqlite3.Database('./database.sqlite');

// Admin Credentials (Change these!)
const ADMIN_USER = 'admin';
const ADMIN_PASS = 'password123';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: 'super-secret-key',
  resave: false,
  saveUninitialized: false
}));

// Initialize Database Tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    latitude REAL,
    longitude REAL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY,
    redirect_url TEXT
  )`);

  // Set default redirect URL if none exists
  db.run(`INSERT OR IGNORE INTO settings (id, redirect_url) VALUES (1, 'https://google.com')`);
});

// Middleware to protect admin routes
function checkAuth(req, res, next) {
  if (req.session.authenticated) {
    return next();
  }
  res.status(401).json({ error: 'Unauthorized' });
}

// 1. Save Location & Return Redirect URL
app.post('/api/location', (req, res) => {
  const { latitude, longitude } = req.body;
  db.run(`INSERT INTO locations (latitude, longitude) VALUES (?, ?)`, [latitude, longitude], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    
    db.get(`SELECT redirect_url FROM settings WHERE id = 1`, (err, row) => {
      res.json({ redirectUrl: row ? row.redirect_url : 'https://google.com' });
    });
  });
});

// 2. Admin Login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    req.session.authenticated = true;
    res.json({ success: true });
  } else {
    res.status(401).json({ success: false, message: 'Invalid credentials' });
  }
});

// 3. Get Saved Locations (Protected)
app.get('/api/locations', checkAuth, (req, res) => {
  db.all(`SELECT * FROM locations ORDER BY timestamp DESC`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// 4. Get & Update Redirect URL (Protected)
app.get('/api/settings', checkAuth, (req, res) => {
  db.get(`SELECT redirect_url FROM settings WHERE id = 1`, (err, row) => {
    res.json({ redirectUrl: row.redirect_url });
  });
});

app.post('/api/settings', checkAuth, (req, res) => {
  const { url } = req.body;
  db.run(`UPDATE settings SET redirect_url = ? WHERE id = 1`, [url], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// Logout
app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

app.listen(3000, () => console.log('Server running on http://localhost:3000'));
