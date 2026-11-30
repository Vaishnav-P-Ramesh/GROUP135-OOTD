#!/usr/bin/env python3
"""
OOTD SQLite Database & Authentication Engine.
Handles schema initialization, password hashing (PBKDF2),
session tokens, and user look history.
"""

import sqlite3
import hashlib
import secrets
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional, Dict, Any, List

DB_PATH = Path(__file__).resolve().parent.parent / "ootd.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Initialize database tables with constraints and indexes."""
    with get_connection() as conn:
        cursor = conn.cursor()
        
        # Users table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        
        # Auth Sessions table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                expires_at TIMESTAMP NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
        """)
        
        # User Saved Looks (Wardrobe History)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS saved_looks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                category TEXT DEFAULT 'tops',
                image_data TEXT NOT NULL,
                score TEXT,
                critique TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
        """)
        
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_looks_user ON saved_looks(user_id)")
        conn.commit()


def hash_password(password: str, salt: Optional[bytes] = None) -> str:
    """Hash password using PBKDF2-HMAC-SHA256 with 100,000 iterations."""
    if salt is None:
        salt = secrets.token_bytes(16)
    hashed = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000)
    return f"{salt.hex()}:{hashed.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify password against stored salt:hash string."""
    try:
        salt_hex, hash_hex = stored_hash.split(":", 1)
        salt = bytes.fromhex(salt_hex)
        expected_hash = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000).hex()
        return secrets.compare_digest(hash_hex, expected_hash)
    except Exception:
        return False


def create_user(name: str, email: str, password: str) -> Dict[str, Any]:
    """Create a new user. Raises ValueError if email is invalid or already registered."""
    name = name.strip()
    email = email.strip().lower()
    if not name:
        raise ValueError("Name is required.")
    if not email or "@" not in email or "." not in email:
        raise ValueError("A valid email address is required.")
    if len(password) < 6:
        raise ValueError("Password must be at least 6 characters.")

    pw_hash = hash_password(password)
    with get_connection() as conn:
        cursor = conn.cursor()
        try:
            cursor.execute(
                "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                (name, email, pw_hash)
            )
            user_id = cursor.lastrowid
            conn.commit()
            return {"id": user_id, "name": name, "email": email}
        except sqlite3.IntegrityError:
            raise ValueError("An account with this email already exists.")


def authenticate_user(email: str, password: str) -> Optional[Dict[str, Any]]:
    """Authenticate email and password. Returns user dict on success, None on failure."""
    email = email.strip().lower()
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, email, password_hash FROM users WHERE email = ?", (email,))
        row = cursor.fetchone()
        if not row:
            return None
        if verify_password(password, row["password_hash"]):
            return {"id": row["id"], "name": row["name"], "email": row["email"]}
        return None


def create_session(user_id: int, days_valid: int = 30) -> str:
    """Generate a crypto-secure session token valid for specified days."""
    token = secrets.token_hex(32)
    expires_at = datetime.utcnow() + timedelta(days=days_valid)
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, user_id, expires_at.strftime("%Y-%m-%d %H:%M:%S"))
        )
        conn.commit()
    return token


def get_user_by_session(token: str) -> Optional[Dict[str, Any]]:
    """Fetch user by active session token. Returns user dict or None."""
    if not token:
        return None
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT u.id, u.name, u.email, s.expires_at
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token = ?
        """, (token,))
        row = cursor.fetchone()
        if not row:
            return None
        # Check expiration
        try:
            expires = datetime.strptime(row["expires_at"], "%Y-%m-%d %H:%M:%S")
            if datetime.utcnow() > expires:
                # Expired: delete session
                cursor.execute("DELETE FROM sessions WHERE token = ?", (token,))
                conn.commit()
                return None
        except Exception:
            pass
        return {"id": row["id"], "name": row["name"], "email": row["email"]}


def delete_session(token: str) -> bool:
    """Delete session token (logout)."""
    if not token:
        return False
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM sessions WHERE token = ?", (token,))
        conn.commit()
        return cursor.rowcount > 0


def save_look(user_id: int, category: str, image_data: str, score: Optional[str] = None, critique: Optional[str] = None) -> int:
    """Save a generated look to user's wardrobe."""
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO saved_looks (user_id, category, image_data, score, critique)
            VALUES (?, ?, ?, ?, ?)
        """, (user_id, category, image_data, score, critique))
        conn.commit()
        return cursor.lastrowid


def get_user_looks(user_id: int, limit: int = 20) -> List[Dict[str, Any]]:
    """Get all saved looks for a user, sorted newest first."""
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, category, image_data, score, critique, created_at
            FROM saved_looks
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT ?
        """, (user_id, limit))
        rows = cursor.fetchall()
        return [
            {
                "id": r["id"],
                "category": r["category"],
                "image_data": r["image_data"],
                "score": r["score"],
                "critique": r["critique"],
                "created_at": r["created_at"]
            }
            for r in rows
        ]


# Initialize schema automatically when module is loaded
init_db()
