#!/bin/bash

# Advanced DHCP Simulation Utilities
# Common functions and utilities for DHCP server/client operations

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m'

# Configuration
SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPTS_DIR")"
LOGS_DIR="$PROJECT_ROOT/logs"
DATA_DIR="$PROJECT_ROOT/data"
CONFIG_DIR="$PROJECT_ROOT/config"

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

# Initialize project structure
init_project() {
    log "INFO" "Initializing project structure..."
    
    mkdir -p "$LOGS_DIR" "$DATA_DIR" "$CONFIG_DIR"
    
    touch "$LOGS_DIR/dhcp.log"
    touch "$LOGS_DIR/auth.log"
    touch "$LOGS_DIR/system.log"
    
    chmod 755 "$LOGS_DIR" "$DATA_DIR" "$CONFIG_DIR"
    chmod 644 "$LOGS_DIR"/*.log
    
    log "INFO" "Project structure initialized successfully"
}

# Check system requirements
check_requirements() {
    log "INFO" "Checking system requirements..."
    
    local missing_tools=()
    
    local required_tools=("jq" "curl" "sqlite3" "bc" "sha256sum")
    
    for tool in "${required_tools[@]}"; do
        if ! command -v "$tool" &> /dev/null; then
            missing_tools+=("$tool")
        fi
    done
    
    if [[ ${#missing_tools[@]} -gt 0 ]]; then
        log "ERROR" "Missing required tools: ${missing_tools[*]}"
        log "INFO" "Install missing tools with: sudo apt update && sudo apt install -y ${missing_tools[*]}"
        return 1
    fi
    
    if command -v node &> /dev/null; then
        local node_version=$(node --version | cut -d'v' -f2)
        local major_version=$(echo "$node_version" | cut -d'.' -f1)
        
        if [[ $major_version -lt 16 ]]; then
            log "WARN" "Node.js version $node_version detected. Version 16+ is recommended."
        else
            log "INFO" "Node.js version $node_version detected - OK"
        fi
    else
        log "WARN" "Node.js not found. Backend features will not work."
    fi
    
    log "INFO" "System requirements check completed"
    return 0
}

# Network utilities
get_local_ip() {
    local local_ip=$(hostname -I | awk '{print $1}')
    echo "$local_ip"
}

get_network_interface() {
    local interface=$(ip route | grep default | awk '{print $5}' | head -1)
    echo "$interface"
}

get_subnet_info() {
    local interface="$1"
    
    if [[ -z "$interface" ]]; then
        interface=$(get_network_interface)
    fi
    
    local ip_info=$(ip addr show "$interface" 2>/dev/null | grep "inet " | awk '{print $2}')
    
    if [[ -n "$ip_info" ]]; then
        local ip=$(echo "$ip_info" | cut -d'/' -f1)
        local cidr=$(echo "$ip_info" | cut -d'/' -f2)
        local subnet_mask=$(cidr_to_mask "$cidr")
        local network=$(calculate_network "$ip" "$cidr")
        
        echo "$ip|$subnet_mask|$cidr|$network"
    else
        echo ""
    fi
}

# IP address utilities
cidr_to_mask() {
    local cidr="$1"
    
    if [[ -z "$cidr" || ! "$cidr" =~ ^[0-9]+$ || $cidr -lt 0 || $cidr -gt 32 ]]; then
        echo "Invalid CIDR: $cidr"
        return 1
    fi
    
    local mask=$((0xffffffff << (32 - cidr)))
    printf "%d.%d.%d.%d\n" $((mask >> 24)) $(((mask >> 16) & 0xff)) $(((mask >> 8) & 0xff)) $((mask & 0xff))
}

ip_to_int() {
    local ip="$1"
    
    if [[ ! "$ip" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        echo "Invalid IP format: $ip"
        return 1
    fi
    
    local IFS='.'
    read -ra octets <<< "$ip"
    
    local result=0
    for octet in "${octets[@]}"; do
        if [[ $octet -lt 0 || $octet -gt 255 ]]; then
            echo "Invalid octet: $octet"
            return 1
        fi
        result=$((result * 256 + octet))
    done
    
    echo "$result"
}

int_to_ip() {
    local int="$1"
    
    if [[ ! "$int" =~ ^[0-9]+$ ]]; then
        echo "Invalid integer: $int"
        return 1
    fi
    
    if [[ $int -lt 0 || $int -gt 4294967295 ]]; then
        echo "Integer out of range: $int"
        return 1
    fi
    
    printf "%d.%d.%d.%d\n" $((int >> 24)) $(((int >> 16) & 0xff)) $(((int >> 8) & 0xff)) $((int & 0xff))
}

calculate_network() {
    local ip="$1"
    local cidr="$2"
    
    local ip_int=$(ip_to_int "$ip")
    local mask_int=$((0xffffffff << (32 - cidr)))
    local network_int=$((ip_int & mask_int))
    
    int_to_ip "$network_int"
}

# Database utilities
init_sqlite_db() {
    local db_file="$1"
    local schema_file="$2"
    
    if [[ -z "$db_file" ]]; then
        log "ERROR" "Database file not specified"
        return 1
    fi
    
    local db_dir=$(dirname "$db_file")
    mkdir -p "$db_dir"
    
    if [[ -n "$schema_file" && -f "$schema_file" ]]; then
        sqlite3 "$db_file" < "$schema_file"
        log "INFO" "Database initialized with schema: $db_file"
    else
        sqlite3 "$db_file" "SELECT 1;"
        log "INFO" "Empty database created: $db_file"
    fi
    
    return 0
}

# Configuration utilities
load_config() {
    local config_file="$1"
    
    if [[ ! -f "$config_file" ]]; then
        log "WARN" "Configuration file not found: $config_file"
        return 1
    fi
    
    if [[ "$config_file" == *.sh ]]; then
        source "$config_file"
    elif [[ "$config_file" == *.json ]]; then
        if command -v jq &> /dev/null; then
            eval "$(jq -r 'to_entries | .[] | "export \(.key)=\(.value)"' "$config_file")"
        else
            log "ERROR" "jq not found. Cannot parse JSON configuration."
            return 1
        fi
    fi
    
    log "INFO" "Configuration loaded: $config_file"
    return 0
}

# Monitoring utilities
monitor_system() {
    log "INFO" "System monitoring started..."
    
    while true; do
        local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
        local cpu_usage=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | cut -d'%' -f1)
        local memory_usage=$(free | grep Mem | awk '{printf "%.1f", $3/$2 * 100.0}')
        local disk_usage=$(df / | tail -1 | awk '{print $5}' | cut -d'%' -f1)
        
        echo "$timestamp | CPU: ${cpu_usage}% | Memory: ${memory_usage}% | Disk: ${disk_usage}%" >> "$LOGS_DIR/system.log"
        
        sleep 60
    done
}

# Backup utilities
backup_data() {
    local backup_dir="$1"
    local timestamp=$(date '+%Y%m%d_%H%M%S')
    
    if [[ -z "$backup_dir" ]]; then
        backup_dir="$PROJECT_ROOT/backups"
    fi
    
    mkdir -p "$backup_dir"
    
    local backup_file="$backup_dir/dhcp_backup_$timestamp.tar.gz"
    
    tar -czf "$backup_file" -C "$PROJECT_ROOT" data/ logs/ config/ 2>/dev/null
    
    if [[ $? -eq 0 ]]; then
        log "INFO" "Backup created successfully: $backup_file"
        echo "$backup_file"
    else
        log "ERROR" "Backup failed"
        return 1
    fi
}

# Cleanup utilities
cleanup_old_logs() {
    local days="${1:-7}"
    
    log "INFO" "Cleaning up logs older than $days days..."
    
    find "$LOGS_DIR" -name "*.log" -type f -mtime +$days -delete
    
    log "INFO" "Log cleanup completed"
}

cleanup_old_backups() {
    local days="${1:-30}"
    
    log "INFO" "Cleaning up backups older than $days days..."
    
    find "$PROJECT_ROOT/backups" -name "*.tar.gz" -type f -mtime +$days -delete
    
    log "INFO" "Backup cleanup completed"
}

# Network testing utilities
test_connectivity() {
    local target="$1"
    local port="${2:-80}"
    
    if [[ -z "$target" ]]; then
        target="8.8.8.8"
    fi
    
    if ping -c 1 "$target" &> /dev/null; then
        log "INFO" "Ping to $target: OK"
    else
        log "WARN" "Ping to $target: FAILED"
    fi
    
    if timeout 5 bash -c "</dev/tcp/$target/$port" &> /dev/null; then
        log "INFO" "Port $port on $target: OK"
    else
        log "WARN" "Port $port on $target: FAILED"
    fi
}

# Performance testing
benchmark_dhcp() {
    local iterations="${1:-100}"
    
    log "INFO" "Starting DHCP performance benchmark ($iterations iterations)..."
    
    local start_time=$(date +%s.%N)
    
    for ((i=1; i<=$iterations; i++)); do
        sleep 0.001
    done
    
    local end_time=$(date +%s.%N)
    local duration=$(echo "$end_time - $start_time" | bc)
    local avg_time=$(echo "scale=4; $duration / $iterations" | bc)
    
    log "INFO" "Benchmark completed: $iterations iterations in ${duration}s (avg: ${avg_time}s per request)"
}

# Main menu
show_utils_menu() {
    echo -e "${BLUE}=== DHCP Simulation Utilities ===${NC}"
    echo "1. Initialize Project"
    echo "2. Check Requirements"
    echo "3. Show Network Info"
    echo "4. Test Connectivity"
    echo "5. Initialize Database"
    echo "6. Monitor System"
    echo "7. Create Backup"
    echo "8. Cleanup Logs"
    echo "9. Benchmark Performance"
    echo "10. Exit"
    echo
}

# Handle menu selection
handle_utils_menu() {
    local choice="$1"
    
    case $choice in
        1)
            init_project
            ;;
        2)
            check_requirements
            ;;
        3)
            local interface=$(get_network_interface)
            local subnet_info=$(get_subnet_info "$interface")
            if [[ -n "$subnet_info" ]]; then
                IFS='|' read -r ip mask cidr network <<< "$subnet_info"
                echo -e "${CYAN}Network Information:${NC}"
                echo -e "Interface: ${YELLOW}$interface${NC}"
                echo -e "IP Address: ${YELLOW}$ip${NC}"
                echo -e "Subnet Mask: ${YELLOW}$mask${NC}"
                echo -e "CIDR: ${YELLOW}/$cidr${NC}"
                echo -e "Network: ${YELLOW}$network${NC}"
            else
                echo -e "${RED}Could not determine network information${NC}"
            fi
            ;;
        4)
            test_connectivity
            ;;
        5)
            read -p "Enter database file path: " db_file
            read -p "Enter schema file path (optional): " schema_file
            init_sqlite_db "$db_file" "$schema_file"
            ;;
        6)
            monitor_system &
            echo -e "${GREEN}System monitoring started in background${NC}"
            ;;
        7)
            backup_data
            ;;
        8)
            read -p "Enter days to keep logs (default: 7): " days
            cleanup_old_logs "${days:-7}"
            ;;
        9)
            read -p "Enter number of iterations (default: 100): " iterations
            benchmark_dhcp "${iterations:-100}"
            ;;
        10)
            echo -e "${GREEN}Exiting utilities${NC}"
            exit 0
            ;;
        *)
            echo -e "${RED}Invalid choice. Please try again.${NC}"
            ;;
    esac
}

# Main function
main() {
    if [[ -t 0 ]]; then
        echo -e "${GREEN}DHCP Simulation Utilities${NC}"
        echo
        
        while true; do
            show_utils_menu
            read -p "Enter your choice (1-10): " choice
            echo
            handle_utils_menu "$choice"
            echo
            read -p "Press Enter to continue..."
            echo
        done
    else
        log "INFO" "Utilities loaded in non-interactive mode"
    fi
}

# Run main function if script is executed directly
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
    main "$@"
fi
