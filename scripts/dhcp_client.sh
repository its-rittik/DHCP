#!/bin/bash

# Advanced DHCP Client Simulation Script
# Simulates DHCP client behavior with WiFi authentication

# Configuration
SERVER_HOST="localhost"
SERVER_PORT="3000"
LOG_FILE="../logs/dhcp.log"
AUTH_LOG="../logs/auth.log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m'

# Client configuration
CLIENT_NAME=""
MAC_ADDRESS=""
CLIENT_ID=""
HOSTNAME=""

# DHCP states
DHCP_STATE="INIT"
DISCOVERED_IP=""
OFFERED_IP=""
REQUESTED_IP=""
LEASE_TIME=""

# Logging functions
log() {
    local level="$1"
    local message="$2"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    
    case "$level" in
        "INFO")
            echo -e "${GREEN}[INFO]${NC} $timestamp - $message"
            ;;
        "WARN")
            echo -e "${YELLOW}[WARN]${NC} $timestamp - $message"
            ;;
        "ERROR")
            echo -e "${RED}[ERROR]${NC} $timestamp - $message"
            ;;
        "DEBUG")
            echo -e "${BLUE}[DEBUG]${NC} $timestamp - $message"
            ;;
        *)
            echo -e "${PURPLE}[$level]${NC} $timestamp - $message"
            ;;
    esac
}

log_auth() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - [CLIENT:$CLIENT_NAME] $1" | tee -a "$AUTH_LOG"
}

# Generate random MAC address
generate_mac() {
    printf "00:%02x:%02x:%02x:%02x:%02x" $((RANDOM%256)) $((RANDOM%256)) $((RANDOM%256)) $((RANDOM%256)) $((RANDOM%256))
}

# Generate random client ID
generate_client_id() {
    printf "client_%s_%04x" "$CLIENT_NAME" $((RANDOM%65536))
}

# WiFi authentication
authenticate_wifi() {
    echo -e "${CYAN}=== WiFi Authentication Required ===${NC}"
    
    local max_attempts=3
    local attempt=1
    
    while [[ $attempt -le $max_attempts ]]; do
        echo -e "${YELLOW}Attempt $attempt of $max_attempts${NC}"
        
        read -p "Enter WiFi SSID: " ssid
        read -s -p "Enter WiFi Password: " password
        echo
        
        # Default credentials for simulation
        if [[ "$ssid" == "mywifi" && "$password" == "12345678" ]]; then
            echo -e "${GREEN}WiFi authentication successful!${NC}"
            log_auth "SUCCESS: WiFi authentication for SSID: $ssid"
            return 0
        else
            echo -e "${RED}WiFi authentication failed!${NC}"
            log_auth "FAILED: WiFi authentication for SSID: $ssid (attempt $attempt)"
            
            if [[ $attempt -lt $max_attempts ]]; then
                echo -e "${YELLOW}Please try again...${NC}"
                echo
            fi
        fi
        
        ((attempt++))
    done
    
    echo -e "${RED}Maximum authentication attempts exceeded. Exiting.${NC}"
    log_auth "FAILED: Maximum authentication attempts exceeded"
    return 1
}

# DHCP DISCOVER
dhcp_discover() {
    echo -e "${BLUE}[$CLIENT_NAME] → DHCP DISCOVER${NC}"
    log "INFO" "Sending DHCP DISCOVER"
    
    # Simulate network delay
    sleep 1
    
    # In real implementation, this would send actual DHCP packet
    # For simulation, we'll use the API
    local response=$(curl -s -X POST "http://$SERVER_HOST:$SERVER_PORT/api/dhcp/request" \
        -H "Content-Type: application/json" \
        -d "{
            \"mac_address\": \"$MAC_ADDRESS\",
            \"client_id\": \"$CLIENT_ID\",
            \"hostname\": \"$HOSTNAME\"
        }")
    
    if [[ $? -eq 0 && -n "$response" ]]; then
        # Parse response (simplified)
        if echo "$response" | grep -q "ip_address"; then
            DISCOVERED_IP=$(echo "$response" | grep -o '"ip_address":"[^"]*"' | cut -d'"' -f4)
            DHCP_STATE="DISCOVERED"
            echo -e "${GREEN}[$CLIENT_NAME] ← DHCP OFFER $DISCOVERED_IP${NC}"
            log "INFO" "Received DHCP OFFER: $DISCOVERED_IP"
            return 0
        else
            echo -e "${RED}[$CLIENT_NAME] ← DHCP NAK${NC}"
            log "ERROR" "Received DHCP NAK"
            return 1
        fi
    else
        echo -e "${RED}[$CLIENT_NAME] ← No response from server${NC}"
        log "ERROR" "No response from DHCP server"
        return 1
    fi
}

# DHCP REQUEST
dhcp_request() {
    if [[ -z "$DISCOVERED_IP" ]]; then
        echo -e "${RED}No IP address discovered. Cannot send REQUEST.${NC}"
        return 1
    fi
    
    echo -e "${BLUE}[$CLIENT_NAME] → DHCP REQUEST $DISCOVERED_IP${NC}"
    log "INFO" "Sending DHCP REQUEST for IP: $DISCOVERED_IP"
    
    # Simulate network delay
    sleep 1
    
    # In real implementation, this would send actual DHCP REQUEST packet
    # For simulation, we'll simulate the response
    local success_rate=95  # 95% success rate for simulation
    
    if [[ $((RANDOM % 100)) -lt $success_rate ]]; then
        REQUESTED_IP="$DISCOVERED_IP"
        DHCP_STATE="REQUESTED"
        LEASE_TIME=86400  # 24 hours in seconds
        
        echo -e "${GREEN}[$CLIENT_NAME] ← DHCP ACK $REQUESTED_IP${NC}"
        log "INFO" "Received DHCP ACK: $REQUESTED_IP (lease time: $LEASE_TIME seconds)"
        
        # Calculate lease times
        local t1_time=$((LEASE_TIME / 2))
        local t2_time=$((LEASE_TIME * 875 / 1000))
        
        echo -e "${CYAN}Lease Details:${NC}"
        echo -e "  IP Address: ${YELLOW}$REQUESTED_IP${NC}"
        echo -e "  Lease Time: ${YELLOW}$LEASE_TIME${NC} seconds"
        echo -e "  T1 (50%): ${YELLOW}$t1_time${NC} seconds"
        echo -e "  T2 (87.5%): ${YELLOW}$t2_time${NC} seconds"
        
        return 0
    else
        echo -e "${RED}[$CLIENT_NAME] ← DHCP NAK${NC}"
        log "ERROR" "Received DHCP NAK for IP: $DISCOVERED_IP"
        DHCP_STATE="INIT"
        return 1
    fi
}

# DHCP RENEW
dhcp_renew() {
    if [[ -z "$REQUESTED_IP" ]]; then
        echo -e "${RED}No active lease. Cannot renew.${NC}"
        return 1
    fi
    
    echo -e "${BLUE}[$CLIENT_NAME] → DHCP RENEW $REQUESTED_IP${NC}"
    log "INFO" "Sending DHCP RENEW for IP: $REQUESTED_IP"
    
    # Simulate network delay
    sleep 1
    
    # Simulate renewal response
    local success_rate=90  # 90% success rate for renewal
    
    if [[ $((RANDOM % 100)) -lt $success_rate ]]; then
        echo -e "${GREEN}[$CLIENT_NAME] ← DHCP ACK $REQUESTED_IP (RENEWED)${NC}"
        log "INFO" "Lease renewed successfully: $REQUESTED_IP"
        
        # Extend lease time
        LEASE_TIME=$((LEASE_TIME + 86400))
        echo -e "${CYAN}Lease extended to: ${YELLOW}$LEASE_TIME${NC} seconds"
        
        return 0
    else
        echo -e "${RED}[$CLIENT_NAME] ← DHCP NAK (renewal failed)${NC}"
        log "ERROR" "Lease renewal failed for IP: $REQUESTED_IP"
        return 1
    fi
}

# DHCP RELEASE
dhcp_release() {
    if [[ -z "$REQUESTED_IP" ]]; then
        echo -e "${RED}No active lease. Cannot release.${NC}"
        return 1
    fi
    
    echo -e "${BLUE}[$CLIENT_NAME] → DHCP RELEASE $REQUESTED_IP${NC}"
    log "INFO" "Sending DHCP RELEASE for IP: $REQUESTED_IP"
    
    # Simulate network delay
    sleep 1
    
    echo -e "${GREEN}[$CLIENT_NAME] ← DHCP ACK (RELEASED)${NC}"
    log "INFO" "Lease released successfully: $REQUESTED_IP"
    
    # Reset client state
    DHCP_STATE="INIT"
    DISCOVERED_IP=""
    OFFERED_IP=""
    REQUESTED_IP=""
    LEASE_TIME=""
    
    return 0
}

# Show client status
show_status() {
    echo -e "${CYAN}=== Client Status ===${NC}"
    echo -e "Client Name: ${YELLOW}$CLIENT_NAME${NC}"
    echo -e "MAC Address: ${YELLOW}$MAC_ADDRESS${NC}"
    echo -e "Client ID: ${YELLOW}$CLIENT_ID${NC}"
    echo -e "Hostname: ${YELLOW}$HOSTNAME${NC}"
    echo -e "DHCP State: ${YELLOW}$DHCP_STATE${NC}"
    
    if [[ -n "$DISCOVERED_IP" ]]; then
        echo -e "Discovered IP: ${YELLOW}$DISCOVERED_IP${NC}"
    fi
    
    if [[ -n "$REQUESTED_IP" ]]; then
        echo -e "Active IP: ${YELLOW}$REQUESTED_IP${NC}"
        echo -e "Lease Time: ${YELLOW}$LEASE_TIME${NC} seconds"
    fi
    
    echo
}

# Simulate network issues
simulate_network_issues() {
    local issue_type="$1"
    
    case "$issue_type" in
        "timeout")
            echo -e "${YELLOW}Simulating network timeout...${NC}"
            sleep 5
            echo -e "${RED}Network timeout occurred${NC}"
            ;;
        "packet_loss")
            echo -e "${YELLOW}Simulating packet loss...${NC}"
            if [[ $((RANDOM % 100)) -lt 30 ]]; then
                echo -e "${RED}Packet lost!${NC}"
                return 1
            fi
            ;;
        "server_unreachable")
            echo -e "${YELLOW}Simulating server unreachable...${NC}"
            echo -e "${RED}DHCP server is unreachable${NC}"
            return 1
            ;;
        *)
            echo -e "${RED}Unknown network issue type: $issue_type${NC}"
            return 1
            ;;
    esac
    
    return 0
}

# Main client workflow
run_client() {
    echo -e "${GREEN}Starting DHCP client simulation...${NC}"
    log "INFO" "Client started"
    
    # Step 1: WiFi Authentication
    if ! authenticate_wifi; then
        echo -e "${RED}WiFi authentication failed. Cannot proceed.${NC}"
        exit 1
    fi
    
    # Step 2: DHCP DISCOVER
    echo -e "${CYAN}=== Step 1: DHCP DISCOVER ===${NC}"
    if ! dhcp_discover; then
        echo -e "${RED}DHCP DISCOVER failed. Retrying...${NC}"
        sleep 2
        
        if ! dhcp_discover; then
            echo -e "${RED}DHCP DISCOVER failed after retry. Exiting.${NC}"
            exit 1
        fi
    fi
    
    # Step 3: DHCP REQUEST
    echo -e "${CYAN}=== Step 2: DHCP REQUEST ===${NC}"
    if ! dhcp_request; then
        echo -e "${RED}DHCP REQUEST failed. Exiting.${NC}"
        exit 1
    fi
    
    # Step 4: Show final status
    echo -e "${CYAN}=== Final Status ===${NC}"
    show_status
    
    echo -e "${GREEN}DHCP client simulation completed successfully!${NC}"
    log "INFO" "Client simulation completed successfully"
    
    # Step 5: Simulate lease management
    echo -e "${CYAN}=== Lease Management Simulation ===${NC}"
    
    # Simulate T1 timer (50% of lease)
    local t1_time=$((LEASE_TIME / 2))
    echo -e "${YELLOW}Waiting for T1 timer ($t1_time seconds)...${NC}"
    sleep 2  # Simulate time passing
    
    echo -e "${BLUE}Attempting lease renewal...${NC}"
    if dhcp_release; then
        echo -e "${GREEN}Lease released successfully${NC}"
    else
        echo -e "${RED}Lease release failed${NC}"
    fi
}

# Interactive mode
interactive_mode() {
    echo -e "${CYAN}=== Interactive DHCP Client Mode ===${NC}"
    
    while true; do
        echo
        echo -e "${BLUE}Available Commands:${NC}"
        echo "1. Show Status"
        echo "2. DHCP DISCOVER"
        echo "3. DHCP REQUEST"
        echo "4. DHCP RENEW"
        echo "5. DHCP RELEASE"
        echo "6. Simulate Network Issues"
        echo "7. Exit"
        echo
        
        read -p "Enter command (1-7): " cmd
        
        case $cmd in
            1)
                show_status
                ;;
            2)
                dhcp_discover
                ;;
            3)
                dhcp_request
                ;;
            4)
                dhcp_renew
                ;;
            5)
                dhcp_release
                ;;
            6)
                echo -e "${YELLOW}Network Issue Types:${NC}"
                echo "1. Timeout"
                echo "2. Packet Loss"
                echo "3. Server Unreachable"
                read -p "Select issue type (1-3): " issue
                
                case $issue in
                    1) simulate_network_issues "timeout" ;;
                    2) simulate_network_issues "packet_loss" ;;
                    3) simulate_network_issues "server_unreachable" ;;
                    *) echo -e "${RED}Invalid selection${NC}" ;;
                esac
                ;;
            7)
                echo -e "${GREEN}Exiting interactive mode${NC}"
                break
                ;;
            *)
                echo -e "${RED}Invalid command${NC}"
                ;;
        esac
        
        read -p "Press Enter to continue..."
    done
}

# Parse command line arguments
parse_arguments() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            -n|--name)
                CLIENT_NAME="$2"
                shift 2
                ;;
            -m|--mac)
                MAC_ADDRESS="$2"
                shift 2
                ;;
            -i|--client-id)
                CLIENT_ID="$2"
                shift 2
                ;;
            -h|--hostname)
                HOSTNAME="$2"
                shift 2
                ;;
            --interactive)
                INTERACTIVE_MODE=true
                shift
                ;;
            --help)
                echo "Usage: $0 [OPTIONS]"
                echo "Options:"
                echo "  -n, --name NAME       Client name"
                echo "  -m, --mac MAC         MAC address"
                echo "  -i, --client-id ID    Client ID"
                echo "  -h, --hostname NAME   Hostname"
                echo "  --interactive         Interactive mode"
                echo "  --help                Show this help"
                exit 0
                ;;
            *)
                echo -e "${RED}Unknown option: $1${NC}"
                exit 1
                ;;
        esac
    done
}

# Initialize client
init_client() {
    # Set default values if not provided
    if [[ -z "$CLIENT_NAME" ]]; then
        CLIENT_NAME="client_$(date +%s)"
    fi
    
    if [[ -z "$MAC_ADDRESS" ]]; then
        MAC_ADDRESS=$(generate_mac)
    fi
    
    if [[ -z "$CLIENT_ID" ]]; then
        CLIENT_ID=$(generate_client_id)
    fi
    
    if [[ -z "$HOSTNAME" ]]; then
        HOSTNAME="$CLIENT_NAME"
    fi
    
    # Show client configuration
    echo -e "${CYAN}=== Client Configuration ===${NC}"
    echo -e "Client Name: ${YELLOW}$CLIENT_NAME${NC}"
    echo -e "MAC Address: ${YELLOW}$MAC_ADDRESS${NC}"
    echo -e "Client ID: ${YELLOW}$CLIENT_ID${NC}"
    echo -e "Hostname: ${YELLOW}$HOSTNAME${NC}"
    echo
}

# Main function
main() {
    # Parse command line arguments
    parse_arguments "$@"
    
    # Initialize client
    init_client
    
    # Check if interactive mode is requested
    if [[ "$INTERACTIVE_MODE" == true ]]; then
        interactive_mode
    else
        # Run automatic client workflow
        run_client
    fi
}

# Run main function
main "$@"
