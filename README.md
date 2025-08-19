# Advanced DHCP Simulator

A comprehensive DHCP server simulation with advanced features including static reservations, multiple pools, lease state management, and encrypted WiFi authentication.

## Features

### 🔐 Encrypted WiFi Authentication
- **Secure Storage**: WiFi credentials are encrypted using bcrypt with salt
- **Default Credentials**: Pre-configured with SSID: `mywifi` and password: `12345678`
- **Password Management**: Change passwords, add new networks, delete networks
- **Encryption**: Uses industry-standard bcrypt hashing for password security

### 🏊 DHCP Pools & Subnets
- **Multiple Networks**: Support for multiple subnets (e.g., 192.168.1.0/24, 10.0.0.0/24)
- **Flexible Configuration**: Customizable IP ranges, gateways, DNS servers
- **VLAN Support**: Optional VLAN ID binding
- **Relay Agent**: Support for DHCP relay agents (giaddr)
- **Interface Binding**: Bind pools to specific network interfaces

### 📋 Static Reservations
- **MAC Address Binding**: Bind specific MAC addresses to fixed IP addresses
- **Client ID Support**: Alternative to MAC address for identification
- **Priority**: Reservations take precedence over dynamic pools
- **Hostname & Description**: Additional metadata for reservations

### ⏰ Lease State Machine
- **Complete Lifecycle**: OFFERED → ACTIVE → RENEWING → REBINDING → EXPIRED
- **Timer Management**: T1 (50% of lease) and T2 (87.5% of lease) tracking
- **Automatic Cleanup**: Expired lease management
- **Manual State Control**: Admin can manually change lease states

### ⚙️ DHCP Options Management
- **Global Options**: Apply to all clients
- **Pool-Level Options**: Override global options for specific pools
- **Reservation-Level Options**: Client-specific option overrides
- **Common Options**: Pre-configured for subnet mask, router, DNS, domain, lease time, server ID

### 🚨 Conflict Detection
- **IP Conflict Prevention**: Simulated ARP/ping conflict detection
- **Automatic Fallback**: Skip conflicting IPs and select next available
- **Real Implementation Ready**: Easy to replace with actual arping/ping calls

### 💾 Persistence & Database
- **SQLite Database**: Lightweight, file-based storage
- **Complete History**: All leases, reservations, and options stored
- **Restart Survival**: Configuration persists across server restarts
- **Data Integrity**: Foreign key relationships and constraints

### 🌐 Web Dashboard
- **Modern UI**: Responsive, professional interface
- **Real-time Updates**: Auto-refresh every 10 seconds
- **Tabbed Interface**: Organized by functionality
- **Statistics Dashboard**: Real-time system overview
- **Mobile Responsive**: Works on all device sizes

## Installation

### Prerequisites
- Node.js 16+ 
- npm or yarn

### Setup
1. **Clone the repository**
```bash
   git clone <repository-url>
   cd dhcp-simulation
   ```

2. **Install dependencies**
```bash
cd backend
npm install
   ```

3. **Start the server**
   ```bash
   npm start
   # or
node app.js
   ```

4. **Access the dashboard**
   - Open `frontend/index.html` in your browser
   - Or serve it with a local web server

## Usage

### WiFi Authentication
1. **Default Login**: Use SSID `mywifi` and password `12345678`
2. **Add Networks**: Create new WiFi networks with encrypted passwords
3. **Change Passwords**: Update existing network credentials
4. **Manage Networks**: View and delete WiFi networks

### DHCP Management

#### Creating Pools
1. Navigate to "DHCP Pools" tab
2. Fill in pool details:
   - **Name**: Descriptive pool name
   - **Subnet**: Network address (e.g., 192.168.1.0/24)
   - **Range Start/End**: IP address range
   - **Gateway**: Default gateway
   - **DNS Servers**: Comma-separated DNS servers
   - **Lease Time**: Duration in seconds
   - **VLAN ID**: Optional VLAN binding

#### Managing Reservations
1. Go to "Reservations" tab
2. Create static bindings:
   - **MAC Address**: Client hardware address
   - **IP Address**: Fixed IP to assign
   - **Hostname**: Optional client name
   - **Description**: Optional notes
   - **Pool**: Select target DHCP pool

#### Monitoring Leases
1. View "Leases" tab for current assignments
2. **Lease States**:
   - **OFFERED**: IP offered, waiting for client acceptance
   - **ACTIVE**: Client using IP address
   - **RENEWING**: Client renewing lease (T1 timer)
   - **REBINDING**: Client rebinding lease (T2 timer)
   - **EXPIRED**: Lease has expired

#### DHCP Options
1. Access "DHCP Options" tab
2. **Common Options**:
   - **Option 1**: Subnet Mask
   - **Option 3**: Router/Gateway
   - **Option 6**: DNS Servers
   - **Option 15**: Domain Name
   - **Option 51**: Lease Time
   - **Option 54**: Server Identifier

## API Endpoints

### Authentication
- `POST /api/auth/login` - WiFi authentication
- `POST /api/auth/change-password` - Change WiFi password
- `POST /api/auth/add-network` - Add new WiFi network
- `GET /api/auth/networks` - List all WiFi networks
- `DELETE /api/auth/networks/:ssid` - Delete WiFi network

### DHCP Management
- `GET /api/dhcp/stats` - System statistics
- `GET /api/dhcp/pools` - List DHCP pools
- `POST /api/dhcp/pools` - Create new pool
- `GET /api/dhcp/leases` - List all leases
- `POST /api/dhcp/request` - Request new lease
- `POST /api/dhcp/renew/:id` - Renew lease
- `GET /api/dhcp/reservations` - List reservations
- `POST /api/dhcp/reservations` - Create reservation
- `GET /api/dhcp/options` - List DHCP options
- `POST /api/dhcp/options` - Set DHCP option
- `POST /api/dhcp/cleanup` - Cleanup expired leases

## Database Schema

### Tables
- **dhcp_pools**: DHCP pool configurations
- **dhcp_reservations**: Static IP reservations
- **dhcp_leases**: Active and expired leases
- **dhcp_options**: DHCP option configurations
- **wifi_credentials**: Encrypted WiFi network credentials

### Key Relationships
- Reservations belong to pools
- Leases reference pools
- Options can be global, pool-specific, or reservation-specific

## Security Features

### Password Encryption
- **bcrypt Hashing**: Industry-standard password hashing
- **Salt Generation**: Unique salt per password
- **Configurable Rounds**: 12 rounds by default (high security)

### Data Protection
- **Encrypted Storage**: Sensitive data encrypted at rest
- **Input Validation**: Server-side validation of all inputs
- **SQL Injection Protection**: Parameterized queries

## Configuration

### Environment Variables
- `ENCRYPTION_KEY`: 32-character encryption key (optional)
- `PORT`: Server port (default: 3000)

### Default Settings
- **Default Pool**: 192.168.1.0/24 with range 192.168.1.100-200
- **Default Gateway**: 192.168.1.1
- **Default DNS**: 8.8.8.8, 8.8.4.4
- **Default Lease Time**: 86400 seconds (24 hours)

## Development

### Project Structure
```
dhcp-simulation/
├── backend/
│   ├── models/          # Database models
│   ├── services/        # Business logic
│   ├── routes/          # API endpoints
│   └── app.js          # Main application
├── frontend/
│   ├── css/            # Stylesheets
│   ├── js/             # JavaScript
│   └── index.html      # Main interface
├── data/               # SQLite database
└── logs/               # Application logs
```

### Adding New Features
1. **Backend**: Add service methods and API endpoints
2. **Frontend**: Create UI components and JavaScript functions
3. **Database**: Update schema if needed
4. **Testing**: Verify functionality and error handling

## Troubleshooting

### Common Issues
1. **Database Errors**: Ensure data directory is writable
2. **Port Conflicts**: Change PORT environment variable
3. **Dependencies**: Run `npm install` in backend directory
4. **Permissions**: Check file permissions for database and logs

### Logs
- Check console output for error messages
- Database errors logged to console
- Frontend errors in browser developer tools

## Future Enhancements

### Planned Features
- **LDAP Integration**: Enterprise authentication
- **RADIUS Support**: Network access control
- **IPv6 Support**: Dual-stack DHCP
- **High Availability**: Clustered DHCP servers
- **Monitoring**: SNMP and metrics collection
- **Backup/Restore**: Configuration backup tools

### Real-World Deployment
- **Linux Integration**: Replace simulation with real DHCP server
- **Network Integration**: Actual network interface binding
- **Performance Optimization**: Connection pooling and caching
- **Security Hardening**: TLS, authentication, rate limiting

## License

This project is licensed under the ISC License.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## Support

For issues and questions:
1. Check the troubleshooting section
2. Review the API documentation
3. Check existing issues
4. Create a new issue with detailed information"# DHCP" 
"# DHCP" 
