#!/usr/bin/env python3
"""
OOTD Database & Authentication Module with Supabase integration.
Supports Supabase Cloud (PostgreSQL + Auth) with automatic fallback to local SQLite.
"""

import os
import sqlite3
import hashlib
import secrets
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional, Dict, Any, List

# Load .env file from project root if present
def load_dotenv():
    env_path = Path(__file__).resolve().parent.parent.parent / ".env"
    if env_path.exists():
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        k, v = k.strip(), v.strip().strip('"').strip("'")
                        if k and not os.environ.get(k):
                            os.environ[k] = v
        except Exception:
            pass

load_dotenv()

# Check for Supabase credentials in environment
SUPABASE_URL = os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_KEY") or os.environ.get("VITE_SUPABASE_ANON_KEY")

supabase_client = None
if os.environ.get("OOTD_AUTH_MODE") != "local" and SUPABASE_URL and SUPABASE_KEY:
    try:
        from supabase import create_client, Client
        supabase_client: Optional[Client] = create_client(SUPABASE_URL, SUPABASE_KEY)
        print(f"Connected to Supabase at: {SUPABASE_URL}")
    except Exception as e:
        print(f"Warning: Could not connect to Supabase ({e}). Using local database.")
        supabase_client = None

# Local SQLite fallback
DB_PATH = Path(__file__).resolve().parent.parent / "ootd.db"


def get_local_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Initialize local database fallback tables."""
    with get_local_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                expires_at TIMESTAMP NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS saved_looks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                category TEXT DEFAULT 'tops',
                image_data TEXT NOT NULL,
                score TEXT,
                critique TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        if "product_url" not in {row["name"] for row in cursor.execute("PRAGMA table_info(saved_looks)")}:
            cursor.execute("ALTER TABLE saved_looks ADD COLUMN product_url TEXT")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_looks_user ON saved_looks(user_id)")
        conn.commit()


def hash_password(password: str, salt: Optional[bytes] = None) -> str:
    """PBKDF2-HMAC-SHA256 password hash for local fallback."""
    if salt is None:
        salt = secrets.token_bytes(16)
    hashed = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000)
    return f"{salt.hex()}:{hashed.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, hash_hex = stored_hash.split(":", 1)
        salt = bytes.fromhex(salt_hex)
        expected_hash = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000).hex()
        return secrets.compare_digest(hash_hex, expected_hash)
    except Exception:
        return False


def create_user(name: str, email: str, password: str) -> Dict[str, Any]:
    """Create a new user in Supabase Auth or local DB fallback."""
    name = name.strip()
    email = email.strip().lower()
    if not name:
        raise ValueError("Name is required.")
    if not email or "@" not in email:
        raise ValueError("A valid email address is required.")
    if len(password) < 6:
        raise ValueError("Password must be at least 6 characters.")

    if supabase_client:
        try:
            # Supabase sign up
            res = supabase_client.auth.sign_up({
                "email": email,
                "password": password,
                "options": {
                    "data": {"name": name}
                }
            })
            if res.user:
                return {"id": res.user.id, "name": name, "email": email}
            raise ValueError("Registration failed on Supabase.")
        except Exception as e:
            err_msg = str(e)
            if "already registered" in err_msg.lower() or "unique" in err_msg.lower():
                raise ValueError("An account with this email already exists.")
            raise ValueError(f"Supabase auth error: {err_msg}")

    # Fallback to local DB
    pw_hash = hash_password(password)
    with get_local_connection() as conn:
        cursor = conn.cursor()
        try:
            cursor.execute(
                "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                (name, email, pw_hash)
            )
            user_id = cursor.lastrowid
            conn.commit()
            return {"id": str(user_id), "name": name, "email": email}
        except sqlite3.IntegrityError:
            raise ValueError("An account with this email already exists.")


def authenticate_user(email: str, password: str) -> Optional[Dict[str, Any]]:
    """Authenticate email and password via Supabase Auth or local DB."""
    email = email.strip().lower()
    if supabase_client:
        try:
            res = supabase_client.auth.sign_in_with_password({
                "email": email,
                "password": password
            })
            if res.user and res.session:
                user_name = res.user.user_metadata.get("name") if res.user.user_metadata else email.split("@")[0]
                return {
                    "id": res.user.id,
                    "name": user_name or email.split("@")[0],
                    "email": res.user.email,
                    "access_token": res.session.access_token
                }
            return None
        except Exception:
            return None

    # Fallback to local DB
    with get_local_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, email, password_hash FROM users WHERE email = ?", (email,))
        row = cursor.fetchone()
        if not row:
            return None
        if verify_password(password, row["password_hash"]):
            return {"id": str(row["id"]), "name": row["name"], "email": row["email"]}
        return None


def create_session(user_id: Any, days_valid: int = 30) -> str:
    """Generate session token."""
    token = secrets.token_hex(32)
    expires_at = datetime.utcnow() + timedelta(days=days_valid)
    with get_local_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, str(user_id), expires_at.strftime("%Y-%m-%d %H:%M:%S"))
        )
        conn.commit()
    return token


def get_user_by_session(token: str) -> Optional[Dict[str, Any]]:
    """Validate token via Supabase or local session table."""
    if not token:
        return None

    if supabase_client:
        try:
            # Check if token is a Supabase JWT
            res = supabase_client.auth.get_user(token)
            if res and res.user:
                meta = res.user.user_metadata or {}
                name = meta.get("name") or res.user.email.split("@")[0]
                return {"id": res.user.id, "name": name, "email": res.user.email}
        except Exception:
            pass

    # Check local sessions table
    with get_local_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT u.id, u.name, u.email, s.expires_at
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token = ?
        """, (token,))
        row = cursor.fetchone()
        if row:
            try:
                expires = datetime.strptime(row["expires_at"], "%Y-%m-%d %H:%M:%S")
                if datetime.utcnow() > expires:
                    cursor.execute("DELETE FROM sessions WHERE token = ?", (token,))
                    conn.commit()
                    return None
            except Exception:
                pass
            return {"id": str(row["id"]), "name": row["name"], "email": row["email"]}

    return None


def delete_session(token: str) -> bool:
    """Sign out / delete session."""
    if not token:
        return False
    if supabase_client:
        try:
            supabase_client.auth.sign_out()
        except Exception:
            pass

    with get_local_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM sessions WHERE token = ?", (token,))
        conn.commit()
        return cursor.rowcount > 0


def save_look(user_id: Any, category: str, image_data: str, score: Optional[str] = None, critique: Optional[str] = None, product_url: Optional[str] = None) -> Any:
    """Save look to Supabase public.saved_looks or local DB."""
    if supabase_client and not str(user_id).isdigit():
        try:
            data = {
                "user_id": str(user_id),
                "category": category,
                "image_data": image_data,
                "score": score,
                "critique": critique
            }
            if product_url:
                data["product_url"] = product_url
            res = supabase_client.table("saved_looks").insert(data).execute()
            if res.data and len(res.data) > 0:
                return res.data[0]["id"]
        except Exception as e:
            print(f"Supabase save_look error: {e}. Falling back to local DB.")

    with get_local_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO saved_looks (user_id, category, image_data, score, critique, product_url)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (str(user_id), category, image_data, score, critique, product_url))
        conn.commit()
        return cursor.lastrowid


def get_user_looks(user_id: Any, limit: int = 20) -> List[Dict[str, Any]]:
    """Retrieve saved looks from Supabase or local DB."""
    if supabase_client and not str(user_id).isdigit():
        try:
            res = supabase_client.table("saved_looks") \
                .select("*") \
                .eq("user_id", str(user_id)) \
                .order("created_at", desc=True) \
                .limit(limit) \
                .execute()
            if res.data is not None:
                return res.data
        except Exception as e:
            print(f"Supabase get_user_looks error: {e}. Falling back to local DB.")

    with get_local_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, category, image_data, score, critique, product_url, created_at
            FROM saved_looks
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT ?
        """, (str(user_id), limit))
        rows = cursor.fetchall()
        return [
            {
                "id": r["id"],
                "category": r["category"],
                "image_data": r["image_data"],
                "score": r["score"],
                "critique": r["critique"],
                "product_url": r["product_url"],
                "created_at": r["created_at"]
            }
            for r in rows
        ]


def delete_look(user_id: Any, look_id: int) -> bool:
    if supabase_client and not str(user_id).isdigit():
        result = supabase_client.table("saved_looks").delete().eq("user_id", str(user_id)).eq("id", look_id).execute()
        return bool(result.data)

    with get_local_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM saved_looks WHERE user_id = ? AND id = ?",
            (str(user_id), look_id),
        )
        return cursor.rowcount > 0


init_db()
