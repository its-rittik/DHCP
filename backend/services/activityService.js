const { db } = require('../models/database');

class ActivityService {
  constructor() {
    this.activityTypes = {
      POOL_CREATED: 'POOL_CREATED',
      POOL_UPDATED: 'POOL_UPDATED',
      POOL_DELETED: 'POOL_DELETED',
      RESERVATION_CREATED: 'RESERVATION_CREATED',
      RESERVATION_UPDATED: 'RESERVATION_UPDATED',
      RESERVATION_DELETED: 'RESERVATION_DELETED',
      OPTION_CREATED: 'OPTION_CREATED',
      OPTION_UPDATED: 'OPTION_UPDATED',
      OPTION_DELETED: 'OPTION_DELETED',
      WIFI_ADDED: 'WIFI_ADDED',
      WIFI_PASSWORD_CHANGED: 'WIFI_PASSWORD_CHANGED',
      WIFI_DELETED: 'WIFI_DELETED',
      USER_LOGIN: 'USER_LOGIN',
      LEASE_CREATED: 'LEASE_CREATED',
      LEASE_RENEWED: 'LEASE_RENEWED',
      LEASE_RELEASED: 'LEASE_RELEASED',
      LEASE_EXPIRED: 'LEASE_EXPIRED',
      SYSTEM_STARTUP: 'SYSTEM_STARTUP',
      SYSTEM_SHUTDOWN: 'SYSTEM_SHUTDOWN'
    };
  }

  // Log an activity
  async logActivity(type, description, details = {}, userId = null) {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO activity_logs (activity_type, description, details, user_id, timestamp)
         VALUES (?, ?, ?, ?, ?)`,
        [
          type,
          description,
          JSON.stringify(details),
          userId,
          new Date().toISOString()
        ],
        function(err) {
          if (err) {
            console.error('Error logging activity:', err);
            reject(err);
          } else {
            resolve(this.lastID);
          }
        }
      );
    });
  }

  // Get all activities (for leases tab)
  async getAllActivities(limit = 100) {
    return new Promise((resolve, reject) => {
      db.all(
        `SELECT * FROM activity_logs 
         ORDER BY timestamp DESC 
         LIMIT ?`,
        [limit],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  // Get activities by type
  async getActivitiesByType(type, limit = 50) {
    return new Promise((resolve, reject) => {
      db.all(
        `SELECT * FROM activity_logs 
         WHERE activity_type = ? 
         ORDER BY timestamp DESC 
         LIMIT ?`,
        [type, limit],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  // Get recent activities for dashboard
  async getRecentActivities(limit = 20) {
    return new Promise((resolve, reject) => {
      db.all(
        `SELECT * FROM activity_logs 
         ORDER BY timestamp DESC 
         LIMIT ?`,
        [limit],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  // Clean up old activities (keep last 1000)
  async cleanupOldActivities() {
    return new Promise((resolve, reject) => {
      db.run(
        `DELETE FROM activity_logs 
         WHERE id NOT IN (
           SELECT id FROM activity_logs 
           ORDER BY timestamp DESC 
           LIMIT 1000
         )`,
        function(err) {
          if (err) reject(err);
          else resolve(this.changes);
        }
      );
    });
  }
}

module.exports = new ActivityService();
