const express = require('express');
const authService = require('../services/authService');
const activityService = require('../services/activityService');

const router = express.Router();

// WiFi login
router.post('/login', async (req, res) => {
  try {
    const { ssid, password } = req.body;
    
    if (!ssid || !password) {
      return res.status(400).json({ error: 'SSID and password are required' });
    }

    const isValid = await authService.verifyWiFiCredentials(ssid, password);
    
    if (isValid) {
      // Log successful login
      try {
        await activityService.logActivity(
          'USER_LOGIN',
          `User logged in with WiFi "${ssid}"`,
          { ssid, timestamp: new Date().toISOString() }
        );
      } catch (logErr) {
        console.error('Failed to log login:', logErr);
      }
      
      res.json({ 
        success: true, 
        message: 'Login successful',
        ssid: ssid
      });
    } else {
      res.status(401).json({ 
        success: false, 
        message: 'Invalid SSID or password' 
      });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Change WiFi password
router.post('/change-password', async (req, res) => {
  try {
    const { ssid, oldPassword, newPassword } = req.body;
    
    if (!ssid || !oldPassword || !newPassword) {
      return res.status(400).json({ error: 'SSID, old password, and new password are required' });
    }

    await authService.changeWiFiPassword(ssid, oldPassword, newPassword);
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    if (error.message === 'Invalid old password') {
      res.status(401).json({ error: 'Invalid old password' });
    } else {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

// Add new WiFi network
router.post('/add-network', async (req, res) => {
  try {
    const { ssid, password } = req.body;
    
    if (!ssid || !password) {
      return res.status(400).json({ error: 'SSID and password are required' });
    }

    await authService.storeWiFiCredentials(ssid, password);
    res.json({ success: true, message: 'WiFi network added successfully' });
  } catch (error) {
    console.error('Add network error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all WiFi networks (admin only)
router.get('/networks', async (req, res) => {
  try {
    const networks = await authService.getAllWiFiCredentials();
    res.json({ networks });
  } catch (error) {
    console.error('Get networks error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete WiFi network
router.delete('/networks/:ssid', async (req, res) => {
  try {
    const { ssid } = req.params;
    await authService.deleteWiFiCredentials(ssid);
    res.json({ success: true, message: 'WiFi network deleted successfully' });
  } catch (error) {
    console.error('Delete network error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
