"""
Database initialization script for RepoVanta.
Run this script to ensure the MySQL database 'repovanta' and all tables are created.
Usage:
    python init_db.py
"""
import sys
import os

# Ensure backend directory is in python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.core.config import settings
from app.database.session import init_db

def main():
    print("=" * 60)
    print("RepoVanta MySQL Database Initializer")
    print("=" * 60)
    print(f"Target Database Host : {settings.MYSQL_HOST}:{settings.MYSQL_PORT}")
    print(f"Database User        : {settings.MYSQL_USER}")
    print(f"Target Database      : {settings.MYSQL_DATABASE}")
    print("-" * 60)
    print("Attempting to connect and create schema...")
    
    success, msg = init_db()
    if success:
        print("[SUCCESS] MySQL database and all tables are ready!")
        print("Tables configured:")
        print("  - repositories")
        print("  - repository_files")
        print("  - code_symbols")
        print("  - analysis_findings")
        print("  - commits")
        print("  - conversations")
        print("  - chat_messages")
        print("  - learning_progress")
    else:
        print(f"[ERROR] Failed to initialize database: {msg}")
        print("\nTroubleshooting tips:")
        print("1. Verify MySQL Server is running on port 3306.")
        print("2. Check credentials in backend/.env (e.g. MYSQL_USER, MYSQL_PASSWORD).")
        print("3. In MySQL Workbench, you can test logging in and run: CREATE DATABASE repovanta;")
    print("=" * 60)

if __name__ == "__main__":
    main()
