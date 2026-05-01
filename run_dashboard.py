import subprocess
import time
import os
import sys
import socket
import webbrowser
import signal

BACKEND_PORT = 8000
FRONTEND_PORT = 5173

def is_port_in_use(port):
    """Check if a port is in use."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(1)
        return s.connect_ex(('127.0.0.1', port)) == 0

def kill_port(port):
    """Force kill any process using a specific port."""
    try:
        result = subprocess.run(
            ['lsof', '-ti', f':{port}'],
            capture_output=True, text=True, timeout=5
        )
        pids = result.stdout.strip().split('\n')
        for pid in pids:
            if pid.strip():
                try:
                    os.kill(int(pid.strip()), signal.SIGKILL)
                except (ProcessLookupError, ValueError):
                    pass
    except Exception:
        pass

def wait_for_port(port, timeout=30):
    """Wait until a port becomes available (server starts listening)."""
    start = time.time()
    while time.time() - start < timeout:
        if is_port_in_use(port):
            return True
        time.sleep(0.5)
    return False

def find_npm():
    """Find npm executable path."""
    # Common npm locations on macOS
    search_paths = [
        '/usr/local/bin/npm',
        '/opt/homebrew/bin/npm',
        os.path.expanduser('~/.nvm/versions/node'),
    ]
    
    # Try which first
    try:
        result = subprocess.run(['which', 'npm'], capture_output=True, text=True, timeout=5)
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout.strip()
    except Exception:
        pass
    
    # Check known paths
    for p in search_paths:
        if os.path.isfile(p):
            return p
    
    # Check nvm directory
    nvm_dir = os.path.expanduser('~/.nvm/versions/node')
    if os.path.isdir(nvm_dir):
        versions = sorted(os.listdir(nvm_dir), reverse=True)
        for v in versions:
            npm_path = os.path.join(nvm_dir, v, 'bin', 'npm')
            if os.path.isfile(npm_path):
                return npm_path
    
    return 'npm'  # Fallback to PATH

def run_dashboard():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    dashboard_dir = os.path.join(base_dir, "dashboard")

    print("=" * 50)
    print("⚡ MetaAI Trading Dashboard Launcher")
    print("=" * 50)

    # ---- STEP 1: Clean up old processes on both ports ----
    print("\n🧹 Cleaning up old processes...")
    kill_port(FRONTEND_PORT)
    kill_port(FRONTEND_PORT + 1)  # 5174 fallback port too
    time.sleep(1)
    
    # Verify port is now free
    if is_port_in_use(FRONTEND_PORT):
        print(f"⚠️  Port {FRONTEND_PORT} is still in use. Attempting force kill...")
        os.system(f"kill -9 $(lsof -t -i:{FRONTEND_PORT}) 2>/dev/null")
        time.sleep(2)

    # ---- STEP 2: Start Backend (Bot + API) ----
    backend_process = None
    bot_log_path = os.path.join(base_dir, "bot_output.log")
    frontend_log_path = os.path.join(base_dir, "frontend.log")
    
    if not is_port_in_use(BACKEND_PORT):
        print(f"\n🚀 Starting Trading Bot Backend on port {BACKEND_PORT}...")
        bot_log_file = open(bot_log_path, 'w')
        backend_process = subprocess.Popen(
            [sys.executable, "trading_bot.py"],
            cwd=base_dir,
            stdout=bot_log_file,
            stderr=subprocess.STDOUT
        )
        print("⏳ Waiting for backend API to be ready...")
        if wait_for_port(BACKEND_PORT, timeout=30):
            print(f"✅ Backend API ready on http://localhost:{BACKEND_PORT}")
        else:
            print("⚠️  Backend API took too long to start. Continuing anyway...")
    else:
        print(f"\n✅ Backend API already running on port {BACKEND_PORT}")

    # ---- STEP 3: Start Frontend (Vite) ----
    print(f"\n🖥️  Starting Dashboard Frontend on port {FRONTEND_PORT}...")
    npm_path = find_npm()
    
    try:
        # Use --strictPort so it fails instead of switching to 5174
        fe_log_file = open(frontend_log_path, 'w')
        frontend_process = subprocess.Popen(
            [npm_path, "run", "dev", "--", "--port", str(FRONTEND_PORT), "--strictPort", "--host"],
            cwd=dashboard_dir,
            stdout=fe_log_file,
            stderr=subprocess.STDOUT
        )
    except FileNotFoundError:
        print(f"❌ ERROR: npm command not found at '{npm_path}'!")
        print("💡 Please install Node.js: https://nodejs.org/")
        if backend_process:
            backend_process.terminate()
        sys.exit(1)

    # ---- STEP 4: Wait for frontend to be ready, THEN open browser ----
    print("⏳ Waiting for frontend to be ready...")
    if wait_for_port(FRONTEND_PORT, timeout=20):
        # Small extra delay to ensure Vite is fully ready
        time.sleep(1)
        dashboard_url = f"http://localhost:{FRONTEND_PORT}"
        print(f"\n{'=' * 50}")
        print(f"✅ Dashboard is ready!")
        print(f"   🌐 Dashboard: {dashboard_url}")
        print(f"   🔌 Backend:   http://localhost:{BACKEND_PORT}")
        print(f"{'=' * 50}")
        
        # Open browser
        webbrowser.open(dashboard_url)
        print("\n🌐 Browser opened. Press Ctrl+C to stop all services.\n")
    else:
        print("⚠️  Frontend didn't start on expected port.")
        print("    Check if npm/node is properly installed.")
        # Try to check if it started on a different port
        if is_port_in_use(FRONTEND_PORT + 1):
            alt_url = f"http://localhost:{FRONTEND_PORT + 1}"
            print(f"    Found frontend on {alt_url} instead!")
            webbrowser.open(alt_url)

    # ---- STEP 5: Monitor processes ----
    try:
        while True:
            time.sleep(2)
            if backend_process and backend_process.poll() is not None:
                print("❌ Backend process exited unexpectedly!")
                try:
                    with open(bot_log_path, 'r') as f:
                        lines = f.readlines()
                        print(f"   Last log: {''.join(lines[-5:])}")
                except Exception:
                    pass
                break
            if frontend_process.poll() is not None:
                print("❌ Frontend process exited unexpectedly!")
                try:
                    with open(frontend_log_path, 'r') as f:
                        lines = f.readlines()
                        print(f"   Last log: {''.join(lines[-5:])}")
                except Exception:
                    pass
                break
    except KeyboardInterrupt:
        print("\n🛑 Stopping services...")
    finally:
        # Clean shutdown
        for process, name in [(backend_process, "Backend"), (frontend_process, "Frontend")]:
            if process and process.poll() is None:
                try:
                    process.terminate()
                    process.wait(timeout=5)
                    print(f"   ✅ {name} stopped.")
                except subprocess.TimeoutExpired:
                    process.kill()
                    print(f"   ⚠️  {name} force killed.")
                except Exception:
                    pass
        
        # Final port cleanup
        kill_port(FRONTEND_PORT)
        kill_port(FRONTEND_PORT + 1)
        print("\n✅ All services stopped. Goodbye!")

if __name__ == "__main__":
    run_dashboard()
