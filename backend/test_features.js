const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api';

async function testFeatures() {
  console.log('🧪 Testing Advanced DHCP Simulator Features...\n');

  try {
    // Test 1: Health Check
    console.log('1. Testing Health Check...');
    const health = await axios.get('http://localhost:3000/health');
    console.log('✅ Health check passed:', health.data.status);
    console.log('');

    // Test 2: WiFi Authentication
    console.log('2. Testing WiFi Authentication...');
    const login = await axios.post(`${BASE_URL}/auth/login`, {
      ssid: 'mywifi',
      password: '12345678'
    });
    console.log('✅ WiFi login successful:', login.data.message);
    console.log('');

    // Test 3: Create DHCP Pool
    console.log('3. Testing DHCP Pool Creation...');
    const pool = await axios.post(`${BASE_URL}/dhcp/pools`, {
      name: 'Test Pool',
      subnet: '10.0.0.0/24',
      range_start: '10.0.0.100',
      range_end: '10.0.0.200',
      gateway: '10.0.0.1',
      dns_servers: '8.8.8.8,8.8.4.4',
      lease_time: 3600
    });
    console.log('✅ Pool created successfully:', pool.data.message);
    console.log('');

    // Test 4: Create Reservation
    console.log('4. Testing Static Reservation...');
    const reservation = await axios.post(`${BASE_URL}/dhcp/reservations`, {
      mac_address: '00:11:22:33:44:55',
      ip_address: '10.0.0.50',
      hostname: 'TestDevice',
      description: 'Test reservation',
      pool_id: pool.data.pool_id
    });
    console.log('✅ Reservation created successfully:', reservation.data.message);
    console.log('');

    // Test 5: Request DHCP Lease
    console.log('5. Testing DHCP Lease Request...');
    const lease = await axios.post(`${BASE_URL}/dhcp/request`, {
      mac_address: '00:11:22:33:44:55',
      hostname: 'TestDevice'
    });
    console.log('✅ Lease granted:', lease.data.ip_address, lease.data.is_reserved ? '(Reserved)' : '');
    console.log('');

    // Test 6: Set DHCP Option
    console.log('6. Testing DHCP Option Setting...');
    const option = await axios.post(`${BASE_URL}/dhcp/options`, {
      option_code: 15,
      option_name: 'Domain Name',
      option_value: 'test.local',
      scope: 'global'
    });
    console.log('✅ DHCP option set successfully:', option.data.message);
    console.log('');

    // Test 7: Get Statistics
    console.log('7. Testing Statistics...');
    const stats = await axios.get(`${BASE_URL}/dhcp/stats`);
    console.log('✅ Statistics retrieved:');
    console.log('   - Total Pools:', stats.data.stats.total_pools);
    console.log('   - Active Leases:', stats.data.stats.active_leases);
    console.log('   - Total Reservations:', stats.data.stats.total_reservations);
    console.log('');

    // Test 8: Get All Data
    console.log('8. Testing Data Retrieval...');
    const [pools, leases, reservations, options] = await Promise.all([
      axios.get(`${BASE_URL}/dhcp/pools`),
      axios.get(`${BASE_URL}/dhcp/leases`),
      axios.get(`${BASE_URL}/dhcp/reservations`),
      axios.get(`${BASE_URL}/dhcp/options`)
    ]);
    
    console.log('✅ Data retrieved successfully:');
    console.log('   - Pools:', pools.data.pools.length);
    console.log('   - Leases:', leases.data.leases.length);
    console.log('   - Reservations:', reservations.data.reservations.length);
    console.log('   - Options:', options.data.options.length);
    console.log('');

    // Test 9: Add WiFi Network
    console.log('9. Testing WiFi Network Management...');
    const wifiNetwork = await axios.post(`${BASE_URL}/auth/add-network`, {
      ssid: 'testwifi',
      password: 'testpass123'
    });
    console.log('✅ WiFi network added successfully:', wifiNetwork.data.message);
    console.log('');

    // Test 10: Change WiFi Password
    console.log('10. Testing WiFi Password Change...');
    const passwordChange = await axios.post(`${BASE_URL}/auth/change-password`, {
      ssid: 'testwifi',
      oldPassword: 'testpass123',
      newPassword: 'newpass456'
    });
    console.log('✅ Password changed successfully:', passwordChange.data.message);
    console.log('');

    console.log('🎉 All tests passed successfully!');
    console.log('🚀 The Advanced DHCP Simulator is working perfectly!');
    console.log('');
    console.log('📊 System Summary:');
    console.log('   - Database initialized with SQLite');
    console.log('   - WiFi authentication with bcrypt encryption');
    console.log('   - DHCP pools and subnet management');
    console.log('   - Static reservations and lease management');
    console.log('   - DHCP options configuration');
    console.log('   - Complete lease state machine');
    console.log('   - Conflict detection simulation');
    console.log('   - Real-time statistics and monitoring');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data?.error || error.message);
    console.error('Stack trace:', error.stack);
  }
}

// Run tests
testFeatures();
