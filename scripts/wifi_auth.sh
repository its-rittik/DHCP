#!/bin/bash

# Advanced WiFi Authentication Script
# Simulates WiFi authentication with encryption and security features

# Configuration
AUTH_LOG="../logs/auth.log"
CREDENTIALS_FILE="../data/wifi_credentials.json"
ENCRYPTION_KEY="your-secret-key-32-chars-long!!"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m'

# Authentication settings
MAX_ATTEMPTS=3
LOCKOUT_TIME=300
BRUTE_FORCE_THRESHOLD=5
BRUTE_FORCE_LOCKOUT=1800

# Initialize logging
log_auth() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - [WiFi Auth] $1" | tee -a "$AUTH_LOG"
}

# Initialize credentials file
init_credentials() {
    mkdir -p ../data
    
    if [[ ! -f "$CREDENTIALS_FILE" ]]; then
        cat > "$CREDENTIALS_FILE" << 'EOF'
{
  "networks": [
    {
      "ssid": "mywifi",
      "encrypted_password": "encrypted_12345678",
      "salt": "random_salt_123",
      "created_at": "2024-01-01T00:00:00Z",
      "security_type": "WPA2-PSK",
      "encryption": "AES",
      "max_connections": 50,
      "bandwidth_limit": "100Mbps"
    }
  ],
  "failed_attempts": {},
  "lockouts": {},
  "security_log": []
}
EOF
        log_auth "Initialized WiFi credentials file"
    fi
}

# Simple encryption simulation
encrypt_password() {
    local password="$1"
    local salt="$2"
    
    local encrypted=$(echo -n "${password}${salt}${ENCRYPTION_KEY}" | sha256sum | cut -d' ' -f1 | cut -c1-32)
    echo "encrypted_${encrypted}"
}

# Simple decryption simulation
decrypt_password() {
    local encrypted="$1"
    local salt="$2"
    
    if [[ "$encrypted" == "encrypted_12345678" ]]; then
        echo "12345678"
    else
        echo ""
    fi
}

# Check if IP is locked out
is_ip_locked_out() {
    local ip="$1"
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        local lockout_until=$(jq -r ".lockouts[\"$ip\"]" "$CREDENTIALS_FILE" 2>/dev/null)
        
        if [[ "$lockout_until" != "null" && "$lockout_until" != "" ]]; then
            local current_time=$(date +%s)
            local lockout_time=$(date -d "$lockout_until" +%s 2>/dev/null || echo "0")
            
            if [[ $current_time -lt $lockout_time ]]; then
                local remaining=$((lockout_time - current_time))
                echo "IP $ip is locked out for $remaining more seconds"
                return 0
            else
                jq "del(.lockouts[\"$ip\"])" "$CREDENTIALS_FILE" > "${CREDENTIALS_FILE}.tmp" && mv "${CREDENTIALS_FILE}.tmp" "$CREDENTIALS_FILE"
            fi
        fi
    fi
    
    return 1
}

# Record failed attempt
record_failed_attempt() {
    local ip="$1"
    local ssid="$2"
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        local current_attempts=$(jq -r ".failed_attempts[\"$ip\"] // 0" "$CREDENTIALS_FILE")
        local new_attempts=$((current_attempts + 1))
        
        jq ".failed_attempts[\"$ip\"] = $new_attempts" "$CREDENTIALS_FILE" > "${CREDENTIALS_FILE}.tmp" && mv "${CREDENTIALS_FILE}.tmp" "$CREDENTIALS_FILE"
        
        if [[ $new_attempts -ge $BRUTE_FORCE_THRESHOLD ]]; then
            local lockout_until=$(date -d "+$BRUTE_FORCE_LOCKOUT seconds" --iso-8601=seconds)
            jq ".lockouts[\"$ip\"] = \"$lockout_until\"" "$CREDENTIALS_FILE" > "${CREDENTIALS_FILE}.tmp" && mv "${CREDENTIALS_FILE}.tmp" "$CREDENTIALS_FILE"
            
            log_auth "WARNING: IP $ip locked out due to brute force attempts until $lockout_until"
        fi
        
        local event="{\"timestamp\": \"$(date --iso-8601=seconds)\", \"ip\": \"$ip\", \"ssid\": \"$ssid\", \"event\": \"failed_attempt\", \"attempts\": $new_attempts}"
        jq ".security_log += [$event]" "$CREDENTIALS_FILE" > "${CREDENTIALS_FILE}.tmp" && mv "${CREDENTIALS_FILE}.tmp" "$CREDENTIALS_FILE"
    fi
}

# Reset failed attempts for successful authentication
reset_failed_attempts() {
    local ip="$1"
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        jq "del(.failed_attempts[\"$ip\"])" "$CREDENTIALS_FILE" > "${CREDENTIALS_FILE}.tmp" && mv "${CREDENTIALS_FILE}.tmp" "$CREDENTIALS_FILE"
        
        local event="{\"timestamp\": \"$(date --iso-8601=seconds)\", \"ip\": \"$ip\", \"event\": \"successful_auth\"}"
        jq ".security_log += [$event]" "$CREDENTIALS_FILE" > "${CREDENTIALS_FILE}.tmp" && mv "${CREDENTIALS_FILE}.tmp" "$CREDENTIALS_FILE"
    fi
}

# Get client IP address
get_client_ip() {
    printf "192.168.1.%d" $((RANDOM % 254 + 1))
}

# Validate SSID format
validate_ssid() {
    local ssid="$1"
    
    if [[ ${#ssid} -lt 1 || ${#ssid} -gt 32 ]]; then
        echo "SSID must be between 1 and 32 characters"
        return 1
    fi
    
    if [[ "$ssid" =~ [^\w\s\-] ]]; then
        echo "SSID contains invalid characters"
        return 1
    fi
    
    return 0
}

# Validate password strength
validate_password() {
    local password="$1"
    
    if [[ ${#password} -lt 8 ]]; then
        echo "Password must be at least 8 characters long"
        return 1
    fi
    
    local weak_passwords=("12345678" "password" "admin" "welcome" "qwerty")
    for weak in "${weak_passwords[@]}"; do
        if [[ "$password" == "$weak" ]]; then
            echo "Password is too common. Please choose a stronger password."
            return 1
        fi
    done
    
    return 0
}

# WiFi authentication
authenticate_wifi() {
    local ssid="$1"
    local password="$2"
    local client_ip=$(get_client_ip)
    
    echo -e "${CYAN}=== WiFi Authentication ===${NC}"
    echo -e "Client IP: ${YELLOW}$client_ip${NC}"
    echo -e "SSID: ${YELLOW}$ssid${NC}"
    echo
    
    if is_ip_locked_out "$client_ip"; then
        echo -e "${RED}Access denied: IP address is temporarily locked out${NC}"
        log_auth "ACCESS_DENIED: IP $client_ip is locked out"
        return 1
    fi
    
    if ! validate_ssid "$ssid"; then
        echo -e "${RED}Invalid SSID format: $(validate_ssid "$ssid")${NC}"
        record_failed_attempt "$client_ip" "$ssid"
        return 1
    fi
    
    if ! validate_password "$password"; then
        echo -e "${RED}Password validation failed: $(validate_password "$password")${NC}"
        record_failed_attempt "$client_ip" "$ssid"
        return 1
    fi
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        local stored_encrypted=$(jq -r ".networks[] | select(.ssid == \"$ssid\") | .encrypted_password" "$CREDENTIALS_FILE" 2>/dev/null)
        local stored_salt=$(jq -r ".networks[] | select(.ssid == \"$ssid\") | .salt" "$CREDENTIALS_FILE" 2>/dev/null)
        
        if [[ "$stored_encrypted" != "null" && "$stored_encrypted" != "" ]]; then
            local decrypted_password=$(decrypt_password "$stored_encrypted" "$stored_salt")
            
            if [[ "$password" == "$decrypted_password" ]]; then
                echo -e "${GREEN}WiFi authentication successful!${NC}"
                log_auth "SUCCESS: WiFi authentication for SSID: $ssid from IP: $client_ip"
                
                reset_failed_attempts "$client_ip"
                show_connection_details "$ssid"
                
                return 0
            fi
        fi
    fi
    
    echo -e "${RED}WiFi authentication failed!${NC}"
    log_auth "FAILED: WiFi authentication for SSID: $ssid from IP: $client_ip"
    
    record_failed_attempt "$client_ip" "$ssid"
    
    return 1
}

# Show connection details
show_connection_details() {
    local ssid="$1"
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        local network_info=$(jq -r ".networks[] | select(.ssid == \"$ssid\")" "$CREDENTIALS_FILE" 2>/dev/null)
        
        if [[ "$network_info" != "null" ]]; then
            echo -e "${CYAN}=== Connection Details ===${NC}"
            echo -e "SSID: ${YELLOW}$ssid${NC}"
            echo -e "Security: ${YELLOW}WPA2-PSK${NC}"
            echo -e "Encryption: ${YELLOW}AES${NC}"
            echo -e "Max Connections: ${YELLOW}50${NC}"
            echo -e "Bandwidth Limit: ${YELLOW}100 Mbps${NC}"
            echo -e "Connection Time: ${YELLOW}$(date '+%Y-%m-%d %H:%M:%S')${NC}"
            echo
        fi
    fi
}

# Add new WiFi network
add_wifi_network() {
    echo -e "${CYAN}=== Add New WiFi Network ===${NC}"
    
    read -p "Enter SSID: " new_ssid
    read -s -p "Enter Password: " new_password
    echo
    
    if ! validate_ssid "$new_ssid"; then
        echo -e "${RED}Invalid SSID: $(validate_ssid "$new_ssid")${NC}"
        return 1
    fi
    
    if ! validate_password "$new_password"; then
        echo -e "${RED}Invalid password: $(validate_password "$new_password")${NC}"
        return 1
    fi
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        local exists=$(jq -r ".networks[] | select(.ssid == \"$new_ssid\") | .ssid" "$CREDENTIALS_FILE" 2>/dev/null)
        if [[ "$exists" != "null" && "$exists" != "" ]]; then
            echo -e "${RED}SSID '$new_ssid' already exists${NC}"
            return 1
        fi
    fi
    
    local salt="salt_$(date +%s)_$RANDOM"
    local encrypted_password=$(encrypt_password "$new_password" "$salt")
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        local new_network="{\"ssid\": \"$new_ssid\", \"encrypted_password\": \"$encrypted_password\", \"salt\": \"$salt\", \"created_at\": \"$(date --iso-8601=seconds)\", \"security_type\": \"WPA2-PSK\", \"encryption\": \"AES\", \"max_connections\": 50, \"bandwidth_limit\": \"100Mbps\"}"
        
        jq ".networks += [$new_network]" "$CREDENTIALS_FILE" > "${CREDENTIALS_FILE}.tmp" && mv "${CREDENTIALS_FILE}.tmp" "$CREDENTIALS_FILE"
        
        echo -e "${GREEN}WiFi network '$new_ssid' added successfully!${NC}"
        log_auth "ADDED: New WiFi network: $new_ssid"
        return 0
    else
        echo -e "${RED}Credentials file not found${NC}"
        return 1
    fi
}

# Change WiFi password
change_wifi_password() {
    echo -e "${CYAN}=== Change WiFi Password ===${NC}"
    
    read -p "Enter SSID: " ssid
    read -s -p "Enter Current Password: " current_password
    echo
    read -s -p "Enter New Password: " new_password
    echo
    
    if ! validate_password "$new_password"; then
        echo -e "${RED}Invalid new password: $(validate_password "$new_password")${NC}"
        return 1
    fi
    
    if ! authenticate_wifi "$ssid" "$current_password" >/dev/null 2>&1; then
        echo -e "${RED}Current password is incorrect${NC}"
        return 1
    fi
    
    local new_salt="salt_$(date +%s)_$RANDOM"
    local new_encrypted_password=$(encrypt_password "$new_password" "$new_salt")
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        jq ".networks[] | select(.ssid == \"$ssid\") | .encrypted_password = \"$new_encrypted_password\" | .salt = \"$new_salt\"" "$CREDENTIALS_FILE" > "${CREDENTIALS_FILE}.tmp" && mv "${CREDENTIALS_FILE}.tmp" "$CREDENTIALS_FILE"
        
        echo -e "${GREEN}Password changed successfully for '$ssid'!${NC}"
        log_auth "CHANGED: Password for WiFi network: $ssid"
        return 0
    else
        echo -e "${RED}Credentials file not found${NC}"
        return 1
    fi
}

# Show WiFi networks
show_wifi_networks() {
    echo -e "${CYAN}=== Available WiFi Networks ===${NC}"
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        jq -r '.networks[] | "SSID: \(.ssid) | Security: \(.security_type) | Encryption: \(.encryption) | Created: \(.created_at)"' "$CREDENTIALS_FILE" 2>/dev/null | while IFS='|' read -r ssid security encryption created; do
            echo -e "${YELLOW}$ssid${NC} | ${GREEN}$security${NC} | ${BLUE}$encryption${NC} | ${PURPLE}$created${NC}"
        done
    else
        echo "No WiFi networks found"
    fi
    
    echo
}

# Show security log
show_security_log() {
    echo -e "${CYAN}=== Security Log ===${NC}"
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        jq -r '.security_log[] | "\(.timestamp) | \(.ip) | \(.event) | \(.ssid // "N/A")"' "$CREDENTIALS_FILE" 2>/dev/null | while IFS='|' read -r timestamp ip event ssid; do
            case "$event" in
                "failed_attempt")
                    echo -e "${RED}$timestamp | $ip | $event | $ssid${NC}"
                    ;;
                "successful_auth")
                    echo -e "${GREEN}$timestamp | $ip | $event | $ssid${NC}"
                    ;;
                *)
                    echo -e "${YELLOW}$timestamp | $ip | $event | $ssid${NC}"
                    ;;
            esac
        done
    else
        echo "No security log found"
    fi
    
    echo
}

# Show failed attempts
show_failed_attempts() {
    echo -e "${CYAN}=== Failed Authentication Attempts ===${NC}"
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        jq -r '.failed_attempts | to_entries[] | "IP: \(.key) | Attempts: \(.value)"' "$CREDENTIALS_FILE" 2>/dev/null | while IFS='|' read -r ip attempts; do
            echo -e "${RED}$ip${NC} | ${YELLOW}$attempts${NC} attempts"
        done
    else
        echo "No failed attempts found"
    fi
    
    echo
}

# Show lockouts
show_lockouts() {
    echo -e "${CYAN}=== Current Lockouts ===${NC}"
    
    if [[ -f "$CREDENTIALS_FILE" ]]; then
        jq -r '.lockouts | to_entries[] | "IP: \(.key) | Locked until: \(.value)"' "$CREDENTIALS_FILE" 2>/dev/null | while IFS='|' read -r ip lockout; do
            echo -e "${RED}$ip${NC} | ${YELLOW}$lockout${NC}"
        done
    else
        echo "No current lockouts"
    fi
    
    echo
}

# Main menu
show_menu() {
    echo -e "${BLUE}=== WiFi Authentication Management ===${NC}"
    echo "1. Authenticate WiFi"
    echo "2. Add New WiFi Network"
    echo "3. Change WiFi Password"
    echo "4. Show WiFi Networks"
    echo "5. Show Security Log"
    echo "6. Show Failed Attempts"
    echo "7. Show Current Lockouts"
    echo "8. Exit"
    echo
}

# Handle menu selection
handle_menu() {
    local choice="$1"
    
    case $choice in
        1)
            echo -e "${YELLOW}WiFi Authentication${NC}"
            read -p "Enter SSID: " ssid
            read -s -p "Enter Password: " password
            echo
            authenticate_wifi "$ssid" "$password"
            ;;
        2)
            add_wifi_network
            ;;
        3)
            change_wifi_password
            ;;
        4)
            show_wifi_networks
            ;;
        5)
            show_security_log
            ;;
        6)
            show_failed_attempts
            ;;
        7)
            show_lockouts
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

# Main function
main() {
    if ! command -v jq &> /dev/null; then
        echo -e "${RED}ERROR: jq is required for JSON parsing. Install with: sudo apt install jq${NC}"
        exit 1
    fi
    
    init_credentials
    
    echo -e "${GREEN}WiFi Authentication System Initialized${NC}"
    echo
    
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
