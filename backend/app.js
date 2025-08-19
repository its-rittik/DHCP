const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { initDatabase } = require('./models/database');
const authService = require('./services/authService');
const activityService = require('./services/activityService');

const dhcpRoutes = require('./routes/dhcp');
const authRoutes = require('./routes/auth');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());

// Initialize database and services
async function initializeApp() {
  try {
    await initDatabase();
    await authService.initializeDefaultCredentials();
    
    // Log system startup
    try {
      await activityService.logActivity(
        'SYSTEM_STARTUP',
        'DHCP Simulator system started',
        { timestamp: new Date().toISOString(), version: '1.0.0' }
      );
    } catch (logErr) {
      console.error('Failed to log system startup:', logErr);
    }
    
    console.log('Database and services initialized successfully');
  } catch (error) {
    console.error('Failed to initialize app:', error);
    process.exit(1);
  }
}

app.use('/api/dhcp', dhcpRoutes);
app.use('/api/auth', authRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: err.message || 'Something went wrong'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Initialize and start server
initializeApp().then(() => {
  app.listen(PORT, () => {
    console.log(`Backend running on http://localhost:${PORT}`);
  });
}).catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
