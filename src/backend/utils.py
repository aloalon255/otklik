import os
import uuid
import random
from io import BytesIO
from datetime import datetime, timedelta, timezone
from PIL import Image
from models import ActionLog, User

def save_compressed_image(file_bytes: bytes, folder: str) -> str:
    os.makedirs(folder, exist_ok=True)
    img = Image.open(BytesIO(file_bytes))
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    img.thumbnail((854, 480))
    filename = f"{uuid.uuid4().hex}.jpg"
    full_path = os.path.join(folder, filename)
    img.save(full_path, format="JPEG", quality=80, optimize=True)
    return filename

def add_log(db, actor_unique_id: str, action: str, details: str = ""):
    log = ActionLog(actor_unique_id=actor_unique_id, action=action, details=details)
    db.add(log)
    db.commit()

def generate_unique_id(db) -> str:
    while True:
        uid = "".join([str(random.randint(0, 9)) for _ in range(9)])
        if uid == "000000000":
            continue
        if not db.query(User).filter(User.unique_id == uid).first():
            return uid

DURATION_MAP = {
    "5m": timedelta(minutes=5),
    "15m": timedelta(minutes=15),
    "30m": timedelta(minutes=30),
    "1h": timedelta(hours=1),
    "12h": timedelta(hours=12),
    "1d": timedelta(days=1),
    "1w": timedelta(weeks=1),
    "1m": timedelta(days=30),
    "1y": timedelta(days=365),
}

DURATION_LABELS_RU = {
    "permanent": "бессрочно",
    "5m": "5 минут",
    "15m": "15 минут",
    "30m": "30 минут",
    "1h": "1 час",
    "12h": "12 часов",
    "1d": "1 день",
    "1w": "1 неделю",
    "1m": "1 месяц",
    "1y": "1 год",
}

def compute_until(duration_code: str):
    if not duration_code or duration_code == "permanent":
        return None
    delta = DURATION_MAP.get(duration_code)
    if not delta:
        return None
    return datetime.now(timezone.utc) + delta