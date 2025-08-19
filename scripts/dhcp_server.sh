#!/bin/bash

# Advanced DHCP Server Simulation Script
# Supports multiple pools, reservations, lease management, and WiFi authentication

# Configuration
CONFIG_FILE="ip_pool.json"
LOG_FILE="../logs/dhcp.log"
AUTH_LOG="../logs/auth.log"
LEASE_DB="../data/leases.db"
RESERVATIONS_DB="../data/reservations.db"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Initialize logging
log() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - $1" | tee -a "$LOG_FILE"
}

log_auth() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - $1" | tee -a "$AUTH_LOG"
}

# Initialize database files
init_database() {
    log "Initializing DHCP databases..."
    
    # Create data directory if it doesn't exist
    mkdir -p ../data
    
    # Initialize leases database
    cat > "$LEASE_DB" << 'EOF'
CREATE TABLE IF NOT EXISTS leases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mac_address TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    hostname TEXT,
    lease_start DATETIME DEFAULT CURRENT_TIMESTAMP,
    lease_end DATETIME,
    lease_state TEXT DEFAULT 'ACTIVE',
    pool_id INTEGER DEFAULT 1
);
EOF

    # Initialize reservations database
    cat > "$RESERVATIONS_DB" << 'EOF'
CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mac_address TEXT UNIQUE NOT NULL,
    ip_address TEXT NOT NULL,
    hostname TEXT,
    description TEXT,
    pool_id INTEGER DEFAULT 1
);
EOF

    log "Databases initialized successfully"
}

# WiFi authentication
authenticate_wifi() {
    local ssid="$1"
    local password="$2"
    
    # Default credentials (in real implementation, this would be encrypted)
    local valid_ssid="mywifi"
    local valid_password="12345678"
    
    if [[ "$ssid" == "$valid_ssid" && "$password" == "$valid_password" ]]; then
        log_auth "SUCCESS: WiFi authentication for SSID: $ssid"
        return 0
    else
        log_auth "FAILED: WiFi authentication for SSID: $ssid"
        return 1
    fi
}

# Load DHCP configuration
load_config() {
    if [[ ! -f "$CONFIG_FILE" ]]; then
        log "ERROR: Configuration file $CONFIG_FILE not found"
        exit 1
    fi
    
    # Parse JSON configuration (requires jq)
    if ! command -v jq &> /dev/null; then
        log "ERROR: jq is required for JSON parsing. Install with: sudo apt install jq"
        exit 1
    fi
    
    # Extract configuration values
    SUBNET=$(jq -r '.subnets[0].subnet' "$CONFIG_FILE")
    RANGE_START=$(jq -r '.subnets[0].range_start' "$CONFIG_FILE")
    RANGE_END=$(jq -r '.subnets[0].range_end' "$CONFIG_FILE")
    GATEWAY=$(jq -r '.subnets[0].gateway' "$CONFIG_FILE")
    DNS_SERVERS=$(jq -r '.subnets[0].dns_servers[0]' "$CONFIG_FILE")
    LEASE_TIME=$(jq -r '.subnets[0].lease_time' "$CONFIG_FILE")
    
    log "Configuration loaded: $SUBNET ($RANGE_START - $RANGE_END)"
}

# Convert IP to integer for range calculations
ip_to_int() {
    local ip="$1"
    local IFS='.'
    read -ra ADDR <<< "$ip"
    echo $(( (ADDR[0] << 24) + (ADDR[1] << 16) + (ADDR[2] << 8) + ADDR[3] ))
}

# Convert integer back to IP
int_to_ip() {
    local int="$1"
    echo "$(( (int >> 24) & 255 )).$(( (int >> 16) & 255 )).$(( (int >> 8) & 255 )).$(( int & 255 ))"
}

# Check if IP is in range
is_ip_in_range() {
    local ip="$1"
    local start_ip="$2"
    local end_ip="$3"
    
    local ip_int=$(ip_to_int "$ip")
    local start_int=$(ip_to_int "$start_ip")
    local end_int=$(ip_to_int "$end_ip")
    
    [[ $ip_int -ge $start_int && $ip_int -le $end_int ]]
}

# Get next available IP
get_next_available_ip() {
    local pool_id="${1:-1}"
    
    # Get current leases for this pool
    local used_ips=()
    if [[ -f "$LEASE_DB" ]]; then
        while IFS= read -r line; do
            if [[ -n "$line" ]]; then
                used_ips+=("$line")
            fi
        done < <(sqlite3 "$LEASE_DB" "SELECT ip_address FROM leases WHERE pool_id = $pool_id AND lease_state = 'ACTIVE'")
    fi
    
    # Get reservations for this pool
    if [[ -f "$RESERVATIONS_DB" ]]; then
        while IFS= read -r line; do
            if [[ -n "$line" ]]; then
                used_ips+=("$line")
            fi
        done < <(sqlite3 "$RESERVATIONS_DB" "SELECT ip_address FROM reservations WHERE pool_id = $pool_id")
    fi
    
    # Find next available IP
    local current_ip_int=$(ip_to_int "$RANGE_START")
    local end_ip_int=$(ip_to_int "$RANGE_END")
    
    while [[ $current_ip_int -le $end_ip_int ]]; do
        local current_ip=$(int_to_ip "$current_ip_int")
        local ip_used=false
        
        for used_ip in "${used_ips[@]}"; do
            if [[ "$current_ip" == "$used_ip" ]]; then
                ip_used=true
                break
            fi
        done
        
        if [[ "$ip_used" == false ]]; then
            echo "$current_ip"
            return 0
        fi
        
        ((current_ip_int++))
    done
    
    return 1
}

# Check for IP conflicts (simulated)
check_ip_conflict() {
    local ip="$1"
    
    # In simulation, we'll use a mock conflict detection
    # In real implementation, this would call arping or ping
    local conflict_chance=$((RANDOM % 100))
    
    if [[ $conflict_chance -lt 5 ]]; then
        log "WARNING: IP conflict detected for $ip (simulated)"
        return 1
    fi
    
    return 0
}

# Create DHCP lease
create_lease() {
    local mac_address="$1"
    local ip_address="$2"
    local hostname="$3"
    local pool_id="${4:-1}"
    
    local lease_end=$(date -d "+$LEASE_TIME seconds" '+%Y-%m-%d %H:%M:%S')
    
    # Insert into database
    sqlite3 "$LEASE_DB" "INSERT INTO leases (mac_address, ip_address, hostname, lease_end, pool_id) VALUES ('$mac_address', '$ip_address', '$hostname', '$lease_end', $pool_id)"
    
    log "Lease created: $mac_address -> $ip_address (expires: $lease_end)"
}

# Check for static reservation
check_reservation() {
    local mac_address="$1"
    
    if [[ -f "$RESERVATIONS_DB" ]]; then
        local reserved_ip=$(sqlite3 "$RESERVATIONS_DB" "SELECT ip_address FROM reservations WHERE mac_address = '$mac_address'")
        if [[ -n "$reserved_ip" ]]; then
            echo "$reserved_ip"
            return 0
        fi
    fi
    
    return 1
}

# Process DHCP request
process_dhcp_request() {
    local mac_address="$1"
    local hostname="$2"
    local client_id="$3"
    
    log "Processing DHCP request from $mac_address ($hostname)"
    
    # Check for reservation first
    local reserved_ip=$(check_reservation "$mac_address")
    if [[ -n "$reserved_ip" ]]; then
        log "Using reserved IP: $reserved_ip for $mac_address"
        create_lease "$mac_address" "$reserved_ip" "$hostname" 1
        echo "RESERVED:$reserved_ip"
        return 0
    fi
    
    # Get next available IP
    local next_ip=$(get_next_available_ip 1)
    if [[ -z "$next_ip" ]]; then
        log "ERROR: No available IPs in pool"
        echo "ERROR:NO_IPS"
        return 1
    fi
    
    # Check for conflicts
    if ! check_ip_conflict "$next_ip"; then
        # Try next IP
        local next_ip2=$(get_next_available_ip 1)
        if [[ -z "$next_ip2" ]]; then
            log "ERROR: No available IPs after conflict detection"
            echo "ERROR:NO_IPS"
            return 1
        fi
        next_ip="$next_ip2"
    fi
    
    # Create lease
    create_lease "$mac_address" "$next_ip" "$hostname" 1
    echo "DYNAMIC:$next_ip"
    return 0
}

# Add static reservation
add_reservation() {
    local mac_address="$1"
    local ip_address="$2"
    local hostname="$3"
    local description="$4"
    local pool_id="${5:-1}"
    
    # Validate IP is in range
    if ! is_ip_in_range "$ip_address" "$RANGE_START" "$RANGE_END"; then
        log "ERROR: IP $ip_address is not in range $RANGE_START - $RANGE_END"
        return 1
    fi
    
    # Check if IP is already reserved
    if [[ -f "$RESERVATIONS_DB" ]]; then
        local existing=$(sqlite3 "$RESERVATIONS_DB" "SELECT COUNT(*) FROM reservations WHERE ip_address = '$ip_address'")
        if [[ $existing -gt 0 ]]; then
            log "ERROR: IP $ip_address is already reserved"
            return 1
        fi
    fi
    
    # Add reservation
    sqlite3 "$RESERVATIONS_DB" "INSERT INTO reservations (mac_address, ip_address, hostname, description, pool_id) VALUES ('$mac_address', '$ip_address', '$hostname', '$description', $pool_id)"
    
    log "Reservation added: $mac_address -> $ip_address ($hostname)"
}

# Show current leases
show_leases() {
    echo -e "${BLUE}=== Current DHCP Leases ===${NC}"
    
    if [[ -f "$LEASE_DB" ]]; then
        sqlite3 "$LEASE_DB" "SELECT mac_address, ip_address, hostname, lease_start, lease_end, lease_state FROM leases WHERE lease_state = 'ACTIVE' ORDER BY lease_start DESC" | while IFS='|' read -r mac ip host start end state; do
            echo -e "${GREEN}$mac${NC} -> ${YELLOW}$ip${NC} ($host) - $state until $end"
        done
    else
        echo "No leases database found"
    fi
    
    echo
}

# Show reservations
show_reservations() {
    echo -e "${BLUE}=== Static Reservations ===${NC}"
    
    if [[ -f "$RESERVATIONS_DB" ]]; then
        sqlite3 "$RESERVATIONS_DB" "SELECT mac_address, ip_address, hostname, description FROM reservations ORDER BY mac_address" | while IFS='|' read -r mac ip host desc; do
            echo -e "${GREEN}$mac${NC} -> ${YELLOW}$ip${NC} ($host) - $desc"
        done
    else
        echo "No reservations database found"
    fi
    
    echo
}

# Show server statistics
show_stats() {
    echo -e "${BLUE}=== DHCP Server Statistics ===${NC}"
    
    local total_leases=0
    local active_leases=0
    local expired_leases=0
    local total_reservations=0
    
    if [[ -f "$LEASE_DB" ]]; then
        total_leases=$(sqlite3 "$LEASE_DB" "SELECT COUNT(*) FROM leases")
        active_leases=$(sqlite3 "$LEASE_DB" "SELECT COUNT(*) FROM leases WHERE lease_state = 'ACTIVE'")
        expired_leases=$(sqlite3 "$LEASE_DB" "SELECT COUNT(*) FROM leases WHERE lease_state = 'EXPIRED'")
    fi
    
    if [[ -f "$RESERVATIONS_DB" ]]; then
        total_reservations=$(sqlite3 "$RESERVATIONS_DB" "SELECT COUNT(*) FROM reservations")
    fi
    
    echo "Total Leases: $total_leases"
    echo "Active Leases: $active_leases"
    echo "Expired Leases: $expired_leases"
    echo "Total Reservations: $total_reservations"
    echo "Subnet: $SUBNET"
    echo "IP Range: $RANGE_START - $RANGE_END"
    echo "Gateway: $GATEWAY"
    echo "DNS: $DNS_SERVERS"
    echo "Lease Time: $LEASE_TIME seconds"
    echo
}

# Clean up expired leases
cleanup_expired() {
    log "Cleaning up expired leases..."
    
    if [[ -f "$LEASE_DB" ]]; then
        local cleaned=$(sqlite3 "$LEASE_DB" "UPDATE leases SET lease_state = 'EXPIRED' WHERE lease_end < datetime('now') AND lease_state = 'ACTIVE'")
        log "Cleaned up expired leases"
    fi
}

# Main menu
show_menu() {
    echo -e "${BLUE}=== Advanced DHCP Server Management ===${NC}"
    echo "1. Start DHCP Server"
    echo "2. Add Static Reservation"
    echo "3. Show Current Leases"
    echo "4. Show Reservations"
    echo "5. Show Server Statistics"
    echo "6. Cleanup Expired Leases"
    echo "7. Test DHCP Request"
    echo "8. Exit"
    echo
}

# Handle menu selection
handle_menu() {
    local choice="$1"
    
    case $choice in
        1)
            echo -e "${GREEN}Starting DHCP server...${NC}"
            dhcp_server_loop
            ;;
        2)
            echo -e "${YELLOW}Adding static reservation...${NC}"
            read -p "MAC Address: " mac
            read -p "IP Address: " ip
            read -p "Hostname: " hostname
            read -p "Description: " desc
            add_reservation "$mac" "$ip" "$hostname" "$desc"
            ;;
        3)
            show_leases
            ;;
        4)
            show_reservations
            ;;
        5)
            show_stats
            ;;
        6)
            cleanup_expired
            ;;
        7)
            echo -e "${YELLOW}Testing DHCP request...${NC}"
            read -p "MAC Address: " mac
            read -p "Hostname: " hostname
            process_dhcp_request "$mac" "$hostname"
            ;;
        8)
            echo -e "${GREEN}Goodbye!${NC}"
            exit 0
            ;;
        *)
            echo -e "${RED}Invalid choice. Please try again.${NC}"
            ;;
    esac
}

# DHCP server main loop
dhcp_server_loop() {
    log "DHCP server started on subnet $SUBNET"
    log "IP range: $RANGE_START - $RANGE_END"
    log "Gateway: $GATEWAY"
    log "DNS: $DNS_SERVERS"
    log "Lease time: $LEASE_TIME seconds"
    log "Waiting for requests..."
    
    # Main server loop
    while true; do
        # Simulate DHCP requests (in real implementation, this would listen on network)
        sleep 5
        
        # Check for expired leases
        if [[ -f "$LEASE_DB" ]]; then
            local expired_count=$(sqlite3 "$LEASE_DB" "SELECT COUNT(*) FROM leases WHERE lease_end < datetime('now') AND lease_state = 'ACTIVE'")
            if [[ $expired_count -gt 0 ]]; then
                sqlite3 "$LEASE_DB" "UPDATE leases SET lease_state = 'EXPIRED' WHERE lease_end < datetime('now') AND lease_state = 'ACTIVE'"
                log "Marked $expired_count expired leases"
            fi
        fi
    done
}

# Main function
main() {
    # Check if running as root (for network operations)
    if [[ $EUID -eq 0 ]]; then
        log "Running as root - full network access available"
    else
        log "Running as user - limited network access"
    fi
    
    # Initialize
    init_database
    load_config
    
    # Show initial status
    show_stats
    
    # Main menu loop
    while true; do
        show_menu
        read -p "Enter your choice (1-8): " choice
        echo
        handle_menu "$choice"
        echo
        read -p "Press Enter to continue..."
        echo
    done
}

# Run main function
main "$@"
