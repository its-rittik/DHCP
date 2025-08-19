const bcrypt = require('bcryptjs');
const { db } = require('../models/database');
const activityService = require('./activityService');

class AuthService {
  constructor() {
    this.algorithm = 'aes-256-cbc';
    this.secretKey = process.env.ENCRYPTION_KEY || 'your-secret-key-32-chars-long!!';
  }

  // Generate salt and hash password
  async hashPassword(password) {
    const saltRounds = 12;
    const salt = await bcrypt.genSalt(saltRounds);
    const hash = await bcrypt.hash(password, salt);
    return { hash, salt };
  }

  // Verify password
  async verifyPassword(password, hash) {
    return await bcrypt.compare(password, hash);
  }

  // Encrypt sensitive data
  encryptData(data) {
    const crypto = require('crypto');
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher(this.algorithm, this.secretKey);
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return {
      encrypted,
      iv: iv.toString('hex')
    };
  }

  // Decrypt sensitive data
  decryptData(encryptedData, iv) {
    const crypto = require('crypto');
    const decipher = crypto.createDecipher(this.algorithm, this.secretKey);
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  // Store WiFi credentials
  async storeWiFiCredentials(ssid, password) {
    try {
      // Check if SSID already exists
      const existing = await this.getWiFiCredentials(ssid);
      if (existing) {
        // Update existing
        const { hash, salt } = await this.hashPassword(password);
        return new Promise(async (resolve, reject) => {
          db.run(
            'UPDATE wifi_credentials SET encrypted_password = ?, salt = ? WHERE ssid = ?',
            [hash, salt, ssid],
            async function(err) {
              if (err) reject(err);
              else {
                // Log the activity
                try {
                  await activityService.logActivity(
                    'WIFI_PASSWORD_CHANGED',
                    `WiFi password changed for "${ssid}"`,
                    { ssid }
                  );
                } catch (logErr) {
                  console.error('Failed to log WiFi password change:', logErr);
                }
                resolve(this.changes);
              }
            }
          );
        });
      } else {
        // Create new
        const { hash, salt } = await this.hashPassword(password);
        return new Promise(async (resolve, reject) => {
          db.run(
            'INSERT INTO wifi_credentials (ssid, encrypted_password, salt) VALUES (?, ?, ?)',
            [ssid, hash, salt],
            async function(err) {
              if (err) reject(err);
              else {
                // Log the activity
                try {
                  await activityService.logActivity(
                    'WIFI_ADDED',
                    `WiFi network "${ssid}" added`,
                    { ssid }
                  );
                } catch (logErr) {
                  console.error('Failed to log WiFi addition:', logErr);
                }
                resolve(this.lastID);
              }
            }
          );
        });
      }
    } catch (error) {
      throw error;
    }
  }

  // Get WiFi credentials
  async getWiFiCredentials(ssid) {
    return new Promise((resolve, reject) => {
      db.get(
        'SELECT * FROM wifi_credentials WHERE ssid = ?',
        [ssid],
        (err, row) => {
          if (err) reject(err);
          else resolve(row);
        }
      );
    });
  }

  // Verify WiFi credentials
  async verifyWiFiCredentials(ssid, password) {
    try {
      const credentials = await this.getWiFiCredentials(ssid);
      if (!credentials) {
        return false;
      }

      return await this.verifyPassword(password, credentials.encrypted_password);
    } catch (error) {
      console.error('Error verifying WiFi credentials:', error);
      return false;
    }
  }

  // Initialize default WiFi credentials
  async initializeDefaultCredentials() {
    try {
      const defaultSSID = 'mywifi';
      const defaultPassword = '12345678';
      
      const existing = await this.getWiFiCredentials(defaultSSID);
      if (!existing) {
        await this.storeWiFiCredentials(defaultSSID, defaultPassword);
        console.log('Default WiFi credentials initialized');
      }
    } catch (error) {
      console.error('Error initializing default credentials:', error);
    }
  }

  // Get all WiFi credentials (for admin purposes)
  async getAllWiFiCredentials() {
    return new Promise((resolve, reject) => {
      db.all('SELECT ssid, created_at FROM wifi_credentials ORDER BY created_at DESC', (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  // Delete WiFi credentials
  async deleteWiFiCredentials(ssid) {
    return new Promise((resolve, reject) => {
      db.run(
        'DELETE FROM wifi_credentials WHERE ssid = ?',
        [ssid],
        function(err) {
          if (err) reject(err);
          else resolve(this.changes);
        }
      );
    });
  }

  // Change WiFi password
  async changeWiFiPassword(ssid, oldPassword, newPassword) {
    try {
      // Verify old password first
      const isValid = await this.verifyWiFiCredentials(ssid, oldPassword);
      if (!isValid) {
        throw new Error('Invalid old password');
      }

      // Store new password
      await this.storeWiFiCredentials(ssid, newPassword);
      return true;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = new AuthService();
