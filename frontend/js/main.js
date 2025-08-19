// Advanced DHCP Simulator Frontend
// Connects to backend APIs for full DHCP management

class DHCPSimulator {
    constructor() {
        this.apiBase = 'http://localhost:3000/api';
        this.currentTab = 'overview';
        this.isAuthenticated = false;
        this.authToken = null;
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.checkBackendHealth();
        this.loadDefaultCredentials();
    }
    
    setupEventListeners() {
        // Login form
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.authenticateWiFi();
        });
        
        // Logout button
        document.getElementById('logoutBtn').addEventListener('click', () => {
            this.logout();
        });
        
        // Navigation tabs
        document.querySelectorAll('.nav-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                this.switchTab(e.target.dataset.tab);
            });
        });
        
        // Action buttons
        document.getElementById('addPoolBtn').addEventListener('click', () => {
            this.showAddPoolModal();
        });
        
        document.getElementById('addReservationBtn').addEventListener('click', () => {
            this.showAddReservationModal();
        });
        
        document.getElementById('addOptionBtn').addEventListener('click', () => {
            this.showAddOptionModal();
        });
        
        document.getElementById('addWifiBtn').addEventListener('click', () => {
            this.showAddWifiModal();
        });
        
        document.getElementById('refreshLeasesBtn').addEventListener('click', () => {
            this.loadLeases();
        });
        
        document.getElementById('cleanupLeasesBtn').addEventListener('click', () => {
            this.cleanupExpiredLeases();
        });
        
        // Modal close
        document.getElementById('modalClose').addEventListener('click', () => {
            this.hideModal();
        });
        
        // Click outside modal to close
        document.getElementById('modalOverlay').addEventListener('click', (e) => {
            if (e.target.id === 'modalOverlay') {
                this.hideModal();
            }
        });
    }
    
    loadDefaultCredentials() {
        document.getElementById('ssid').value = 'mywifi';
        document.getElementById('password').value = '12345678';
    }
    
    async checkBackendHealth() {
        try {
            const response = await fetch(`${this.apiBase.replace('/api', '')}/health`);
            if (response.ok) {
                console.log('Backend is healthy');
            } else {
                console.error('Backend health check failed');
            }
        } catch (error) {
            console.error('Cannot connect to backend:', error);
        }
    }
    
    async authenticateWiFi() {
        const ssid = document.getElementById('ssid').value;
        const password = document.getElementById('password').value;
        
        try {
            const response = await fetch(`${this.apiBase}/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ ssid, password })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.isAuthenticated = true;
                this.authToken = data.token || 'authenticated';
                this.showDashboard();
                this.loadDashboardData();
            } else {
                this.showError('Authentication failed: ' + (data.message || 'Invalid credentials'));
            }
        } catch (error) {
            this.showError('Connection error: ' + error.message);
        }
    }
    
    showDashboard() {
        document.getElementById('loginSection').style.display = 'none';
        document.getElementById('dashboardSection').style.display = 'block';
    }
    
    logout() {
        this.isAuthenticated = false;
        this.authToken = null;
        document.getElementById('dashboardSection').style.display = 'none';
        document.getElementById('loginSection').style.display = 'flex';
        this.loadDefaultCredentials();
    }
    
    switchTab(tabName) {
        // Hide all tabs
        document.querySelectorAll('.tab-content').forEach(tab => {
            tab.classList.remove('active');
        });
        
        // Remove active class from all nav tabs
        document.querySelectorAll('.nav-tab').forEach(tab => {
            tab.classList.remove('active');
        });
        
        // Show selected tab
        document.getElementById(tabName + 'Tab').classList.add('active');
        
        // Add active class to selected nav tab
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
        
        this.currentTab = tabName;
        
        // Load tab-specific data
        switch (tabName) {
            case 'overview':
                this.loadOverviewData();
                break;
            case 'pools':
                this.loadPools();
                break;
            case 'leases':
                this.loadLeases();
                break;
            case 'reservations':
                this.loadReservations();
                break;
            case 'options':
                this.loadOptions();
                break;
            case 'wifi':
                this.loadWifiNetworks();
                break;
        }
    }
    
    async loadDashboardData() {
        await Promise.all([
            this.loadOverviewData(),
            this.loadPools(),
            this.loadLeases(),
            this.loadReservations(),
            this.loadOptions(),
            this.loadWifiNetworks()
        ]);
    }
    
    async loadOverviewData() {
        try {
            // Get pools, leases, reservations, and WiFi networks for stats
            const [poolsResponse, leasesResponse, reservationsResponse, wifiResponse] = await Promise.all([
                fetch(`${this.apiBase}/dhcp/pools`),
                fetch(`${this.apiBase}/dhcp/leases`),
                fetch(`${this.apiBase}/dhcp/reservations`),
                fetch(`${this.apiBase}/auth/networks`)
            ]);
            
            let totalPools = 0;
            let activeLeases = 0;
            let totalReservations = 0;
            let wifiNetworks = 0;
            
            if (poolsResponse.ok) {
                const pools = await poolsResponse.json();
                totalPools = pools.pools ? pools.pools.length : 0;
            }
            
            if (leasesResponse.ok) {
                const leases = await leasesResponse.json();
                activeLeases = leases.leases ? leases.leases.length : 0;
            }
            
            if (reservationsResponse.ok) {
                const reservations = await reservationsResponse.json();
                totalReservations = reservations.reservations ? reservations.reservations.length : 0;
            }
            
            if (wifiResponse.ok) {
                const wifi = await wifiResponse.json();
                wifiNetworks = wifi.networks ? wifi.networks.length : 0;
            }
            
            // Update stats display
            document.getElementById('totalPools').textContent = totalPools;
            document.getElementById('activeLeases').textContent = activeLeases;
            document.getElementById('totalReservations').textContent = totalReservations;
            document.getElementById('wifiNetworks').textContent = wifiNetworks;
            
            // Update activity log with recent activity
            this.updateActivityLog([
                { timestamp: new Date().toISOString(), message: 'Dashboard loaded successfully' },
                { timestamp: new Date().toISOString(), message: `Found ${totalPools} DHCP pools` },
                { timestamp: new Date().toISOString(), message: `Found ${activeLeases} active leases` },
                { timestamp: new Date().toISOString(), message: `Found ${totalReservations} reservations` },
                { timestamp: new Date().toISOString(), message: `Found ${wifiNetworks} WiFi networks` }
            ]);
            
            this.updateSystemStatus();
        } catch (error) {
            console.error('Error loading overview data:', error);
        }
    }
    

    
    updateActivityLog(logs) {
        const activityContainer = document.getElementById('dhcpActivity');
        if (logs && logs.length > 0) {
            const recentLogs = logs.slice(-10).reverse();
            activityContainer.innerHTML = recentLogs.map(log => `
                <div class="log-entry">
                    <span class="log-time">${new Date(log.timestamp).toLocaleTimeString()}</span>
                    <span class="log-message">${log.message}</span>
                </div>
            `).join('');
        } else {
            activityContainer.innerHTML = '<div class="empty-state"><p>No recent activity</p></div>';
        }
    }
    
    updateSystemStatus() {
        const statusContainer = document.getElementById('systemStatus');
        statusContainer.innerHTML = `
            <div class="status-item">
                <span class="status-label">Backend:</span>
                <span class="status-value status-active">Running</span>
            </div>
            <div class="status-item">
                <span class="status-label">Database:</span>
                <span class="status-value status-active">Connected</span>
            </div>
            <div class="status-item">
                <span class="status-label">DHCP Service:</span>
                <span class="status-value status-active">Active</span>
            </div>
        `;
    }
    
    async loadPools() {
        try {
            console.log('Loading DHCP pools...');
            const response = await fetch(`${this.apiBase}/dhcp/pools`);
            console.log('Pools response status:', response.status);
            
            if (response.ok) {
                const pools = await response.json();
                console.log('Pools data received:', pools);
                this.displayPools(pools);
            } else {
                console.error('Failed to load pools:', response.status);
            }
        } catch (error) {
            console.error('Error loading pools:', error);
        }
    }
    
    displayPools(pools) {
        const container = document.getElementById('poolsList');
        console.log('Displaying pools:', pools);
        
        if (pools && pools.pools && pools.pools.length > 0) {
            container.innerHTML = pools.pools.map(pool => `
                <div class="list-item">
                    <div class="item-info">
                        <h4>${pool.name}</h4>
                        <p><strong>Subnet:</strong> ${pool.subnet} | <strong>Range:</strong> ${pool.range_start} - ${pool.range_end}</p>
                        <p><strong>Gateway:</strong> ${pool.gateway} | <strong>Lease Time:</strong> ${pool.lease_time}s</p>
                    </div>
                    <div class="item-actions">
                        <button class="btn-small btn-primary-small" onclick="dhcpSim.editPool(${pool.id})">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="btn-small btn-danger-small" onclick="dhcpSim.deletePool(${pool.id})">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </div>
                </div>
            `).join('');
        } else {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-network-wired"></i>
                    <h3>No DHCP Pools</h3>
                    <p>Create your first DHCP pool to get started</p>
                </div>
            `;
        }
    }
    
    async loadLeases() {
        try {
            // Load both leases and activities
            const [leasesResponse, activitiesResponse] = await Promise.all([
                fetch(`${this.apiBase}/dhcp/leases`),
                fetch(`${this.apiBase}/dhcp/activities?limit=200`)
            ]);
            
            let leases = { leases: [] };
            let activities = { activities: [] };
            
            if (leasesResponse.ok) {
                leases = await leasesResponse.json();
            }
            
            if (activitiesResponse.ok) {
                activities = await activitiesResponse.json();
            }
            
            this.displayLeases(leases, activities);
        } catch (error) {
            console.error('Error loading leases and activities:', error);
        }
    }
    
    displayLeases(leases, activities) {
        const container = document.getElementById('leasesList');
        console.log('Displaying leases:', leases);
        console.log('Displaying activities:', activities);
        
        let html = '';
        
        // Show activities first (comprehensive log)
        if (activities && activities.activities && activities.activities.length > 0) {
            html += '<div class="section-header"><h3>System Activity Log</h3></div>';
            html += activities.activities.map(activity => `
                <div class="list-item activity-item">
                    <div class="item-info">
                        <h4>${activity.description}</h4>
                        <p><strong>Type:</strong> <span class="activity-type-${activity.activity_type.toLowerCase().replace(/_/g, '-')}">${activity.activity_type.replace(/_/g, ' ')}</span></p>
                        <p><strong>Time:</strong> ${new Date(activity.timestamp).toLocaleString()}</p>
                        ${activity.details ? `<p><strong>Details:</strong> <code>${JSON.stringify(JSON.parse(activity.details), null, 2)}</code></p>` : ''}
                    </div>
                </div>
            `).join('');
        }
        
        // Show DHCP leases
        if (leases && leases.leases && leases.leases.length > 0) {
            html += '<div class="section-header"><h3>DHCP Leases</h3></div>';
            html += leases.leases.map(lease => `
                <div class="list-item">
                    <div class="item-info">
                        <h4>${lease.ip_address}</h4>
                        <p><strong>MAC:</strong> ${lease.mac_address} | <strong>Hostname:</strong> ${lease.hostname || 'N/A'}</p>
                        <p><strong>State:</strong> <span class="status-${lease.lease_state.toLowerCase()}">${lease.lease_state}</span> | <strong>Expires:</strong> ${new Date(lease.lease_end).toLocaleString()}</p>
                    </div>
                    <div class="item-actions">
                        <button class="btn-small btn-warning-small" onclick="dhcpSim.renewLease(${lease.id})">
                            <i class="fas fa-sync-alt"></i> Renew
                        </button>
                        <button class="btn-small btn-danger-small" onclick="dhcpSim.releaseLease(${lease.id})">
                            <i class="fas fa-unlink"></i> Release
                        </button>
                    </div>
                </div>
            `).join('');
        }
        
        if (html === '') {
            html = `
                <div class="empty-state">
                    <i class="fas fa-list"></i>
                    <h3>No Activity or Leases</h3>
                    <p>Start using the system to see activity logs and DHCP leases.</p>
                </div>
            `;
        }
        
        container.innerHTML = html;
    }
    
    async loadReservations() {
        try {
            const response = await fetch(`${this.apiBase}/dhcp/reservations`);
            if (response.ok) {
                const reservations = await response.json();
                this.displayReservations(reservations);
            }
        } catch (error) {
            console.error('Error loading reservations:', error);
        }
    }
    
    displayReservations(reservations) {
        const container = document.getElementById('reservationsList');
        console.log('Displaying reservations:', reservations);
        
        if (reservations && reservations.reservations && reservations.reservations.length > 0) {
            container.innerHTML = reservations.reservations.map(res => `
                <div class="list-item">
                    <div class="item-info">
                        <h4>${res.ip_address}</h4>
                        <p><strong>MAC:</strong> ${res.mac_address} | <strong>Hostname:</strong> ${res.hostname || 'N/A'}</p>
                        <p><strong>Description:</strong> ${res.description || 'N/A'}</p>
                    </div>
                    <div class="item-actions">
                        <button class="btn-small btn-primary-small" onclick="dhcpSim.editReservation(${res.id})">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="btn-small btn-danger-small" onclick="dhcpSim.deleteReservation(${res.id})">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </div>
                </div>
            `).join('');
        } else {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-link"></i>
                    <h3>No Static Reservations</h3>
                    <p>Create static reservations for devices that need fixed IP addresses</p>
                </div>
            `;
        }
    }
    
    async loadOptions() {
        try {
            const response = await fetch(`${this.apiBase}/dhcp/options`);
            if (response.ok) {
                const options = await response.json();
                this.displayOptions(options);
            }
        } catch (error) {
            console.error('Error loading options:', error);
        }
    }
    
    displayOptions(options) {
        const container = document.getElementById('optionsList');
        console.log('Displaying options:', options);
        
        if (options && options.options && options.options.length > 0) {
            container.innerHTML = options.options.map(option => `
                <div class="list-item">
                    <div class="item-info">
                        <h4>Option ${option.code}: ${option.name}</h4>
                        <p><strong>Value:</strong> ${option.value} | <strong>Scope:</strong> ${option.scope}</p>
                    </div>
                    <div class="item-actions">
                        <button class="btn-small btn-primary-small" onclick="dhcpSim.editOption(${option.id})">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="btn-small btn-danger-small" onclick="dhcpSim.deleteOption(${option.id})">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </div>
                </div>
            `).join('');
        } else {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-cogs"></i>
                    <h3>No DHCP Options</h3>
                    <p>Configure DHCP options to customize client configurations</p>
                </div>
            `;
        }
    }
    
    async loadWifiNetworks() {
        try {
            console.log('Loading WiFi networks...');
            const response = await fetch(`${this.apiBase}/auth/networks`);
            console.log('WiFi response status:', response.status);
            
            if (response.ok) {
                const networks = await response.json();
                console.log('WiFi data received:', networks);
                this.displayWifiNetworks(networks);
            } else {
                console.error('Failed to load WiFi networks:', response.status);
            }
        } catch (error) {
            console.error('Error loading WiFi networks:', error);
        }
    }
    
    displayWifiNetworks(networks) {
        const container = document.getElementById('wifiList');
        console.log('Displaying WiFi networks:', networks);
        
        if (networks && networks.networks && networks.networks.length > 0) {
            container.innerHTML = networks.networks.map(network => `
                <div class="list-item">
                    <div class="item-info">
                        <h4>${network.ssid}</h4>
                        <p><strong>Security:</strong> ${network.security_type || 'WPA2-PSK'} | <strong>Encryption:</strong> ${network.encryption || 'AES'}</p>
                        <p><strong>Created:</strong> ${new Date(network.created_at).toLocaleString()}</p>
                    </div>
                    <div class="item-actions">
                        <button class="btn-small btn-warning-small" onclick="dhcpSim.changeWifiPassword('${network.ssid}')">
                            <i class="fas fa-key"></i> Change Password
                        </button>
                        <button class="btn-small btn-danger-small" onclick="dhcpSim.deleteWifiNetwork('${network.ssid}')">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </div>
                </div>
            `).join('');
        } else {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-wifi"></i>
                    <h3>No WiFi Networks</h3>
                    <p>Add WiFi networks to manage authentication</p>
                </div>
            `;
        }
    }
    
    // Modal Management
    showModal(title, content) {
        document.getElementById('modalTitle').textContent = title;
        document.getElementById('modalBody').innerHTML = content;
        document.getElementById('modalOverlay').style.display = 'flex';
    }
    
    hideModal() {
        document.getElementById('modalOverlay').style.display = 'none';
    }
    
    // Modal Content Generators
    showAddPoolModal() {
        const content = `
            <form id="addPoolForm">
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="poolName">Pool Name</label>
                        <input type="text" id="poolName" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="poolSubnet">Subnet (CIDR)</label>
                        <input type="text" id="poolSubnet" placeholder="192.168.1.0/24" required>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="poolStart">Range Start</label>
                        <input type="text" id="poolStart" placeholder="192.168.1.100" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="poolEnd">Range End</label>
                        <input type="text" id="poolEnd" placeholder="192.168.1.200" required>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="poolGateway">Gateway</label>
                        <input type="text" id="poolGateway" placeholder="192.168.1.1" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="poolLeaseTime">Lease Time (seconds)</label>
                        <input type="number" id="poolLeaseTime" value="86400" required>
                    </div>
                </div>
                <div class="form-group-modal">
                    <label for="poolDNS">DNS Servers</label>
                    <input type="text" id="poolDNS" placeholder="8.8.8.8,8.8.4.4">
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" onclick="dhcpSim.hideModal()">Cancel</button>
                    <button type="submit" class="btn-primary">Create Pool</button>
                </div>
            </form>
        `;
        
        this.showModal('Add DHCP Pool', content);
        
        document.getElementById('addPoolForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.createPool();
        });
    }

    showEditPoolModal(pool) {
        const content = `
            <form id="editPoolForm">
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="editPoolName">Pool Name</label>
                        <input type="text" id="editPoolName" value="${pool.name}" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="editPoolSubnet">Subnet (CIDR)</label>
                        <input type="text" id="editPoolSubnet" value="${pool.subnet}" required>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="editPoolStart">Range Start</label>
                        <input type="text" id="editPoolStart" value="${pool.range_start}" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="editPoolEnd">Range End</label>
                        <input type="text" id="editPoolEnd" value="${pool.range_end}" required>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="editPoolGateway">Gateway</label>
                        <input type="text" id="editPoolGateway" value="${pool.gateway}" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="editPoolLeaseTime">Lease Time (seconds)</label>
                        <input type="number" id="editPoolLeaseTime" value="${pool.lease_time}" required>
                    </div>
                </div>
                <div class="form-group-modal">
                    <label for="editPoolDNS">DNS Servers</label>
                    <input type="text" id="editPoolDNS" value="${pool.dns_servers || ''}">
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" onclick="dhcpSim.hideModal()">Cancel</button>
                    <button type="submit" class="btn-primary">Update Pool</button>
                </div>
            </form>
        `;
        
        this.showModal('Edit DHCP Pool', content);
        
        document.getElementById('editPoolForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.updatePool(pool.id);
        });
    }
    
    showAddReservationModal() {
        const content = `
            <form id="addReservationForm">
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="resMAC">MAC Address</label>
                        <input type="text" id="resMAC" placeholder="00:11:22:33:44:55" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="resIP">Fixed IP Address</label>
                        <input type="text" id="resIP" placeholder="192.168.1.50" required>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="resHostname">Hostname</label>
                        <input type="text" id="resHostname" placeholder="server1">
                    </div>
                    <div class="form-group-modal">
                        <label for="resDescription">Description</label>
                        <input type="text" id="resDescription" placeholder="Main server">
                    </div>
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" onclick="dhcpSim.hideModal()">Cancel</button>
                    <button type="submit" class="btn-primary">Create Reservation</button>
                </div>
            </form>
        `;
        
        this.showModal('Add Static Reservation', content);
        
        document.getElementById('addReservationForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.createReservation();
        });
    }

    showEditReservationModal(reservation) {
        const content = `
            <form id="editReservationForm">
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="editResMac">MAC Address</label>
                        <input type="text" id="editResMac" value="${reservation.mac_address}" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="editResIP">IP Address</label>
                        <input type="text" id="editResIP" value="${reservation.ip_address}" required>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="editResHostname">Hostname</label>
                        <input type="text" id="editResHostname" value="${reservation.hostname || ''}">
                    </div>
                    <div class="form-group-modal">
                        <label for="editResDescription">Description</label>
                        <input type="text" id="editResDescription" value="${reservation.description || ''}">
                    </div>
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" onclick="dhcpSim.hideModal()">Cancel</button>
                    <button type="submit" class="btn-primary">Update Reservation</button>
                </div>
            </form>
        `;
        
        this.showModal('Edit Static Reservation', content);
        
        document.getElementById('editReservationForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.updateReservation(reservation.id);
        });
    }
    
    showAddOptionModal() {
        const content = `
            <form id="addOptionForm">
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="optionCode">Option Code</label>
                        <input type="number" id="optionCode" placeholder="3" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="optionName">Option Name</label>
                        <input type="text" id="optionName" placeholder="Router" required>
                    </div>
                </div>
                <div class="form-group-modal">
                    <label for="optionValue">Option Value</label>
                    <input type="text" id="optionValue" placeholder="192.168.1.1" required>
                </div>
                <div class="form-group-modal">
                    <label for="optionScope">Scope</label>
                    <select id="optionScope" required>
                        <option value="global">Global</option>
                        <option value="pool">Pool</option>
                        <option value="reservation">Reservation</option>
                    </select>
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" onclick="dhcpSim.hideModal()">Cancel</button>
                    <button type="submit" class="btn-primary">Create Option</button>
                </div>
            </form>
        `;
        
        this.showModal('Add DHCP Option', content);
        
        document.getElementById('addOptionForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.createOption();
        });
    }

    showEditOptionModal(option) {
        const content = `
            <form id="editOptionForm">
                <div class="form-row">
                    <div class="form-group-modal">
                        <label for="editOptionCode">Option Code</label>
                        <input type="number" id="editOptionCode" value="${option.option_code}" required>
                    </div>
                    <div class="form-group-modal">
                        <label for="editOptionName">Option Name</label>
                        <input type="text" id="editOptionName" value="${option.option_name}" required>
                    </div>
                </div>
                <div class="form-group-modal">
                    <label for="editOptionValue">Option Value</label>
                    <input type="text" id="editOptionValue" value="${option.option_value}" required>
                </div>
                <div class="form-group-modal">
                    <label for="editOptionScope">Scope</label>
                    <select id="editOptionScope" required>
                        <option value="global" ${option.scope === 'global' ? 'selected' : ''}>Global</option>
                        <option value="pool" ${option.scope === 'pool' ? 'selected' : ''}>Pool</option>
                        <option value="reservation" ${option.scope === 'reservation' ? 'selected' : ''}>Reservation</option>
                    </select>
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" onclick="dhcpSim.hideModal()">Cancel</button>
                    <button type="submit" class="btn-primary">Update Option</button>
                </div>
            </form>
        `;
        
        this.showModal('Edit DHCP Option', content);
        
        document.getElementById('editOptionForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.updateOption(option.id);
        });
    }
    
    showAddWifiModal() {
        const content = `
            <form id="addWifiForm">
                <div class="form-group-modal">
                    <label for="wifiSSID">SSID</label>
                    <input type="text" id="wifiSSID" placeholder="MyWiFi" required>
                </div>
                <div class="form-group-modal">
                    <label for="wifiPassword">Password</label>
                    <input type="password" id="wifiPassword" placeholder="Enter password" required>
                </div>
                <div class="form-group-modal">
                    <label for="wifiSecurity">Security Type</label>
                    <select id="wifiSecurity" required>
                        <option value="WPA2-PSK">WPA2-PSK</option>
                        <option value="WPA3-PSK">WPA3-PSK</option>
                        <option value="WEP">WEP</option>
                    </select>
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" onclick="dhcpSim.hideModal()">Cancel</button>
                    <button type="submit" class="btn-primary">Add Network</button>
                </div>
            </form>
        `;
        
        this.showModal('Add WiFi Network', content);
        
        document.getElementById('addWifiForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.createWifiNetwork();
        });
    }
    
    // API Operations
    async createPool() {
        const poolData = {
            name: document.getElementById('poolName').value,
            subnet: document.getElementById('poolSubnet').value,
            range_start: document.getElementById('poolStart').value,
            range_end: document.getElementById('poolEnd').value,
            gateway: document.getElementById('poolGateway').value,
            lease_time: parseInt(document.getElementById('poolLeaseTime').value),
            dns_servers: document.getElementById('poolDNS').value,
            vlan_id: null,
            interface_name: null,
            relay_agent: null
        };
        
        try {
            const response = await fetch(`${this.apiBase}/dhcp/pools`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(poolData)
            });
            
            if (response.ok) {
                this.hideModal();
                this.loadPools();
                this.loadOverviewData();
                this.showSuccess('DHCP pool created successfully');
            } else {
                const error = await response.json();
                this.showError('Failed to create pool: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error creating pool: ' + error.message);
        }
    }

    async updatePool(poolId) {
        const poolData = {
            name: document.getElementById('editPoolName').value,
            subnet: document.getElementById('editPoolSubnet').value,
            range_start: document.getElementById('editPoolStart').value,
            range_end: document.getElementById('editPoolEnd').value,
            gateway: document.getElementById('editPoolGateway').value,
            lease_time: parseInt(document.getElementById('editPoolLeaseTime').value),
            dns_servers: document.getElementById('editPoolDNS').value,
            vlan_id: null,
            interface_name: null,
            relay_agent: null
        };
        
        try {
            const response = await fetch(`${this.apiBase}/dhcp/pools/${poolId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(poolData)
            });
            
            if (response.ok) {
                this.hideModal();
                this.loadPools();
                this.loadOverviewData();
                this.showSuccess('DHCP pool updated successfully');
            } else {
                const error = await response.json();
                this.showError('Failed to update pool: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error updating pool: ' + error.message);
        }
    }
    
    async createReservation() {
        const resData = {
            mac_address: document.getElementById('resMAC').value,
            ip_address: document.getElementById('resIP').value,
            hostname: document.getElementById('resHostname').value,
            description: document.getElementById('resDescription').value,
            pool_id: 1
        };
        
        try {
            const response = await fetch(`${this.apiBase}/dhcp/reservations`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(resData)
            });
            
            if (response.ok) {
                this.hideModal();
                this.loadReservations();
                this.loadOverviewData();
                this.showSuccess('Reservation created successfully');
            } else {
                const error = await response.json();
                this.showError('Failed to create reservation: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error creating reservation: ' + error.message);
        }
    }

    async updateReservation(reservationId) {
        const resData = {
            mac_address: document.getElementById('editResMac').value,
            ip_address: document.getElementById('editResIP').value,
            hostname: document.getElementById('editResHostname').value,
            description: document.getElementById('editResDescription').value,
            pool_id: 1
        };
        
        try {
            const response = await fetch(`${this.apiBase}/dhcp/reservations/${reservationId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(resData)
            });
            
            if (response.ok) {
                this.hideModal();
                this.loadReservations();
                this.loadOverviewData();
                this.showSuccess('Reservation updated successfully');
            } else {
                const error = await response.json();
                this.showError('Failed to update reservation: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error updating reservation: ' + error.message);
        }
    }
    
    async createOption() {
        const optionData = {
            option_code: parseInt(document.getElementById('optionCode').value),
            option_name: document.getElementById('optionName').value,
            option_value: document.getElementById('optionValue').value,
            scope: document.getElementById('optionScope').value
        };
        
        try {
            console.log('Creating DHCP option:', optionData);
            const response = await fetch(`${this.apiBase}/dhcp/options`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(optionData)
            });
            
            if (response.ok) {
                this.hideModal();
                this.loadOptions();
                this.showSuccess('DHCP option created successfully');
            } else {
                const error = await response.json();
                this.showError('Failed to create option: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error creating option: ' + error.message);
        }
    }

    async updateOption(optionId) {
        const optionData = {
            option_code: parseInt(document.getElementById('editOptionCode').value),
            option_name: document.getElementById('editOptionName').value,
            option_value: document.getElementById('editOptionValue').value,
            scope: document.getElementById('editOptionScope').value
        };
        
        try {
            console.log('Updating DHCP option:', optionData);
            const response = await fetch(`${this.apiBase}/dhcp/options/${optionId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(optionData)
            });
            
            if (response.ok) {
                this.hideModal();
                this.loadOptions();
                this.showSuccess('DHCP option updated successfully');
            } else {
                const error = await response.json();
                this.showError('Failed to update option: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error updating option: ' + error.message);
        }
    }
    
    async createWifiNetwork() {
        const wifiData = {
            ssid: document.getElementById('wifiSSID').value,
            password: document.getElementById('wifiPassword').value,
            security_type: document.getElementById('wifiSecurity').value
        };
        
        try {
            const response = await fetch(`${this.apiBase}/auth/add-network`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(wifiData)
            });
            
            if (response.ok) {
                this.hideModal();
                this.loadWifiNetworks();
                this.loadOverviewData();
                this.showSuccess('WiFi network added successfully');
            } else {
                const error = await response.json();
                this.showError('Failed to add WiFi network: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error adding WiFi network: ' + error.message);
        }
    }
    
    async cleanupExpiredLeases() {
        try {
            const response = await fetch(`${this.apiBase}/dhcp/cleanup`, {
                method: 'POST'
            });
            
            if (response.ok) {
                this.loadLeases();
                this.loadOverviewData();
                this.showSuccess('Expired leases cleaned up successfully');
            } else {
                this.showError('Failed to cleanup expired leases');
            }
        } catch (error) {
            this.showError('Error cleaning up leases: ' + error.message);
        }
    }
    
    // Utility Methods
    showSuccess(message) {
        // Simple success notification
        alert('Success: ' + message);
    }
    
    showError(message) {
        // Simple error notification
        alert('Error: ' + message);
    }
    
    // Additional methods for editing/deleting
    async editPool(id) {
        // Get pool data and show edit modal
        try {
            const response = await fetch(`${this.apiBase}/dhcp/pools`);
            if (response.ok) {
                const pools = await response.json();
                const pool = pools.pools.find(p => p.id === id);
                if (pool) {
                    this.showEditPoolModal(pool);
                }
            }
        } catch (error) {
            console.error('Error getting pool data:', error);
        }
    }
    
    async deletePool(id) {
        if (confirm('Are you sure you want to delete this pool? This will also delete all associated leases and reservations.')) {
            try {
                const response = await fetch(`${this.apiBase}/dhcp/pools/${id}`, {
                    method: 'DELETE'
                });
                
                if (response.ok) {
                    this.loadPools();
                    this.loadOverviewData();
                    this.showSuccess('Pool deleted successfully');
                } else {
                    const error = await response.json();
                    this.showError('Failed to delete pool: ' + (error.message || 'Unknown error'));
                }
            } catch (error) {
                this.showError('Error deleting pool: ' + error.message);
            }
        }
    }
    
    async editReservation(id) {
        // Get reservation data and show edit modal
        try {
            const response = await fetch(`${this.apiBase}/dhcp/reservations`);
            if (response.ok) {
                const reservations = await response.json();
                const reservation = reservations.reservations.find(r => r.id === id);
                if (reservation) {
                    this.showEditReservationModal(reservation);
                }
            }
        } catch (error) {
            console.error('Error getting reservation data:', error);
        }
    }
    
    async deleteReservation(id) {
        if (confirm('Are you sure you want to delete this reservation?')) {
            try {
                const response = await fetch(`${this.apiBase}/dhcp/reservations/${id}`, {
                    method: 'DELETE'
                });
                
                if (response.ok) {
                    this.loadReservations();
                    this.loadOverviewData();
                    this.showSuccess('Reservation deleted successfully');
                } else {
                    const error = await response.json();
                    this.showError('Failed to delete reservation: ' + (error.message || 'Unknown error'));
                }
            } catch (error) {
                this.showError('Error deleting reservation: ' + error.message);
            }
        }
    }
    
    async editOption(id) {
        // Get option data and show edit modal
        try {
            const response = await fetch(`${this.apiBase}/dhcp/options`);
            if (response.ok) {
                const options = await response.json();
                const option = options.options.find(o => o.id === id);
                if (option) {
                    this.showEditOptionModal(option);
                }
            }
        } catch (error) {
            console.error('Error getting option data:', error);
        }
    }
    
    async deleteOption(id) {
        if (confirm('Are you sure you want to delete this DHCP option?')) {
            try {
                const response = await fetch(`${this.apiBase}/dhcp/options/${id}`, {
                    method: 'DELETE'
                });
                
                if (response.ok) {
                    this.loadOptions();
                    this.showSuccess('DHCP option deleted successfully');
                } else {
                    const error = await response.json();
                    this.showError('Failed to delete option: ' + (error.message || 'Unknown error'));
                }
            } catch (error) {
                this.showError('Error deleting option: ' + error.message);
            }
        }
    }
    
    async changeWifiPassword(ssid) {
        const oldPassword = prompt(`Enter current password for "${ssid}":`);
        if (!oldPassword) return;
        
        const newPassword = prompt(`Enter new password for "${ssid}":`);
        if (!newPassword) return;
        
        try {
            const response = await fetch(`${this.apiBase}/auth/change-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ssid,
                    oldPassword,
                    newPassword
                })
            });
            
            if (response.ok) {
                this.showSuccess('WiFi password changed successfully');
                this.loadWifiNetworks();
            } else {
                const error = await response.json();
                this.showError('Failed to change password: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error changing password: ' + error.message);
        }
    }
    
    async deleteWifiNetwork(ssid) {
        if (confirm(`Are you sure you want to delete the WiFi network "${ssid}"?`)) {
            try {
                const response = await fetch(`${this.apiBase}/auth/networks/${encodeURIComponent(ssid)}`, {
                    method: 'DELETE'
                });
                
                if (response.ok) {
                    this.showSuccess('WiFi network deleted successfully');
                    this.loadWifiNetworks();
                    this.loadOverviewData();
                } else {
                    const error = await response.json();
                    this.showError('Failed to delete WiFi network: ' + (error.message || 'Unknown error'));
                }
            } catch (error) {
                this.showError('Error deleting WiFi network: ' + error.message);
            }
        }
    }
    
    async renewLease(id) {
        try {
            const response = await fetch(`${this.apiBase}/dhcp/leases/${id}/renew`, {
                method: 'POST'
            });
            
            if (response.ok) {
                this.showSuccess('Lease renewed successfully');
                this.loadLeases();
                this.loadOverviewData();
            } else {
                const error = await response.json();
                this.showError('Failed to renew lease: ' + (error.message || 'Unknown error'));
            }
        } catch (error) {
            this.showError('Error renewing lease: ' + error.message);
        }
    }
    
    async releaseLease(id) {
        if (confirm('Are you sure you want to release this lease?')) {
            try {
                const response = await fetch(`${this.apiBase}/dhcp/leases/${id}/release`, {
                    method: 'POST'
                });
                
                if (response.ok) {
                    this.showSuccess('Lease released successfully');
                    this.loadLeases();
                    this.loadOverviewData();
                } else {
                    const error = await response.json();
                    this.showError('Failed to release lease: ' + (error.message || 'Unknown error'));
                }
            } catch (error) {
                this.showError('Error releasing lease: ' + error.message);
            }
        }
    }
}

// Initialize the application
const dhcpSim = new DHCPSimulator();

// Global helper functions
function showTab(tabName) {
    dhcpSim.switchTab(tabName);
}

// Export for global access
window.dhcpSim = dhcpSim;
