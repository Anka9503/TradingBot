#!/bin/bash
# ============================================
# ANKA Trading Dashboard Launcher
# Double-click this file to start the bot
# ============================================

# 1. Get the directory where this script is located
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

# 2. Load shell profiles to ensure npm, python3 are in PATH
# Try all common profile files
for profile in ~/.zprofile ~/.zshrc ~/.bash_profile ~/.bashrc ~/.profile; do
    [ -f "$profile" ] && source "$profile" 2>/dev/null
done

# Add common tool paths (Homebrew, nvm, etc.)
export PATH="/usr/local/bin:/opt/homebrew/bin:/opt/homebrew/sbin:$PATH"

# NVM support
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && source "$NVM_DIR/nvm.sh" 2>/dev/null

echo "=========================================="
echo "⚡ ANKA Trading Dashboard"
echo "=========================================="
echo ""

# 3. Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python3 not found!"
    echo "💡 Install: brew install python3"
    echo ""
    read -p "Press Enter to close..."
    exit 1
fi

# 4. Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "❌ npm not found!"
    echo "💡 Install Node.js: https://nodejs.org/"
    echo ""
    read -p "Press Enter to close..."
    exit 1
fi

echo "✅ Python3: $(python3 --version)"
echo "✅ npm: $(npm --version)"
echo "✅ Node:  $(node --version)"
echo ""

# 5. Start the Dashboard
python3 run_dashboard.py

echo ""
echo "=========================================="
echo "✅ Dashboard has been stopped."
echo "=========================================="
read -p "Press Enter to close this window..."
