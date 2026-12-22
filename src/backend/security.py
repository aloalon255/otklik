import re
import time
from datetime import datetime, timedelta, timezone
from collections import defaultdict
import jwt
from passlib.context import CryptContext

SECRET_KEY = "otklik-super-secret-jwt-key-change-in-prod"
ALGORITHM = "HS256"
TOKEN_EXPIRE_HOURS = 24

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
PHONE_REGEX = re.compile(r"^\+?[0-9]{10,15}$")
CYRILLIC_REGEX = re.compile(r"[А-Яа-яЁё]")
LATIN_REGEX = re.compile(r"[A-Za-z]")
DIGIT_REGEX = re.compile(r"[0-9]")
SPECIAL_REGEX = re.compile(r"[!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>/?`~]")

auth_attempts = defaultdict(list)
auth_blocked_until = {}

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(hours=TOKEN_EXPIRE_HOURS)
    payload = {"sub": str(user_id), "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def decode_access_token(token: str):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return int(payload.get("sub"))
    except Exception:
        return None

def is_valid_email(value: str) -> bool:
    return bool(EMAIL_REGEX.match(value.strip()))

def is_valid_phone(value: str) -> bool:
    cleaned = re.sub(r"[\s\-()]", "", value.strip())
    return bool(PHONE_REGEX.match(cleaned))

def normalize_phone(value: str) -> str:
    return re.sub(r"[\s\-()]", "", value.strip())

def validate_password_strength(password: str):
    if len(password) < 8:
        return False, "Пароль должен быть не короче 8 символов"
    if CYRILLIC_REGEX.search(password):
        return False, "Кириллица в пароле запрещена"
    if not LATIN_REGEX.search(password):
        return False, "Пароль должен содержать латинские буквы"
    if not DIGIT_REGEX.search(password):
        return False, "Пароль должен содержать цифры"
    if not SPECIAL_REGEX.search(password):
        return False, "Пароль должен содержать специальный символ"
    return True, ""

def check_rate_limit(key: str):
    now = time.time()
    blocked_until = auth_blocked_until.get(key, 0)
    if now < blocked_until:
        remaining = int(blocked_until - now)
        return False, remaining
    attempts = [t for t in auth_attempts[key] if now - t < 60]
    auth_attempts[key] = attempts
    if len(attempts) >= 5:
        auth_blocked_until[key] = now + 300
        auth_attempts[key] = []
        return False, 300
    auth_attempts[key].append(now)
    return True, 0