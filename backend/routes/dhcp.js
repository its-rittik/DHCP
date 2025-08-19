const express = require('express');
const dhcpService = require('../services/dhcpService');
const { db } = require('../models/database');
const activityService = require('../services/activityService');

const router = express.Router();

// Get current leases
router.get('/leases', async (req, res) => {
  try {
    const leases = await dhcpService.getAllLeases();
    res.json({ leases });
  } catch (error) {
    console.error('Error fetching leases:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all activities (for comprehensive logging)
router.get('/activities', async (req, res) => {
  try {
    const { limit = 100, type } = req.query;
    let activities;
    
    if (type) {
      activities = await activityService.getActivitiesByType(type, parseInt(limit));
    } else {
      activities = await activityService.getAllActivities(parseInt(limit));
    }
    
    res.json({ activities });
  } catch (error) {
    console.error('Error fetching activities:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get DHCP logs (simulated)
router.get('/logs', async (req, res) => {
  try {
    const leases = await dhcpService.getAllLeases();
    const logs = leases.map(lease => {
      const timestamp = new Date(lease.created_at).toISOString();
      return `${timestamp} - ${lease.mac_address} → ${lease.ip_address} (${lease.lease_state})`;
    });
    res.json({ logs });
  } catch (error) {
    console.error('Error fetching logs:', error);
    res.status(500).json({ error: error.message });
  }
});

// Process DHCP request
router.post('/request', async (req, res) => {
  try {
    const { mac_address, client_id, hostname, relay_agent } = req.body;
    
    if (!mac_address) {
      return res.status(400).json({ error: 'MAC address is required' });
    }

    const result = await dhcpService.processDHCPRequest({
      mac_address,
      client_id,
      hostname,
      relay_agent
    });

    res.json(result);
  } catch (error) {
    console.error('Error processing DHCP request:', error);
    res.status(500).json({ error: error.message });
  }
});

// Renew lease
router.post('/renew/:leaseId', async (req, res) => {
  try {
    const { leaseId } = req.params;
    const result = await dhcpService.renewLease(parseInt(leaseId));
    res.json(result);
  } catch (error) {
    console.error('Error renewing lease:', error);
    res.status(500).json({ error: error.message });
  }
});

// Release lease
router.post('/leases/:leaseId/release', async (req, res) => {
  try {
    const { leaseId } = req.params;
    await dhcpService.updateLeaseState(parseInt(leaseId), 'RELEASED');
    res.json({ success: true, message: 'Lease released successfully' });
  } catch (error) {
    console.error('Error releasing lease:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all DHCP pools
router.get('/pools', async (req, res) => {
  try {
    const pools = await dhcpService.getAllPools();
    res.json({ pools });
  } catch (error) {
    console.error('Error fetching pools:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create new DHCP pool
router.post('/pools', async (req, res) => {
  try {
    const poolData = req.body;
    
    if (!poolData.name || !poolData.subnet || !poolData.range_start || !poolData.range_end) {
      return res.status(400).json({ error: 'Pool name, subnet, range_start, and range_end are required' });
    }

    const poolId = await dhcpService.createPool(poolData);
    res.json({ success: true, pool_id: poolId, message: 'Pool created successfully' });
  } catch (error) {
    console.error('Error creating pool:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update pool
router.put('/pools/:poolId', async (req, res) => {
  try {
    const { poolId } = req.params;
    const poolData = req.body;
    
    console.log('Updating pool:', poolId, 'with data:', poolData);
    
    if (!poolData.name || !poolData.subnet || !poolData.range_start || !poolData.range_end) {
      return res.status(400).json({ error: 'Pool name, subnet, range_start, and range_end are required' });
    }

    const updatedPool = await dhcpService.updatePool(parseInt(poolId), poolData);
    res.json({ success: true, pool: updatedPool, message: 'Pool updated successfully' });
  } catch (error) {
    console.error('Error updating pool:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// Delete pool
router.delete('/pools/:poolId', async (req, res) => {
  try {
    const { poolId } = req.params;
    await dhcpService.deletePool(parseInt(poolId));
    res.json({ success: true, message: 'Pool deleted successfully' });
  } catch (error) {
    console.error('Error deleting pool:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get reservations by pool
router.get('/pools/:poolId/reservations', async (req, res) => {
  try {
    const { poolId } = req.params;
    const reservations = await dhcpService.getReservationsByPool(parseInt(poolId));
    res.json({ reservations });
  } catch (error) {
    console.error('Error fetching reservations:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create reservation
router.post('/reservations', async (req, res) => {
  try {
    const reservationData = req.body;
    
    if (!reservationData.mac_address || !reservationData.ip_address) {
      return res.status(400).json({ error: 'MAC address and IP address are required' });
    }

    // Set default pool_id if not provided
    if (!reservationData.pool_id) {
      reservationData.pool_id = 1;
    }

    const reservationId = await dhcpService.createReservation(reservationData);
    res.json({ success: true, reservation_id: reservationId, message: 'Reservation created successfully' });
  } catch (error) {
    console.error('Error creating reservation:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update reservation
router.put('/reservations/:reservationId', async (req, res) => {
  try {
    const { reservationId } = req.params;
    const reservationData = req.body;
    
    if (!reservationData.mac_address || !reservationData.ip_address) {
      return res.status(400).json({ error: 'MAC address and IP address are required' });
    }

    const updatedReservation = await dhcpService.updateReservation(parseInt(reservationId), reservationData);
    res.json({ success: true, reservation: updatedReservation, message: 'Reservation updated successfully' });
  } catch (error) {
    console.error('Error updating reservation:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete reservation
router.delete('/reservations/:reservationId', async (req, res) => {
  try {
    const { reservationId } = req.params;
    await dhcpService.deleteReservation(parseInt(reservationId));
    res.json({ success: true, message: 'Reservation deleted successfully' });
  } catch (error) {
    console.error('Error deleting reservation:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get DHCP options
router.get('/options', async (req, res) => {
  try {
    const { scope, scope_id } = req.query;
    const options = await dhcpService.getDHCPOptions(scope, scope_id ? parseInt(scope_id) : null);
    res.json({ options });
  } catch (error) {
    console.error('Error fetching options:', error);
    res.status(500).json({ error: error.message });
  }
});

// Set DHCP option
router.post('/options', async (req, res) => {
  try {
    const { option_code, option_name, option_value, scope, scope_id } = req.body;
    
    if (!option_code || !option_name || !option_value) {
      return res.status(400).json({ error: 'Option code, name, and value are required' });
    }

    const optionId = await dhcpService.setDHCPOption(
      parseInt(option_code),
      option_name,
      option_value,
      scope || 'global',
      scope_id ? parseInt(scope_id) : null
    );
    
    res.json({ success: true, option_id: optionId, message: 'Option set successfully' });
  } catch (error) {
    console.error('Error setting option:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update DHCP option
router.put('/options/:optionId', async (req, res) => {
  try {
    const { optionId } = req.params;
    const { option_code, option_name, option_value, scope, scope_id } = req.body;
    
    console.log('Updating DHCP option:', optionId, 'with data:', req.body);
    
    if (!option_code || !option_name || !option_value) {
      return res.status(400).json({ error: 'Option code, name, and value are required' });
    }

    const updatedOption = await dhcpService.updateDHCPOption(
      parseInt(optionId),
      parseInt(option_code),
      option_name,
      option_value,
      scope || 'global',
      scope_id ? parseInt(scope_id) : null
    );
    
    res.json({ success: true, option: updatedOption, message: 'Option updated successfully' });
  } catch (error) {
    console.error('Error updating option:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// Delete DHCP option
router.delete('/options/:optionId', async (req, res) => {
  try {
    const { optionId } = req.params;
    await dhcpService.deleteDHCPOption(parseInt(optionId));
    res.json({ success: true, message: 'Option deleted successfully' });
  } catch (error) {
    console.error('Error deleting option:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get lease statistics
router.get('/stats', async (req, res) => {
  try {
    const [pools, leases, reservations] = await Promise.all([
      dhcpService.getAllPools(),
      dhcpService.getAllLeases(),
      db.all('SELECT COUNT(*) as count FROM dhcp_reservations')
    ]);

    const stats = {
      total_pools: pools.length,
      total_leases: leases.length,
      active_leases: leases.filter(l => l.lease_state === 'ACTIVE').length,
      expired_leases: leases.filter(l => l.lease_state === 'EXPIRED').length,
      total_reservations: reservations[0].count,
      lease_states: leases.reduce((acc, lease) => {
        acc[lease.lease_state] = (acc[lease.lease_state] || 0) + 1;
        return acc;
      }, {})
    };

    res.json({ stats });
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: error.message });
  }
});

// Clean up expired leases
router.post('/cleanup', async (req, res) => {
  try {
    const cleanedCount = await dhcpService.cleanupExpiredLeases();
    res.json({ success: true, cleaned_count: cleanedCount, message: 'Cleanup completed' });
  } catch (error) {
    console.error('Error during cleanup:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get lease by ID
router.get('/leases/:leaseId', async (req, res) => {
  try {
    const { leaseId } = req.params;
    const lease = await dhcpService.getLeaseById(parseInt(leaseId));
    
    if (!lease) {
      return res.status(404).json({ error: 'Lease not found' });
    }
    
    res.json({ lease });
  } catch (error) {
    console.error('Error fetching lease:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update lease state
router.put('/leases/:leaseId/state', async (req, res) => {
  try {
    const { leaseId } = req.params;
    const { state } = req.body;
    
    if (!state) {
      return res.status(400).json({ error: 'New state is required' });
    }

    const result = await dhcpService.updateLeaseState(parseInt(leaseId), state);
    res.json({ success: true, changes: result, message: 'Lease state updated' });
  } catch (error) {
    console.error('Error updating lease state:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get reservations by MAC
router.get('/reservations/mac/:macAddress', async (req, res) => {
  try {
    const { macAddress } = req.params;
    const reservation = await dhcpService.getReservationByMAC(macAddress);
    
    if (!reservation) {
      return res.status(404).json({ error: 'Reservation not found' });
    }
    
    res.json({ reservation });
  } catch (error) {
    console.error('Error fetching reservation:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
