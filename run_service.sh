#!/bin/bash

# Exit on error
set -e

echo "🚀 Setting up Policy Analysis Service..."

# 1. Backend Setup
echo "🔹 Setting up Backend..."
cd backend
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi
source venv/bin/activate
pip install -r requirements.txt
cd ..

# 2. Frontend Setup
echo "🔹 Setting up Frontend..."
cd frontend
if [ ! -d "node_modules" ]; then
    npm install
fi
cd ..

# 3. Create .env if not exists
if [ ! -f "backend/.env" ]; then
    echo "🔹 Creating backend/.env file (Please update with real keys!)..."
    echo "POLICY_API_KEY=" > backend/.env
    echo "GOOGLE_API_KEY=" >> backend/.env
    echo "⚠️  WARNING: backend/.env file created. Please set your API keys in it before running."
fi

# 4. Run Services
echo "🚀 Starting Services..."
echo "   - Backend: http://localhost:8000/docs"
echo "   - Frontend: http://localhost:3000"

# Function to kill child processes on exit
cleanup() {
    echo "🛑 Shutting down..."
    kill $BACKEND_PID
    kill $FRONTEND_PID
}
trap cleanup EXIT

# Run Backend in background
cd backend
python3 -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!
cd ..

# Run Frontend
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

wait
