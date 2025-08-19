const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', '..', 'data', 'dhcp.db');

// Ensure data directory exists
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new sqlite3.Database(DB_PATH);

// Initialize database tables
const initDatabase = () => {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // DHCP Pools table
      db.run(`CREATE TABLE IF NOT EXISTS dhcp_pools (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        subnet TEXT NOT NULL,
        range_start TEXT NOT NULL,
        range_end TEXT NOT NULL,
        gateway TEXT,
        dns_servers TEXT,
        lease_time INTEGER DEFAULT 86400,
        vlan_id INTEGER,
        interface_name TEXT,
        relay_agent TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // DHCP Reservations table
      db.run(`CREATE TABLE IF NOT EXISTS dhcp_reservations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mac_address TEXT UNIQUE NOT NULL,
        client_id TEXT,
        ip_address TEXT NOT NULL,
        hostname TEXT,
        description TEXT,
        pool_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (pool_id) REFERENCES dhcp_pools (id)
      )`);

      // DHCP Leases table
      db.run(`CREATE TABLE IF NOT EXISTS dhcp_leases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mac_address TEXT NOT NULL,
        client_id TEXT,
        ip_address TEXT NOT NULL,
        hostname TEXT,
        lease_state TEXT DEFAULT 'OFFERED',
        lease_start DATETIME DEFAULT CURRENT_TIMESTAMP,
        lease_end DATETIME,
        t1_time DATETIME,
        t2_time DATETIME,
        pool_id INTEGER,
        relay_agent TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (pool_id) REFERENCES dhcp_pools (id)
      )`);

      // DHCP Options table
      db.run(`CREATE TABLE IF NOT EXISTS dhcp_options (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        option_code INTEGER NOT NULL,
        option_name TEXT NOT NULL,
        option_value TEXT NOT NULL,
        scope TEXT DEFAULT 'global',
        scope_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // WiFi Credentials table (encrypted)
      db.run(`CREATE TABLE IF NOT EXISTS wifi_credentials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ssid TEXT NOT NULL,
        encrypted_password TEXT NOT NULL,
        salt TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Activity Logs table (for comprehensive logging)
      db.run(`CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        activity_type TEXT NOT NULL,
        description TEXT NOT NULL,
        details TEXT,
        user_id TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Insert default pool if none exists
      db.get("SELECT COUNT(*) as count FROM dhcp_pools", (err, row) => {
        if (err) {
          reject(err);
          return;
        }
        
        if (row.count === 0) {
          db.run(`INSERT INTO dhcp_pools (name, subnet, range_start, range_end, gateway, dns_servers, lease_time) 
                  VALUES (?, ?, ?, ?, ?, ?, ?)`,
            ['Default Pool', '192.168.1.0/24', '192.168.1.100', '192.168.1.200', '192.168.1.1', '8.8.8.8,8.8.4.4', 86400],
            (err) => {
              if (err) reject(err);
              else resolve();
            }
          );
        } else {
          resolve();
        }
      });
    });
  });
};

// Close database connection
const closeDatabase = () => {
  db.close();
};

module.exports = {
  db,
  initDatabase,
  closeDatabase
};
