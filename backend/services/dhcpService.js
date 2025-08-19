const { db } = require('../models/database');
const crypto = require('crypto');
const { promisify } = require('util');
const activityService = require('./activityService');

class DHCPService {
  constructor() {
    this.leaseStates = {
      OFFERED: 'OFFERED',
      ACTIVE: 'ACTIVE',
      RENEWING: 'RENEWING',
      REBINDING: 'REBINDING',
      EXPIRED: 'EXPIRED'
    };
  }

  // Convert IP address to integer for range calculations
  ipToInt(ip) {
    return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet), 0) >>> 0;
  }

  // Convert integer back to IP address
  intToIp(int) {
    return [
      (int >>> 24) & 255,
      (int >>> 16) & 255,
      (int >>> 8) & 255,
      int & 255
    ].join('.');
  }

  // Check if IP is in range
  isIpInRange(ip, startIp, endIp) {
    const ipInt = this.ipToInt(ip);
    const startInt = this.ipToInt(startIp);
    const endInt = this.ipToInt(endIp);
    return ipInt >= startInt && ipInt <= endInt;
  }

  // Get next available IP from pool
  async getNextAvailableIP(poolId, excludeIPs = []) {
    return new Promise((resolve, reject) => {
      db.get(
        'SELECT range_start, range_end FROM dhcp_pools WHERE id = ?',
        [poolId],
        async (err, pool) => {
          if (err) {
            reject(err);
            return;
          }

          if (!pool) {
            reject(new Error('Pool not found'));
            return;
          }

          // Get all active leases and reservations for this pool
          const [leases, reservations] = await Promise.all([
            this.getActiveLeasesByPool(poolId),
            this.getReservationsByPool(poolId)
          ]);

          const usedIPs = new Set([
            ...leases.map(l => l.ip_address),
            ...reservations.map(r => r.ip_address),
            ...excludeIPs
          ]);

          let currentIP = this.ipToInt(pool.range_start);
          const endIP = this.ipToInt(pool.range_end);

          while (currentIP <= endIP) {
            const ipStr = this.intToIp(currentIP);
            if (!usedIPs.has(ipStr)) {
              resolve(ipStr);
              return;
            }
            currentIP++;
          }

          reject(new Error('No available IPs in pool'));
        }
      );
    });
  }

  // Conflict detection (ARP/Ping simulation)
  async detectIPConflict(ipAddress) {
    // In simulation, we'll use a mock conflict detection
    // In real implementation, this would call arping or ping
    return new Promise((resolve) => {
      // Simulate 5% chance of conflict for demo purposes
      const hasConflict = Math.random() < 0.05;
      setTimeout(() => resolve(hasConflict), 100);
    });
  }

  // Get DHCP options for scope
  async getDHCPOptions(scope = 'global', scopeId = null) {
    return new Promise((resolve, reject) => {
      let query = 'SELECT * FROM dhcp_options WHERE scope = ?';
      let params = [scope];

      if (scopeId) {
        query += ' AND scope_id = ?';
        params.push(scopeId);
      }

      db.all(query, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  // Create or update DHCP option
  async setDHCPOption(optionCode, optionName, optionValue, scope = 'global', scopeId = null) {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT OR REPLACE INTO dhcp_options (option_code, option_name, option_value, scope, scope_id)
         VALUES (?, ?, ?, ?, ?)`,
        [optionCode, optionName, optionValue, scope, scopeId],
        async function(err) {
          if (err) reject(err);
          else {
            // Log the activity
            try {
              await activityService.logActivity(
                'OPTION_CREATED',
                `DHCP Option ${optionCode} (${optionName}) created/updated`,
                { option_code: optionCode, option_name: optionName, option_value: optionValue, scope, scope_id: scopeId }
              );
            } catch (logErr) {
              console.error('Failed to log DHCP option creation:', logErr);
            }
            resolve(this.lastID);
          }
        }
      );
    });
  }

  // Update DHCP option
  async updateDHCPOption(optionId, optionCode, optionName, optionValue, scope = 'global', scopeId = null) {
    return new Promise((resolve, reject) => {
      db.run(
        `UPDATE dhcp_options 
         SET option_code = ?, option_name = ?, option_value = ?, scope = ?, scope_id = ?
         WHERE id = ?`,
        [optionCode, optionName, optionValue, scope, scopeId, optionId],
        function(err) {
          if (err) {
            console.error('Database error updating DHCP option:', err);
            reject(err);
            return;
          }
          
          // Return updated option
          db.get('SELECT * FROM dhcp_options WHERE id = ?', [optionId], (err, row) => {
            if (err) {
              console.error('Database error getting updated DHCP option:', err);
              reject(err);
            } else {
              resolve(row);
            }
          });
        }
      );
    });
  }

  // Delete DHCP option
  async deleteDHCPOption(optionId) {
    return new Promise((resolve, reject) => {
      db.run('DELETE FROM dhcp_options WHERE id = ?', [optionId], function(err) {
        if (err) reject(err);
        else resolve(this.changes);
      });
    });
  }

  // Create DHCP pool
  async createPool(poolData) {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO dhcp_pools (name, subnet, range_start, range_end, gateway, dns_servers, lease_time, vlan_id, interface_name, relay_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          poolData.name,
          poolData.subnet,
          poolData.range_start,
          poolData.range_end,
          poolData.gateway,
          poolData.dns_servers,
          poolData.lease_time || 86400,
          poolData.vlan_id || null,
          poolData.interface_name || null,
          poolData.relay_agent || null
        ],
        async function(err) {
          if (err) reject(err);
          else {
            // Log the activity
            try {
              await activityService.logActivity(
                'POOL_CREATED',
                `DHCP Pool "${poolData.name}" created`,
                { pool_id: this.lastID, ...poolData }
              );
            } catch (logErr) {
              console.error('Failed to log pool creation:', logErr);
            }
            resolve(this.lastID);
          }
        }
      );
    });
  }

  // Get all pools
  async getAllPools() {
    return new Promise((resolve, reject) => {
      db.all('SELECT * FROM dhcp_pools ORDER BY created_at DESC', (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  // Update pool
  async updatePool(poolId, poolData) {
    return new Promise((resolve, reject) => {
      db.run(
        `UPDATE dhcp_pools 
         SET name = ?, subnet = ?, range_start = ?, range_end = ?, gateway = ?, 
             dns_servers = ?, lease_time = ?, vlan_id = ?, interface_name = ?, relay_agent = ?
         WHERE id = ?`,
        [
          poolData.name,
          poolData.subnet,
          poolData.range_start,
          poolData.range_end,
          poolData.gateway,
          poolData.dns_servers,
          poolData.lease_time,
          poolData.vlan_id,
          poolData.interface_name || null,
          poolData.relay_agent || null,
          poolId
        ],
        async function(err) {
          if (err) {
            console.error('Database error updating pool:', err);
            reject(err);
            return;
          }
          
          // Log the activity
          try {
            await activityService.logActivity(
              'POOL_UPDATED',
              `DHCP Pool "${poolData.name}" updated`,
              { pool_id: poolId, ...poolData }
            );
          } catch (logErr) {
            console.error('Failed to log pool update:', logErr);
          }
          
          // Return updated pool
          db.get('SELECT * FROM dhcp_pools WHERE id = ?', [poolId], (err, row) => {
            if (err) {
              console.error('Database error getting updated pool:', err);
              reject(err);
            } else {
              resolve(row);
            }
          });
        }
      );
    });
  }

  // Delete pool
  async deletePool(poolId) {
    return new Promise((resolve, reject) => {
      // First get pool info for logging
      db.get('SELECT name FROM dhcp_pools WHERE id = ?', [poolId], async (err, pool) => {
        if (err) {
          reject(err);
          return;
        }
        
        // Delete the pool
        db.run('DELETE FROM dhcp_pools WHERE id = ?', [poolId], async function(err) {
          if (err) reject(err);
          else {
            // Log the activity
            try {
              await activityService.logActivity(
                'POOL_DELETED',
                `DHCP Pool "${pool?.name || 'Unknown'}" deleted`,
                { pool_id: poolId, pool_name: pool?.name }
              );
            } catch (logErr) {
              console.error('Failed to log pool deletion:', logErr);
            }
            resolve(this.changes);
          }
        });
      });
    });
  }

  // Create reservation
  async createReservation(reservationData) {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO dhcp_reservations (mac_address, client_id, ip_address, hostname, description, pool_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          reservationData.mac_address,
          reservationData.client_id || null,
          reservationData.ip_address,
          reservationData.hostname || null,
          reservationData.description || null,
          reservationData.pool_id
        ],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }

  // Update reservation
  async updateReservation(reservationId, reservationData) {
    return new Promise((resolve, reject) => {
      db.run(
        `UPDATE dhcp_reservations 
         SET mac_address = ?, client_id = ?, ip_address = ?, hostname = ?, description = ?, pool_id = ?
         WHERE id = ?`,
        [
          reservationData.mac_address,
          reservationData.client_id || null,
          reservationData.ip_address,
          reservationData.hostname || null,
          reservationData.description || null,
          reservationData.pool_id || 1,
          reservationId
        ],
        function(err) {
          if (err) {
            console.error('Database error updating reservation:', err);
            reject(err);
            return;
          }
          
          // Return updated reservation
          db.get('SELECT * FROM dhcp_reservations WHERE id = ?', [reservationId], (err, row) => {
            if (err) {
              console.error('Database error getting updated reservation:', err);
              reject(err);
            } else {
              resolve(row);
            }
          });
        }
      );
    });
  }

  // Delete reservation
  async deleteReservation(reservationId) {
    return new Promise((resolve, reject) => {
      db.run('DELETE FROM dhcp_reservations WHERE id = ?', [reservationId], function(err) {
        if (err) reject(err);
        else resolve(this.changes);
      });
    });
  }

  // Get reservations by pool
  async getReservationsByPool(poolId) {
    return new Promise((resolve, reject) => {
      db.all(
        'SELECT * FROM dhcp_reservations WHERE pool_id = ? ORDER BY created_at DESC',
        [poolId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  // Get reservation by MAC
  async getReservationByMAC(macAddress) {
    return new Promise((resolve, reject) => {
      db.get(
        'SELECT * FROM dhcp_reservations WHERE mac_address = ?',
        [macAddress],
        (err, row) => {
          if (err) reject(err);
          else resolve(row);
        }
      );
    });
  }

  // Create lease
  async createLease(leaseData) {
    const leaseTime = leaseData.lease_time || 86400;
    const t1Time = new Date(Date.now() + (leaseTime * 0.5 * 1000));
    const t2Time = new Date(Date.now() + (leaseTime * 0.875 * 1000));
    const leaseEnd = new Date(Date.now() + (leaseTime * 1000));

    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO dhcp_leases (mac_address, client_id, ip_address, hostname, lease_state, lease_start, lease_end, t1_time, t2_time, pool_id, relay_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          leaseData.mac_address,
          leaseData.client_id || null,
          leaseData.ip_address,
          leaseData.hostname || null,
          this.leaseStates.OFFERED,
          new Date(),
          leaseEnd,
          t1Time,
          t2Time,
          leaseData.pool_id,
          leaseData.relay_agent || null
        ],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }

  // Update lease state
  async updateLeaseState(leaseId, newState) {
    return new Promise((resolve, reject) => {
      db.run(
        'UPDATE dhcp_leases SET lease_state = ? WHERE id = ?',
        [newState, leaseId],
        function(err) {
          if (err) reject(err);
          else resolve(this.changes);
        }
      );
    });
  }

  // Get active leases by pool
  async getActiveLeasesByPool(poolId) {
    return new Promise((resolve, reject) => {
      db.all(
        `SELECT * FROM dhcp_leases 
         WHERE pool_id = ? AND lease_state IN (?, ?, ?)
         ORDER BY lease_start DESC`,
        [poolId, this.leaseStates.ACTIVE, this.leaseStates.RENEWING, this.leaseStates.REBINDING],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  // Get all leases
  async getAllLeases() {
    return new Promise((resolve, reject) => {
      db.all('SELECT * FROM dhcp_leases ORDER BY lease_start DESC', (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  // Process DHCP request
  async processDHCPRequest(requestData) {
    try {
      const { mac_address, client_id, hostname, relay_agent } = requestData;
      
      // Check for reservation first
      const reservation = await this.getReservationByMAC(mac_address);
      if (reservation) {
        // Use reserved IP
        const lease = await this.createLease({
          mac_address,
          client_id,
          ip_address: reservation.ip_address,
          hostname,
          pool_id: reservation.pool_id,
          relay_agent
        });
        
        await this.updateLeaseState(lease, this.leaseStates.ACTIVE);
        return {
          ip_address: reservation.ip_address,
          lease_id: lease,
          is_reserved: true
        };
      }

      // Find appropriate pool based on relay agent or default
      let poolId = 1; // Default pool
      if (relay_agent) {
        // In real implementation, you'd look up pool by relay agent
        // For now, use default pool
      }

      // Get next available IP
      const ipAddress = await this.getNextAvailableIP(poolId);
      
      // Check for conflicts
      const hasConflict = await this.detectIPConflict(ipAddress);
      if (hasConflict) {
        // Try next IP
        const nextIP = await this.getNextAvailableIP(poolId, [ipAddress]);
        if (!nextIP) {
          throw new Error('No available IPs after conflict detection');
        }
        return await this.processDHCPRequest({ ...requestData, ipAddress: nextIP });
      }

      // Create lease
      const lease = await this.createLease({
        mac_address,
        client_id,
        ip_address: ipAddress,
        hostname,
        pool_id: poolId,
        relay_agent
      });

      return {
        ip_address: ipAddress,
        lease_id: lease,
        is_reserved: false
      };
    } catch (error) {
      throw error;
    }
  }

  // Renew lease
  async renewLease(leaseId) {
    try {
      const lease = await this.getLeaseById(leaseId);
      if (!lease) {
        throw new Error('Lease not found');
      }

      // Update lease times
      const leaseTime = 86400; // Default lease time
      const t1Time = new Date(Date.now() + (leaseTime * 0.5 * 1000));
      const t2Time = new Date(Date.now() + (leaseTime * 0.875 * 1000));
      const leaseEnd = new Date(Date.now() + (leaseTime * 1000));

      await this.updateLeaseTimes(leaseId, t1Time, t2Time, leaseEnd);
      await this.updateLeaseState(leaseId, this.leaseStates.ACTIVE);

      return { success: true, lease_id: leaseId };
    } catch (error) {
      throw error;
    }
  }

  // Get lease by ID
  async getLeaseById(leaseId) {
    return new Promise((resolve, reject) => {
      db.get('SELECT * FROM dhcp_leases WHERE id = ?', [leaseId], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  // Update lease times
  async updateLeaseTimes(leaseId, t1Time, t2Time, leaseEnd) {
    return new Promise((resolve, reject) => {
      db.run(
        'UPDATE dhcp_leases SET t1_time = ?, t2_time = ?, lease_end = ? WHERE id = ?',
        [t1Time, t2Time, leaseEnd, leaseId],
        function(err) {
          if (err) reject(err);
          else resolve(this.changes);
        }
      );
    });
  }

  // Clean up expired leases
  async cleanupExpiredLeases() {
    return new Promise((resolve, reject) => {
      db.run(
        "UPDATE dhcp_leases SET lease_state = ? WHERE lease_end < datetime('now')",
        [this.leaseStates.EXPIRED],
        function(err) {
          if (err) reject(err);
          else resolve(this.changes);
        }
      );
    });
  }
}

module.exports = new DHCPService();
