import os, json, random, string, calendar
from datetime import datetime, timedelta, timezone
from typing import Optional, List
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, Request, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc, asc

from database import Base, engine, get_db
from models import (
    User, Feedback, Notification, ActionLog, Announcement, AnnouncementDismissal,
    NotificationDismissal, AnnouncementResponse, FeedbackProfile, FeedbackCampaign,
    CampaignResponse, SupportTicket, SupportMessage, SiteFeedback, PromoCode, Subscription
)
from schemas import (
    RegisterRequest, LoginRequest, ProfileUpdateRequest, SettingsUpdateRequest,
    FeedbackStatusUpdate, UserAdminUpdate, AnnouncementCreate, AnnouncementUpdate,
    CampaignCreate, CampaignRespond, ShopPurchaseRequest, PromoCodeCreate, SiteFeedbackUpdate
)
from security import (
    hash_password, verify_password, create_access_token, decode_access_token,
    is_valid_email, is_valid_phone, normalize_phone, validate_password_strength, check_rate_limit
)
from utils import save_compressed_image, add_log, generate_unique_id, DURATION_MAP, DURATION_LABELS_RU

Base.metadata.create_all(bind=engine)
os.makedirs("uploads/avatars", exist_ok=True)
os.makedirs("uploads/feedback", exist_ok=True)
os.makedirs("uploads/support", exist_ok=True)
os.makedirs("uploads/profiles", exist_ok=True)

app = FastAPI(title="Otklik API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

MSK_TZ = timezone(timedelta(hours=3))
STATUS_RU = {"new": "Новый", "in_review": "На рассмотрении", "approved": "Одобрен", "rejected": "Отклонён"}
STATUS_EN = {"new": "New", "in_review": "In Review", "approved": "Approved", "rejected": "Rejected"}
ROLE_ORDER = ["user", "feedback", "moderator", "admin"]
TARIFFS = {
    "month": {"label": "Месяц", "price": 299, "days": 30},
    "halfyear": {"label": "Полгода", "price": 1499, "days": 182},
    "year": {"label": "Год", "price": 2499, "days": 365},
}

def to_iso_utc(dt):
    if not dt: return None
    if dt.tzinfo is None: dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()

def as_utc(dt):
    if dt is None: return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt

def parse_json_list(s):
    if not s: return []
    try: return json.loads(s)
    except Exception: return []

def parse_json_obj(s):
    if not s: return {}
    try: return json.loads(s)
    except Exception: return {}

def get_duration_delta(duration_str: str) -> timedelta:
    if not duration_str or duration_str == "permanent":
        return timedelta(days=36500)
    return DURATION_MAP.get(duration_str, timedelta(days=1))

def check_and_clear_expirations(user: User, db: Session):
    now = datetime.now(timezone.utc)
    changed = False
    if user.is_blocked and user.blocked_until and as_utc(user.blocked_until) <= now:
        user.is_blocked = False; user.blocked_until = None; changed = True
    if user.is_muted and user.muted_until and as_utc(user.muted_until) <= now:
        user.is_muted = False; user.muted_until = None; changed = True
    if changed:
        db.commit(); db.refresh(user)

def serialize_user(user: User):
    now = datetime.now(timezone.utc)
    roles_set = {"user"}
    if (user.role == "feedback" or user.role in ("moderator", "admin") or user.is_protected_admin
            or (user.feedback_until and as_utc(user.feedback_until) > now)):
        roles_set.add("feedback")
    if user.role in ("moderator", "admin"):
        roles_set.add("moderator")
    if user.role == "admin" or user.is_protected_admin:
        roles_set.add("admin")
    roles = [r for r in ROLE_ORDER if r in roles_set]
    if user.role_pref_mode == "highest":
        active_role = roles[-1] if roles else "user"
    else:
        active_role = user.last_selected_role if user.last_selected_role in roles else (roles[-1] if roles else "user")
    return {
        "id": user.id, "unique_id": user.unique_id, "login": user.login,
        "email": user.email, "phone": user.phone, "name": user.name,
        "role": user.role, "available_roles": roles,
        "active_role": active_role, "is_protected_admin": user.is_protected_admin,
        "is_blocked": user.is_blocked, "blocked_until": to_iso_utc(user.blocked_until),
        "is_muted": user.is_muted, "muted_until": to_iso_utc(user.muted_until),
        "avatar_url": user.avatar_url, "theme": user.theme, "language": user.language,
        "role_pref_mode": user.role_pref_mode, "last_selected_role": user.last_selected_role,
        "notification_level": user.notification_level,
        "feedback_until": to_iso_utc(user.feedback_until),
        "created_at": to_iso_utc(user.created_at),
    }

def get_current_user(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Требуется авторизация")
    token = authorization.split(" ", 1)[1]
    user_id = decode_access_token(token)
    if not user_id: raise HTTPException(status_code=401, detail="Недействительный или истекший токен")
    user = db.query(User).filter(User.id == user_id).first()
    if not user: raise HTTPException(status_code=401, detail="Пользователь не найден")
    check_and_clear_expirations(user, db)
    if user.is_blocked:
        if user.blocked_until:
            until_str = as_utc(user.blocked_until).astimezone(MSK_TZ).strftime("%d.%m.%Y %H:%M MSK")
            raise HTTPException(status_code=403, detail=f"Аккаунт заблокирован до {until_str}")
        raise HTTPException(status_code=403, detail="Аккаунт заблокирован бессрочно")
    return user

def require_moderator(user: User = Depends(get_current_user)):
    if user.role not in ("moderator", "admin"):
        raise HTTPException(status_code=403, detail="Недостаточно прав")
    return user

def require_admin(user: User = Depends(get_current_user)):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Только для администратора")
    return user

def generate_code(db, model, field="code", length=6):
    alphabet = string.ascii_uppercase + string.digits
    for _ in range(50):
        code = "".join(random.choice(alphabet) for _ in range(length))
        if not db.query(model).filter(getattr(model, field) == code).first():
            return code
    raise HTTPException(status_code=500, detail="Не удалось сгенерировать код")

@app.post("/api/auth/register")
def register(data: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    allowed, wait_sec = check_rate_limit(f"auth:{client_ip}")
    if not allowed: raise HTTPException(status_code=429, detail=f"Слишком много попыток. Подождите {wait_sec} сек.")
    if len(data.login.strip()) > 35: raise HTTPException(status_code=400, detail="Логин не должен превышать 35 символов")
    if data.password != data.confirm_password: raise HTTPException(status_code=400, detail="Пароли не совпадают")
    ok, err = validate_password_strength(data.password)
    if not ok: raise HTTPException(status_code=400, detail=err)
    contact = data.contact.strip(); email = None; phone = None
    if is_valid_email(contact): email = contact.lower()
    elif is_valid_phone(contact): phone = normalize_phone(contact)
    else: raise HTTPException(status_code=400, detail="Введите корректную почту или номер телефона")
    if db.query(User).filter(User.login == data.login.strip()).first(): raise HTTPException(status_code=400, detail="Логин уже занят")
    if email and db.query(User).filter(User.email == email).first(): raise HTTPException(status_code=400, detail="Почта уже зарегистрирована")
    if phone and db.query(User).filter(User.phone == phone).first(): raise HTTPException(status_code=400, detail="Телефон уже зарегистрирован")
    now = datetime.now(timezone.utc)
    user = User(unique_id=generate_unique_id(db), login=data.login.strip(), email=email, phone=phone,
                name="Пользователь", password_hash=hash_password(data.password), role="user",
                last_selected_role="user", theme="dark", notifications_enabled_at=now)
    db.add(user); db.commit(); db.refresh(user)
    db.add(Notification(user_id=user.id, kind="local",
                        message_ru="Добро пожаловать! Ваш профиль успешно создан.",
                        message_en="Welcome! Your profile has been created."))
    db.commit(); add_log(db, user.unique_id, "register", "Новый пользователь")
    return {"token": create_access_token(user.id), "user": serialize_user(user)}

@app.post("/api/auth/login")
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    allowed, wait_sec = check_rate_limit(f"auth:{client_ip}")
    if not allowed: raise HTTPException(status_code=429, detail=f"Слишком много попыток. Подождите {wait_sec} сек.")
    ident = data.identifier.strip(); user = None
    if is_valid_email(ident): user = db.query(User).filter(User.email == ident.lower()).first()
    elif is_valid_phone(ident): user = db.query(User).filter(User.phone == normalize_phone(ident)).first()
    else: user = db.query(User).filter(User.login == ident).first()
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Неверные учетные данные")
    check_and_clear_expirations(user, db)
    if user.is_blocked:
        if user.blocked_until:
            until_str = as_utc(user.blocked_until).astimezone(MSK_TZ).strftime("%d.%m.%Y %H:%M MSK")
            raise HTTPException(status_code=403, detail=f"Ваш аккаунт заблокирован до {until_str}")
        raise HTTPException(status_code=403, detail="Ваш аккаунт заблокирован бессрочно")
    add_log(db, user.unique_id, "login", "Вход в систему")
    return {"token": create_access_token(user.id), "user": serialize_user(user)}

@app.get("/api/auth/me")
def get_me(user: User = Depends(get_current_user)):
    return serialize_user(user)

@app.put("/api/profile")
def update_profile(data: ProfileUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.login is not None and data.login.strip() != user.login:
        new_login = data.login.strip()
        if len(new_login) < 3 or len(new_login) > 35: raise HTTPException(status_code=400, detail="Логин должен быть от 3 до 35 символов")
        if db.query(User).filter(User.login == new_login, User.id != user.id).first(): raise HTTPException(status_code=400, detail="Логин уже занят")
        user.login = new_login
    if data.email is not None:
        email_clean = data.email.strip()
        if email_clean == "": user.email = None
        else:
            if not is_valid_email(email_clean): raise HTTPException(status_code=400, detail="Некорректная почта")
            email_val = email_clean.lower()
            if db.query(User).filter(User.email == email_val, User.id != user.id).first(): raise HTTPException(status_code=400, detail="Почта уже используется")
            user.email = email_val
    if data.phone is not None:
        phone_clean = data.phone.strip()
        if phone_clean == "": user.phone = None
        else:
            if not is_valid_phone(phone_clean): raise HTTPException(status_code=400, detail="Некорректный номер телефона")
            phone_val = normalize_phone(phone_clean)
            if db.query(User).filter(User.phone == phone_val, User.id != user.id).first(): raise HTTPException(status_code=400, detail="Телефон уже используется")
            user.phone = phone_val
    if data.name is not None:
        new_name = data.name.strip()
        if len(new_name) > 35: raise HTTPException(status_code=400, detail="Имя не должно превышать 35 символов")
        user.name = new_name
    if data.password:
        if not data.old_password or not data.old_password.strip(): raise HTTPException(status_code=400, detail="Требуется ввести старый пароль")
        if not verify_password(data.old_password, user.password_hash): raise HTTPException(status_code=400, detail="Неверный старый пароль")
        if data.password != data.confirm_password: raise HTTPException(status_code=400, detail="Новые пароли не совпадают")
        ok, err = validate_password_strength(data.password)
        if not ok: raise HTTPException(status_code=400, detail=err)
        user.password_hash = hash_password(data.password)
    db.commit(); db.refresh(user); add_log(db, user.unique_id, "profile_update", "Обновление профиля")
    return serialize_user(user)

@app.put("/api/settings")
def update_settings(data: SettingsUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.theme in ("light", "dark"): user.theme = data.theme
    if data.language in ("ru", "en"): user.language = data.language
    if data.role_pref_mode in ("highest", "last"): user.role_pref_mode = data.role_pref_mode
    if data.last_selected_role in ("user", "moderator", "admin", "feedback"): user.last_selected_role = data.last_selected_role
    if data.notification_level in ("off", "personal", "all"):
        if user.notification_level == "off" and data.notification_level != "off":
            user.notifications_enabled_at = datetime.now(timezone.utc)
        user.notification_level = data.notification_level
    db.commit(); db.refresh(user)
    return serialize_user(user)

@app.post("/api/profile/avatar")
async def upload_avatar(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    content = await file.read()
    try: filename = save_compressed_image(content, "uploads/avatars")
    except Exception: raise HTTPException(status_code=400, detail="Неверный формат изображения")
    user.avatar_url = f"/uploads/avatars/{filename}"; db.commit(); db.refresh(user)
    add_log(db, user.unique_id, "avatar_upload", filename)
    return serialize_user(user)

@app.delete("/api/profile/avatar")
def delete_avatar(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.avatar_url = None; db.commit(); db.refresh(user)
    return serialize_user(user)

@app.delete("/api/profile")
def delete_own_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.is_protected_admin: raise HTTPException(status_code=403, detail="Главного администратора нельзя удалить")
    uid = user.unique_id; db.delete(user); db.commit(); add_log(db, uid, "profile_delete", "Удаление своего профиля")
    return {"status": "deleted"}

@app.post("/api/feedbacks")
async def create_feedback(
    title: str = Form(...), rating: int = Form(...), text: str = Form(...),
    topics: Optional[str] = Form(None), media: Optional[UploadFile] = File(None),
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    if user.is_muted: raise HTTPException(status_code=403, detail="Вам отключена возможность писать отзывы (Мут)")
    if rating < 1 or rating > 5: raise HTTPException(status_code=400, detail="Оценка должна быть от 1 до 5 звёзд")
    if len(title.strip()) == 0 or len(title.strip()) > 70: raise HTTPException(status_code=400, detail="Тема отзыва должна быть от 1 до 70 символов")
    if len(text.strip()) == 0 or len(text.strip()) > 999: raise HTTPException(status_code=400, detail="Текст отзыва должен быть от 1 до 999 символов")
    if user.role == "user":
        now = datetime.now(timezone.utc)
        if db.query(Feedback).filter(Feedback.user_id == user.id, Feedback.created_at >= now - timedelta(hours=1)).count() >= 1:
            raise HTTPException(status_code=429, detail="Лимит: не более 1 отзыва в час")
        if db.query(Feedback).filter(Feedback.user_id == user.id, Feedback.created_at >= now - timedelta(days=1)).count() >= 5:
            raise HTTPException(status_code=429, detail="Лимит: не более 5 отзывов в день")
    media_url = None
    if media and media.filename:
        if not media.filename.lower().endswith((".jpg", ".jpeg")): raise HTTPException(status_code=400, detail="Разрешены только файлы JPG")
        content = await media.read()
        try: media_url = f"/uploads/feedback/{save_compressed_image(content, 'uploads/feedback')}"
        except Exception: raise HTTPException(status_code=400, detail="Ошибка обработки изображения")
    topics_list = parse_json_list(topics) if topics else []
    fb = Feedback(user_id=user.id, title=title.strip(), topics=json.dumps(topics_list, ensure_ascii=False),
                  rating=rating, text=text.strip(), media_url=media_url, status="new")
    db.add(fb); db.commit(); db.refresh(fb)
    add_log(db, user.unique_id, "feedback_create", f"ID {fb.id}: {fb.title}")
    return {"id": fb.id, "status": "created"}

def _feedbacks_combined(db, scope, user, status, category, search, sort, page, per_page):
    results = []

    fb_q = db.query(Feedback)
    if scope == "my":
        fb_q = fb_q.filter(Feedback.user_id == user.id)
    if status and status != "all":
        fb_q = fb_q.filter(Feedback.status == status)
    if category and category != "all":
        fb_q = fb_q.filter(Feedback.category == category)
    if search:
        like = f"%{search.strip()}%"
        fb_q = fb_q.filter(or_(Feedback.title.ilike(like), Feedback.text.ilike(like)))

    for f in fb_q.all():
        item = {
            "id": f.id,
            "source": "feedback",
            "user_id": f.user_id,
            "author_unique_id": f.author.unique_id if f.author else "unknown",
            "author_login": f.author.login if f.author else "unknown",
            "author_avatar": f.author.avatar_url if f.author else None,
            "title": f.title,
            "category": f.category,
            "topics": parse_json_list(f.topics),
            "rating": f.rating,
            "text": f.text,
            "media_url": f.media_url,
            "status": f.status,
            "anonymous": False,
            "created_at": to_iso_utc(f.created_at),
        }
        if scope == "all":
            item["rejection_reason"] = f.rejection_reason
            item["rejection_reason_edited"] = f.rejection_reason_edited
        results.append(item)

    cr_q = db.query(CampaignResponse, FeedbackCampaign).join(
        FeedbackCampaign, FeedbackCampaign.id == CampaignResponse.campaign_id
    ).filter(FeedbackCampaign.kind == "feedback")

    if scope == "my":
        cr_q = cr_q.filter(CampaignResponse.user_id == user.id, CampaignResponse.anonymous == False)

    if status and status != "all":
        cr_status = "pending" if status == "in_review" else status
        if cr_status in ("pending", "approved", "rejected"):
            cr_q = cr_q.filter(CampaignResponse.status == cr_status)
        else:
            cr_q = cr_q.filter(CampaignResponse.id < 0)

    if search:
        like = f"%{search.strip()}%"
        cr_q = cr_q.filter(or_(
            CampaignResponse.title.ilike(like),
            CampaignResponse.text.ilike(like),
            FeedbackCampaign.title.ilike(like)
        ))

    for r, camp in cr_q.all():
        ui_status = {"pending": "in_review", "approved": "approved", "rejected": "rejected"}.get(r.status, r.status)
        topics_list = parse_json_list(r.topics)
        title_val = r.title or (topics_list[0] if topics_list else "Отзыв")

        if r.anonymous:
            author_uid = None
            author_login = "anonymous"
            author_avatar = None
        elif scope == "my":
            author_uid = user.unique_id
            author_login = user.login
            author_avatar = user.avatar_url
        else:
            u = db.query(User).filter(User.id == r.user_id).first() if r.user_id else None
            author_uid = u.unique_id if u else "unknown"
            author_login = u.login if u else "unknown"
            author_avatar = u.avatar_url if u else None

        item = {
            "id": r.id,
            "source": "campaign",
            "user_id": r.user_id,
            "author_unique_id": author_uid,
            "author_login": author_login,
            "author_avatar": author_avatar,
            "title": title_val,
            "user_title": r.title,
            "topics": topics_list,
            "rating": r.rating,
            "text": r.text,
            "media_url": r.media_url,
            "status": ui_status,
            "anonymous": r.anonymous,
            "campaign_id": camp.id,
            "campaign_title": camp.title,
            "campaign_description": camp.description,
            "campaign_topics": parse_json_list(camp.topics),
            "created_at": to_iso_utc(r.created_at),
        }
        if scope == "all":
            item["rejection_reason"] = r.rejection_reason
            item["rejection_reason_edited"] = r.rejection_reason_edited
        results.append(item)

    if sort == "oldest":
        results.sort(key=lambda x: x["created_at"] or "")
    else:
        results.sort(key=lambda x: x["created_at"] or "", reverse=True)

    total = len(results)
    start = (page - 1) * per_page
    items = results[start:start + per_page]

    return {
        "items": items,
        "total": total,
        "page": page,
        "pages": max(1, (total + per_page - 1) // per_page),
    }

@app.get("/api/feedbacks")
def list_feedbacks(scope: str = "my", status: Optional[str] = None, category: Optional[str] = None,
                   search: Optional[str] = None, sort: str = "newest", page: int = 1, per_page: int = 5,
                   user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if scope == "all":
        if user.role not in ("moderator", "admin"):
            raise HTTPException(status_code=403, detail="Недостаточно прав")
        return _feedbacks_combined(db, "all", user, status, category, search, sort, page, per_page)
    return _feedbacks_combined(db, "my", user, status, category, search, sort, page, per_page)

@app.patch("/api/feedbacks/{fb_id}/status")
def update_feedback_status(fb_id: int, data: FeedbackStatusUpdate, user: User = Depends(require_moderator), db: Session = Depends(get_db)):
    if data.status not in ("new", "in_review", "approved", "rejected"): raise HTTPException(status_code=400, detail="Некорректный статус")
    fb = db.query(Feedback).filter(Feedback.id == fb_id).first()
    if not fb: raise HTTPException(status_code=404, detail="Отзыв не найден")
    if data.status == "rejected":
        reason = (data.rejection_reason or "").strip()
        if not reason: raise HTTPException(status_code=400, detail="Укажите причину отклонения")
        if fb.rejection_reason and fb.rejection_reason != reason:
            fb.rejection_reason_edited = True
        elif not fb.rejection_reason:
            fb.rejection_reason_edited = False
        fb.rejection_reason = reason
    fb.status = data.status
    db.add(Notification(user_id=fb.user_id, kind="status",
        message_ru=f"Статус вашего отзыва «{fb.title}» изменён на: {STATUS_RU.get(data.status, data.status)}",
        message_en=f"Status of your feedback '{fb.title}' changed to: {STATUS_EN.get(data.status, data.status)}"))
    db.commit(); add_log(db, user.unique_id, "feedback_status", f"ID {fb.id} -> {data.status}")
    return {"status": "updated"}

@app.delete("/api/feedbacks/{fb_id}")
def delete_feedback(fb_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    fb = db.query(Feedback).filter(Feedback.id == fb_id).first()
    if not fb: raise HTTPException(status_code=404, detail="Отзыв не найден")
    if fb.user_id != user.id and user.role != "admin": raise HTTPException(status_code=403, detail="Нет прав на удаление этого отзыва")
    db.delete(fb); db.commit(); add_log(db, user.unique_id, "feedback_delete", f"ID {fb_id}")
    return {"status": "deleted"}

def cleanup_old_notifications(db: Session):
    cutoff = datetime.now(timezone.utc) - timedelta(hours=1)
    db.query(Notification).filter(Notification.is_read == True, Notification.read_at != None, Notification.read_at < cutoff).delete()
    db.commit()

@app.get("/api/notifications")
def get_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cleanup_old_notifications(db)
    if user.notification_level == "off": return {"items": [], "unread_count": 0}
    dismissed_ids = [d.notification_id for d in db.query(NotificationDismissal).filter(NotificationDismissal.user_id == user.id).all()]
    query = db.query(Notification)
    if user.notification_level == "personal": query = query.filter(Notification.user_id == user.id)
    else: query = query.filter(or_(Notification.user_id == user.id, Notification.user_id == None))
    if user.notifications_enabled_at:
        query = query.filter(Notification.created_at >= as_utc(user.notifications_enabled_at))
    if dismissed_ids: query = query.filter(~Notification.id.in_(dismissed_ids))
    items = query.order_by(desc(Notification.created_at)).limit(30).all()
    return {"unread_count": sum(1 for n in items if not n.is_read),
            "items": [{"id": n.id, "kind": n.kind, "message_ru": n.message_ru, "message_en": n.message_en,
                       "announcement_id": n.announcement_id, "is_read": n.is_read,
                       "created_at": to_iso_utc(n.created_at)} for n in items]}

@app.post("/api/notifications/read")
def mark_notifications_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    db.query(Notification).filter(or_(Notification.user_id == user.id, Notification.user_id == None),
                                   Notification.is_read == False).update({"is_read": True, "read_at": now}, synchronize_session=False)
    db.commit(); return {"status": "ok"}

@app.delete("/api/notifications")
def delete_all_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    notifs = db.query(Notification).filter(or_(Notification.user_id == user.id, Notification.user_id == None)).all()
    for n in notifs:
        if not db.query(NotificationDismissal).filter_by(notification_id=n.id, user_id=user.id).first():
            db.add(NotificationDismissal(notification_id=n.id, user_id=user.id))
    db.commit(); return {"status": "deleted"}

@app.get("/api/announcements/active")
def get_active_announcements(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    dismissed_ids = [d.announcement_id for d in db.query(AnnouncementDismissal).filter(AnnouncementDismissal.user_id == user.id).all()]
    q = db.query(Announcement).filter(
        Announcement.starts_at <= now, Announcement.expires_at >= now,
        Announcement.type != "support_reply",
        or_(Announcement.target_unique_id == None, Announcement.target_unique_id == user.unique_id))
    if dismissed_ids: q = q.filter(~Announcement.id.in_(dismissed_ids))
    items = q.order_by(desc(Announcement.created_at)).all()
    return [{"id": a.id, "title": a.title, "text": a.text, "content_type": a.content_type,
             "poll_data": parse_json_list(a.poll_data), "feedback_template": parse_json_obj(a.feedback_template),
             "created_at": to_iso_utc(a.created_at)} for a in items]

@app.get("/api/announcements/{ann_id}")
def get_announcement_by_id(ann_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = db.query(Announcement).filter(Announcement.id == ann_id).first()
    if not a: raise HTTPException(status_code=404, detail="Объявление не найдено")
    return {"id": a.id, "title": a.title, "text": a.text, "content_type": a.content_type,
            "poll_data": parse_json_list(a.poll_data), "feedback_template": parse_json_obj(a.feedback_template)}

@app.post("/api/announcements/{ann_id}/respond")
def respond_announcement(ann_id: int, data: CampaignRespond, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = db.query(Announcement).filter(Announcement.id == ann_id).first()
    if not a: raise HTTPException(status_code=404, detail="Объявление не найдено")
    if user.is_muted: raise HTTPException(status_code=403, detail="Вы в муте")
    ft = parse_json_obj(a.feedback_template)
    is_feedback = a.content_type in ("feedback", "mixed")
    is_poll = a.content_type in ("poll", "mixed")
    title_val = None
    topics_val = []
    rating_val = None
    if is_feedback:
        provided = ft.get("topics") or []
        if provided:
            if not data.topics or len(data.topics) == 0:
                raise HTTPException(status_code=400, detail="Выберите тему")
            if not all(tp in provided for tp in data.topics):
                raise HTTPException(status_code=400, detail="Неизвестная тема")
            topics_val = data.topics
        else:
            if not data.title or len(data.title.strip()) == 0:
                raise HTTPException(status_code=400, detail="Введите тему")
            if len(data.title.strip()) > 70:
                raise HTTPException(status_code=400, detail="Тема до 70 символов")
            title_val = data.title.strip()[:70]
        if not data.text or len(data.text.strip()) == 0:
            raise HTTPException(status_code=400, detail="Введите текст")
        if len(data.text.strip()) > 999:
            raise HTTPException(status_code=400, detail="Текст до 999 символов")
        if ft.get("rating_required", True):
            if not data.rating or data.rating < 1 or data.rating > 5:
                raise HTTPException(status_code=400, detail="Выберите оценку (1-5)")
        if data.rating and 1 <= data.rating <= 5:
            rating_val = data.rating
    r = AnnouncementResponse(announcement_id=ann_id, user_id=user.id, response_type="feedback",
                             title=title_val,
                             topics=json.dumps(topics_val, ensure_ascii=False),
                             rating=rating_val,
                             text=(data.text or "").strip()[:999] or None,
                             answers=json.dumps(data.answers or [], ensure_ascii=False))
    db.add(r); db.commit(); return {"status": "ok"}

@app.post("/api/announcements/{ann_id}/dismiss")
def dismiss_announcement(ann_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not db.query(AnnouncementDismissal).filter(AnnouncementDismissal.announcement_id == ann_id,
                                                  AnnouncementDismissal.user_id == user.id).first():
        db.add(AnnouncementDismissal(announcement_id=ann_id, user_id=user.id)); db.commit()
    return {"status": "dismissed"}

@app.get("/api/admin/announcements")
def admin_list_announcements(search: Optional[str] = None, sort: str = "newest", status: str = "all",
                             page: int = 1, per_page: int = 5,
                             user: User = Depends(require_admin), db: Session = Depends(get_db)):
    q = db.query(Announcement).filter(Announcement.type == "manual")
    now = datetime.now(timezone.utc)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(Announcement.title.ilike(like), Announcement.text.ilike(like)))
    if status == "active": q = q.filter(Announcement.starts_at <= now, Announcement.expires_at >= now)
    elif status == "expired": q = q.filter(Announcement.expires_at < now)
    elif status == "scheduled": q = q.filter(Announcement.starts_at > now)
    q = q.order_by(asc(Announcement.created_at) if sort == "oldest" else desc(Announcement.created_at))
    total = q.count(); items = q.offset((page - 1) * per_page).limit(per_page).all()
    return {"items": [{"id": a.id, "title": a.title, "text": a.text, "target_unique_id": a.target_unique_id,
                       "content_type": a.content_type, "poll_data": parse_json_list(a.poll_data),
                       "feedback_template": parse_json_obj(a.feedback_template),
                       "starts_at": to_iso_utc(a.starts_at), "expires_at": to_iso_utc(a.expires_at)} for a in items],
            "total": total, "page": page, "pages": max(1, (total + per_page - 1) // per_page)}

@app.post("/api/admin/announcements")
def admin_create_announcement(data: AnnouncementCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc); starts_at = now
    if data.schedule_mode == "timer" and data.delay_minutes:
        starts_at = now + timedelta(minutes=min(max(1, data.delay_minutes), 60))
    elif data.schedule_mode == "datetime" and data.scheduled_at:
        try: starts_at = datetime.fromisoformat(data.scheduled_at).replace(tzinfo=timezone.utc)
        except Exception: starts_at = now
    expires_at = starts_at + DURATION_MAP.get(data.duration, timedelta(days=1))
    target_uid = data.target_unique_id.strip() if data.target_unique_id and data.target_unique_id.strip() else None
    target_user = None
    if target_uid:
        target_user = db.query(User).filter(User.unique_id == target_uid).first()
        if not target_user: raise HTTPException(status_code=404, detail="Пользователь с таким ID не найден")
    ct = data.content_type if data.content_type in ("announcement", "feedback", "poll", "mixed") else "announcement"
    poll_data = json.dumps(data.poll_questions or [], ensure_ascii=False) if ct in ("poll", "mixed") else None
    rr = data.rating_required if data.rating_required is not None else True
    feedback_template = json.dumps({"topics": (data.feedback_topics or [])[:10], "rating_required": bool(rr)}, ensure_ascii=False) if ct in ("feedback", "mixed") else None
    text_val = (data.text or "").strip()
    ann = Announcement(title=data.title.strip(), text=text_val, target_unique_id=target_uid,
                       type="manual", content_type=ct, poll_data=poll_data, feedback_template=feedback_template,
                       starts_at=starts_at, expires_at=expires_at)
    db.add(ann); db.commit(); db.refresh(ann)
    if starts_at <= now:
        if target_user:
            db.add(Notification(user_id=target_user.id, kind="local", announcement_id=ann.id,
                message_ru=f"Вам пришло объявление: «{ann.title}»", message_en=f"You received an announcement: '{ann.title}'"))
        else:
            db.add(Notification(user_id=None, kind="project", announcement_id=ann.id,
                message_ru=f"Новое объявление: «{ann.title}»", message_en=f"New announcement: '{ann.title}'"))
        db.commit()
    add_log(db, user.unique_id, "announcement_create", f"ID {ann.id}: {ann.title}")
    return {"id": ann.id}

@app.put("/api/admin/announcements/{ann_id}")
def admin_update_announcement(ann_id: int, data: AnnouncementUpdate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    ann = db.query(Announcement).filter(Announcement.id == ann_id).first()
    if not ann: raise HTTPException(status_code=404, detail="Объявление не найдено")
    ann.title = data.title.strip()
    if data.text is not None:
        ann.text = data.text.strip()
    if data.content_type and data.content_type in ("announcement", "feedback", "poll", "mixed"):
        ann.content_type = data.content_type
    if ann.content_type in ("poll", "mixed"):
        if data.poll_questions is not None:
            ann.poll_data = json.dumps(data.poll_questions or [], ensure_ascii=False)
    else:
        ann.poll_data = None
    if ann.content_type in ("feedback", "mixed"):
        ft = parse_json_obj(ann.feedback_template) or {}
        if data.feedback_topics is not None:
            ft["topics"] = (data.feedback_topics or [])[:10]
        if data.rating_required is not None:
            ft["rating_required"] = bool(data.rating_required)
        elif "rating_required" not in ft:
            ft["rating_required"] = True
        ann.feedback_template = json.dumps(ft, ensure_ascii=False)
    else:
        ann.feedback_template = None
    db.commit(); add_log(db, user.unique_id, "announcement_update", f"ID {ann.id}")
    return {"status": "updated"}

@app.delete("/api/admin/announcements/{ann_id}")
def admin_delete_announcement(ann_id: int, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    ann = db.query(Announcement).filter(Announcement.id == ann_id).first()
    if not ann: raise HTTPException(status_code=404, detail="Объявление не найдено")
    db.delete(ann); db.commit(); add_log(db, user.unique_id, "announcement_delete", f"ID {ann_id}")
    return {"status": "deleted"}

@app.get("/api/admin/announcements/{ann_id}/responses")
def admin_list_announcement_responses(ann_id: int, page: int = 1, per_page: int = 5,
                                      user: User = Depends(require_admin), db: Session = Depends(get_db)):
    q = db.query(AnnouncementResponse).filter(AnnouncementResponse.announcement_id == ann_id).order_by(desc(AnnouncementResponse.created_at))
    total = q.count(); items = q.offset((page - 1) * per_page).limit(per_page).all()
    return {"items": [{"id": r.id, "title": r.title, "topics": parse_json_list(r.topics),
                       "rating": r.rating, "text": r.text, "answers": parse_json_list(r.answers),
                       "created_at": to_iso_utc(r.created_at)} for r in items],
            "total": total, "page": page, "pages": max(1, (total + per_page - 1) // per_page)}

@app.get("/api/admin/users")
def list_users(search: Optional[str] = None, page: int = 1, per_page: int = 10,
               user: User = Depends(require_admin), db: Session = Depends(get_db)):
    q = db.query(User)
    if search and search.strip(): q = q.filter(User.unique_id.ilike(f"%{search.strip()}%"))
    q = q.order_by(asc(User.id)); total = q.count(); items = q.offset((page - 1) * per_page).limit(per_page).all()
    return {"items": [serialize_user(u) for u in items], "total": total, "page": page,
            "pages": max(1, (total + per_page - 1) // per_page)}

@app.patch("/api/admin/users/{target_id}")
def update_user_admin(target_id: int, data: UserAdminUpdate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    target = db.query(User).filter(User.id == target_id).first()
    if not target: raise HTTPException(status_code=404, detail="Пользователь не найден")
    if target.is_protected_admin: raise HTTPException(status_code=403, detail="Защищенного администратора нельзя изменять")
    now = datetime.now(timezone.utc)
    if data.role in ("user", "moderator", "admin", "feedback"): target.role = data.role
    if data.is_blocked is not None:
        if data.is_blocked and not target.is_blocked:
            target.is_blocked = True; target.blocked_until = now + get_duration_delta(data.block_duration)
            dur_label = DURATION_LABELS_RU.get(data.block_duration or "permanent", "бессрочно")
            ann = Announcement(title="Блокировка аккаунта", text=f"Ваш аккаунт заблокирован ({dur_label}). Вы не можете войти в систему.",
                               target_unique_id=target.unique_id, type="block", starts_at=now, expires_at=now + timedelta(days=36500))
            db.add(ann); db.commit(); db.refresh(ann)
            db.add(Notification(user_id=target.id, kind="local", announcement_id=ann.id,
                message_ru=f"Ваш аккаунт заблокирован ({dur_label}). Нажмите, чтобы открыть подробности.",
                message_en=f"Your account is blocked ({dur_label}). Click to view details."))
        elif not data.is_blocked and target.is_blocked:
            target.is_blocked = False; target.blocked_until = None
            for a in db.query(Announcement).filter(Announcement.target_unique_id == target.unique_id, Announcement.type == "block").all():
                db.query(Notification).filter(Notification.announcement_id == a.id).delete(); db.delete(a)
    if data.is_muted is not None:
        if data.is_muted and not target.is_muted:
            target.is_muted = True; target.muted_until = now + get_duration_delta(data.mute_duration)
            dur_label = DURATION_LABELS_RU.get(data.mute_duration or "permanent", "бессрочно")
            ann = Announcement(title="Ограничение (Мут)", text=f"Вам выдан Мут ({dur_label}). Вы временно не можете оставлять отзывы.",
                               target_unique_id=target.unique_id, type="mute", starts_at=now, expires_at=now + timedelta(days=36500))
            db.add(ann); db.commit(); db.refresh(ann)
            db.add(Notification(user_id=target.id, kind="local", announcement_id=ann.id,
                message_ru=f"Вам выдан Мут ({dur_label}). Нажмите, чтобы открыть подробности.",
                message_en=f"You have been muted ({dur_label}). Click to view details."))
        elif not data.is_muted and target.is_muted:
            target.is_muted = False; target.muted_until = None
            for a in db.query(Announcement).filter(Announcement.target_unique_id == target.unique_id, Announcement.type == "mute").all():
                db.query(Notification).filter(Notification.announcement_id == a.id).delete(); db.delete(a)
    db.commit(); db.refresh(target)
    add_log(db, user.unique_id, "admin_user_update", f"UID {target.unique_id}: role={target.role}, blocked={target.is_blocked}, muted={target.is_muted}")
    return serialize_user(target)

@app.delete("/api/admin/users/{target_id}")
def delete_user_admin(target_id: int, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    target = db.query(User).filter(User.id == target_id).first()
    if not target: raise HTTPException(status_code=404, detail="Пользователь не найден")
    if target.is_protected_admin: raise HTTPException(status_code=403, detail="Защищенного администратора нельзя удалить")
    uid = target.unique_id; db.delete(target); db.commit(); add_log(db, user.unique_id, "admin_user_delete", f"Удален {uid}")
    return {"status": "deleted"}

@app.get("/api/stats")
def get_stats(year: Optional[int] = None, month: Optional[int] = None, week: Optional[int] = None,
              user: User = Depends(require_moderator), db: Session = Depends(get_db)):
    total_feedbacks = db.query(Feedback).count()
    approved = db.query(Feedback).filter(Feedback.status == "approved").count()
    rejected = db.query(Feedback).filter(Feedback.status == "rejected").count()
    in_review = db.query(Feedback).filter(Feedback.status == "in_review").count()
    now_msk = datetime.now(MSK_TZ)
    year = year or now_msk.year; month = month or now_msk.month
    first = datetime(year, month, 1).date()
    last_day = calendar.monthrange(year, month)[1]
    last = datetime(year, month, last_day).date()
    week_ranges = [
        (first, first + timedelta(days=6)),
        (first + timedelta(days=7), first + timedelta(days=13)),
        (first + timedelta(days=14), first + timedelta(days=20)),
        (first + timedelta(days=21), last),
    ]
    wk = max(1, min(week or 1, 4))
    start_date, end_date = week_ranges[wk - 1]
    days = []
    cur = start_date
    while cur <= end_date:
        start_msk = datetime(cur.year, cur.month, cur.day, tzinfo=MSK_TZ)
        start_utc = start_msk.astimezone(timezone.utc); end_utc = start_utc + timedelta(days=1)
        cnt = db.query(Feedback).filter(Feedback.created_at >= start_utc, Feedback.created_at < end_utc).count()
        days.append({"date": cur.strftime("%Y-%m-%d"), "count": cnt})
        cur += timedelta(days=1)
    week_range = f"{start_date.strftime('%d.%m')}-{end_date.strftime('%d.%m')}"
    return {
        "total_feedbacks": total_feedbacks,
        "approved_rate": round((approved / total_feedbacks) * 100) if total_feedbacks else 0,
        "rejected_rate": round((rejected / total_feedbacks) * 100) if total_feedbacks else 0,
        "in_review_rate": round((in_review / total_feedbacks) * 100) if total_feedbacks else 0,
        "by_day": days, "week_number": wk, "week_range": week_range, "total_weeks": 4,
        "year": year, "month": month,
    }

@app.get("/api/admin/logs")
def get_logs(search: Optional[str] = None, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    q = db.query(ActionLog)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(or_(ActionLog.actor_unique_id.ilike(like), ActionLog.action.ilike(like), ActionLog.details.ilike(like)))
    logs = q.order_by(desc(ActionLog.created_at)).limit(100).all()
    return [{"id": l.id, "actor_unique_id": l.actor_unique_id, "action": l.action, "details": l.details,
             "created_at": to_iso_utc(l.created_at)} for l in logs]

def serialize_profile(p: FeedbackProfile):
    return {"id": p.id, "name": p.name, "slogan": p.slogan, "avatar_url": p.avatar_url,
            "code": p.code, "allow_anonymous": p.allow_anonymous, "created_at": to_iso_utc(p.created_at)}

def serialize_campaign(c: FeedbackCampaign):
    return {"id": c.id, "kind": c.kind, "title": c.title, "description": c.description,
            "topics": parse_json_list(c.topics), "questions": parse_json_list(c.questions),
            "anonymous": c.anonymous, "rating_required": bool(c.rating_required),
            "code": c.code, "created_at": to_iso_utc(c.created_at)}

@app.get("/api/feedback-profiles/me")
def get_my_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(FeedbackProfile).filter(FeedbackProfile.owner_id == user.id).first()
    return {"profile": serialize_profile(p) if p else None}

@app.post("/api/feedback-profiles")
async def upsert_profile(name: str = Form(...), slogan: str = Form(""),
                         avatar: Optional[UploadFile] = File(None),
                         user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if "feedback" not in serialize_user(user)["available_roles"]:
        raise HTTPException(status_code=403, detail="Требуется роль feedback")
    p = db.query(FeedbackProfile).filter(FeedbackProfile.owner_id == user.id).first()
    avatar_url = p.avatar_url if p else None
    if avatar and avatar.filename:
        content = await avatar.read()
        try: avatar_url = f"/uploads/profiles/{save_compressed_image(content, 'uploads/profiles')}"
        except Exception: raise HTTPException(status_code=400, detail="Ошибка аватара")
    if not p:
        p = FeedbackProfile(owner_id=user.id, name=name.strip(), slogan=slogan.strip(),
                            avatar_url=avatar_url, allow_anonymous=False,
                            code=generate_code(db, FeedbackProfile))
        db.add(p)
    else:
        p.name = name.strip(); p.slogan = slogan.strip(); p.allow_anonymous = False; p.avatar_url = avatar_url
    db.commit(); db.refresh(p)
    return {"profile": serialize_profile(p)}

@app.post("/api/feedback-profiles/reset-code")
def reset_profile_code(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(FeedbackProfile).filter(FeedbackProfile.owner_id == user.id).first()
    if not p: raise HTTPException(status_code=404, detail="Профиль не найден")
    p.code = generate_code(db, FeedbackProfile); db.commit(); db.refresh(p)
    return {"profile": serialize_profile(p)}

@app.get("/api/feedback-profiles/me/campaigns")
def list_my_campaigns(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(FeedbackProfile).filter(FeedbackProfile.owner_id == user.id).first()
    if not p: return {"items": []}
    items = db.query(FeedbackCampaign).filter(FeedbackCampaign.profile_id == p.id).order_by(desc(FeedbackCampaign.created_at)).all()
    return {"items": [serialize_campaign(c) for c in items]}

@app.post("/api/feedback-profiles/me/campaigns")
def create_campaign(data: CampaignCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(FeedbackProfile).filter(FeedbackProfile.owner_id == user.id).first()
    if not p: raise HTTPException(status_code=400, detail="Сначала создайте профиль")
    if data.kind not in ("feedback", "poll"): raise HTTPException(status_code=400, detail="Неверный тип")
    if data.kind == "poll" and len(data.questions or []) > 25:
        raise HTTPException(status_code=400, detail="Максимум 25 вопросов")
    c = FeedbackCampaign(profile_id=p.id, kind=data.kind, title=data.title.strip(), description=(data.description or "").strip(),
                         topics=json.dumps((data.topics or [])[:10], ensure_ascii=False),
                         questions=json.dumps(data.questions or [], ensure_ascii=False),
                         anonymous=bool(data.anonymous), rating_required=bool(data.rating_required),
                         code=generate_code(db, FeedbackCampaign))
    db.add(c); db.commit(); db.refresh(c)
    return {"campaign": serialize_campaign(c)}

@app.get("/api/feedback-profiles/me/responses")
def my_profile_responses(campaign_id: Optional[int] = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(FeedbackProfile).filter(FeedbackProfile.owner_id == user.id).first()
    if not p: return {"items": []}
    camp_ids = [c.id for c in db.query(FeedbackCampaign).filter(FeedbackCampaign.profile_id == p.id).all()]
    if not camp_ids: return {"items": []}
    q = db.query(CampaignResponse).filter(CampaignResponse.campaign_id.in_(camp_ids), CampaignResponse.anonymous == False)
    if campaign_id: q = q.filter(CampaignResponse.campaign_id == campaign_id)
    items = q.order_by(desc(CampaignResponse.created_at)).all()
    return {"items": [{"id": r.id, "campaign_id": r.campaign_id, "title": r.title, "topics": parse_json_list(r.topics),
                       "rating": r.rating, "text": r.text, "status": r.status, "created_at": to_iso_utc(r.created_at)}
                      for r in items]}

@app.get("/api/feedback-profiles/me/campaign-responses/{campaign_id}")
def my_campaign_responses(campaign_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(FeedbackProfile).filter(FeedbackProfile.owner_id == user.id).first()
    c = db.query(FeedbackCampaign).filter(FeedbackCampaign.id == campaign_id,
                                           FeedbackCampaign.profile_id == (p.id if p else -1)).first()
    if not c: raise HTTPException(status_code=404, detail="Кампания не найдена")
    responses = db.query(CampaignResponse).filter(CampaignResponse.campaign_id == c.id).order_by(desc(CampaignResponse.created_at)).all()
    return {"campaign": serialize_campaign(c),
            "responses": [{"id": r.id, "title": r.title, "topics": parse_json_list(r.topics),
                           "rating": r.rating, "text": r.text, "answers": parse_json_list(r.answers),
                           "anonymous": r.anonymous, "status": r.status,
                           "created_at": to_iso_utc(r.created_at)} for r in responses]}

@app.get("/api/feedback-profiles/me/poll-results/{campaign_id}")
def poll_results(campaign_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(FeedbackProfile).filter(FeedbackProfile.owner_id == user.id).first()
    c = db.query(FeedbackCampaign).filter(FeedbackCampaign.id == campaign_id,
                                           FeedbackCampaign.profile_id == (p.id if p else -1)).first()
    if not c: raise HTTPException(status_code=404, detail="Опрос не найден")
    responses = db.query(CampaignResponse).filter(CampaignResponse.campaign_id == c.id).all()
    return {"campaign_id": c.id, "title": c.title, "questions": parse_json_list(c.questions),
            "responses": [{"answers": parse_json_list(r.answers), "created_at": to_iso_utc(r.created_at)} for r in responses]}

@app.get("/api/feedback-profiles/public/{code}")
def public_profile(code: str, db: Session = Depends(get_db)):
    p = db.query(FeedbackProfile).filter(FeedbackProfile.code == code).first()
    if not p: raise HTTPException(status_code=404, detail="Профиль не найден")
    camp_ids = [c.id for c in db.query(FeedbackCampaign).filter(FeedbackCampaign.profile_id == p.id).all()]
    responses = []
    if camp_ids:
        responses = db.query(CampaignResponse).filter(CampaignResponse.campaign_id.in_(camp_ids),
            CampaignResponse.status == "approved", CampaignResponse.anonymous == False).order_by(desc(CampaignResponse.created_at)).limit(50).all()
    return {"profile": serialize_profile(p),
            "feedbacks": [{"title": r.title, "topics": parse_json_list(r.topics), "rating": r.rating,
                           "text": r.text, "created_at": to_iso_utc(r.created_at)} for r in responses]}

@app.get("/api/feedback-campaigns/by-code/{code}")
def get_campaign_by_code(code: str, db: Session = Depends(get_db)):
    c = db.query(FeedbackCampaign).filter(FeedbackCampaign.code == code).first()
    if not c: raise HTTPException(status_code=404, detail="Код не найден")
    p = db.query(FeedbackProfile).filter(FeedbackProfile.id == c.profile_id).first()
    return {"campaign": serialize_campaign(c),
            "profile": serialize_profile(p) if p else None}

@app.get("/api/feedback-campaigns/{campaign_id}/public-responses")
def public_campaign_responses(campaign_id: int, db: Session = Depends(get_db)):
    c = db.query(FeedbackCampaign).filter(FeedbackCampaign.id == campaign_id).first()
    if not c: raise HTTPException(status_code=404, detail="Кампания не найдена")
    q = db.query(CampaignResponse).filter(CampaignResponse.campaign_id == c.id, CampaignResponse.status == "approved")
    items = q.order_by(desc(CampaignResponse.created_at)).all()
    return {"campaign": {"id": c.id, "kind": c.kind, "title": c.title, "description": c.description,
                         "topics": parse_json_list(c.topics), "questions": parse_json_list(c.questions)},
            "responses": [{"title": r.title, "topics": parse_json_list(r.topics), "rating": r.rating,
                           "text": r.text, "answers": parse_json_list(r.answers), "anonymous": r.anonymous,
                           "created_at": to_iso_utc(r.created_at)} for r in items]}

@app.post("/api/feedback-campaigns/{campaign_id}/respond")
def respond_campaign(campaign_id: int, data: CampaignRespond, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.query(FeedbackCampaign).filter(FeedbackCampaign.id == campaign_id).first()
    if not c: raise HTTPException(status_code=404, detail="Кампания не найдена")
    if user.is_muted: raise HTTPException(status_code=403, detail="Вы в муте")
    is_anon = bool(c.anonymous)
    status = "approved" if (c.kind == "poll" or is_anon) else "pending"
    title_val = None
    topics_val = []
    rating_val = None
    if c.kind == "feedback":
        provided = parse_json_list(c.topics)
        if provided:
            if not data.topics or len(data.topics) == 0:
                raise HTTPException(status_code=400, detail="Выберите тему")
            if not all(tp in provided for tp in data.topics):
                raise HTTPException(status_code=400, detail="Неизвестная тема")
            topics_val = data.topics
        else:
            if not data.title or len(data.title.strip()) == 0:
                raise HTTPException(status_code=400, detail="Введите тему")
            if len(data.title.strip()) > 70:
                raise HTTPException(status_code=400, detail="Тема до 70 символов")
            title_val = data.title.strip()[:70]
        if not data.text or len(data.text.strip()) == 0:
            raise HTTPException(status_code=400, detail="Введите текст")
        if len(data.text.strip()) > 999:
            raise HTTPException(status_code=400, detail="Текст до 999 символов")
        if c.rating_required:
            if not data.rating or data.rating < 1 or data.rating > 5:
                raise HTTPException(status_code=400, detail="Выберите оценку (1-5)")
        if data.rating and 1 <= data.rating <= 5:
            rating_val = data.rating
    r = CampaignResponse(campaign_id=c.id, user_id=None if is_anon else user.id,
                         title=title_val, topics=json.dumps(topics_val, ensure_ascii=False),
                         rating=rating_val, text=(data.text or "").strip()[:999] or None,
                         answers=json.dumps(data.answers or [], ensure_ascii=False),
                         anonymous=is_anon, status=status)
    db.add(r); db.commit(); db.refresh(r)
    return {"id": r.id, "status": r.status}

@app.get("/api/campaign-responses")
def list_campaign_responses(status: Optional[str] = None, search: Optional[str] = None, sort: str = "newest",
                            page: int = 1, per_page: int = 5,
                            user: User = Depends(require_moderator), db: Session = Depends(get_db)):
    q = db.query(CampaignResponse)
    if status and status != "all": q = q.filter(CampaignResponse.status == status)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(CampaignResponse.title.ilike(like), CampaignResponse.text.ilike(like)))
    q = q.order_by(asc(CampaignResponse.created_at) if sort == "oldest" else desc(CampaignResponse.created_at))
    total = q.count(); items = q.offset((page - 1) * per_page).limit(per_page).all()
    return {"items": [{"id": r.id, "campaign_id": r.campaign_id, "title": r.title, "topics": parse_json_list(r.topics),
                       "rating": r.rating, "text": r.text, "anonymous": r.anonymous, "status": r.status,
                       "rejection_reason": r.rejection_reason, "rejection_reason_edited": r.rejection_reason_edited,
                       "created_at": to_iso_utc(r.created_at)} for r in items],
            "total": total, "page": page, "pages": max(1, (total + per_page - 1) // per_page)}

@app.patch("/api/campaign-responses/{resp_id}/status")
def update_campaign_response_status(resp_id: int, data: FeedbackStatusUpdate,
                                    user: User = Depends(require_moderator), db: Session = Depends(get_db)):
    r = db.query(CampaignResponse).filter(CampaignResponse.id == resp_id).first()
    if not r: raise HTTPException(status_code=404, detail="Отзыв не найден")
    if data.status == "rejected":
        reason = (data.rejection_reason or "").strip()
        if not reason: raise HTTPException(status_code=400, detail="Укажите причину отклонения")
        if r.rejection_reason and r.rejection_reason != reason: r.rejection_reason_edited = True
        elif not r.rejection_reason: r.rejection_reason_edited = False
        r.rejection_reason = reason
    r.status = data.status; db.commit()
    add_log(db, user.unique_id, "campaign_response_status", f"ID {r.id} -> {data.status}")
    return {"status": "updated"}

@app.delete("/api/campaign-responses/{resp_id}")
def delete_campaign_response(resp_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.query(CampaignResponse).filter(CampaignResponse.id == resp_id).first()
    if not r: raise HTTPException(status_code=404, detail="Отзыв не найден")
    if user.role not in ("moderator", "admin") and r.user_id != user.id:
        raise HTTPException(status_code=403, detail="Недостаточно прав")
    db.delete(r); db.commit()
    add_log(db, user.unique_id, "campaign_response_delete", f"ID {resp_id}")
    return {"status": "deleted"}

def serialize_ticket(t: SupportTicket, db: Session):
    last = db.query(SupportMessage).filter(SupportMessage.ticket_id == t.id).order_by(desc(SupportMessage.created_at)).first()
    u = db.query(User).filter(User.id == t.user_id).first()
    return {"id": t.id, "user_unique_id": u.unique_id if u else None, "ticket_type": t.ticket_type,
            "status": t.status, "rating": t.rating, "last_message": last.text if last else "",
            "created_at": to_iso_utc(t.created_at), "closed_at": to_iso_utc(t.closed_at)}

@app.get("/api/support/tickets/my")
def my_support_tickets(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(SupportTicket).filter(SupportTicket.user_id == user.id).order_by(desc(SupportTicket.created_at)).all()
    return {"items": [serialize_ticket(t, db) for t in items]}

@app.post("/api/support/tickets")
async def create_support_ticket(ticket_type: str = Form("support"), text: str = Form(...),
                                image: Optional[UploadFile] = File(None),
                                user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not text.strip(): raise HTTPException(status_code=400, detail="Введите текст")
    if ticket_type not in ("support", "complaint"): ticket_type = "support"
    t = SupportTicket(user_id=user.id, ticket_type=ticket_type, status="open")
    db.add(t); db.commit(); db.refresh(t)
    img_url = None
    if image and image.filename:
        content = await image.read()
        try: img_url = f"/uploads/support/{save_compressed_image(content, 'uploads/support')}"
        except Exception: raise HTTPException(status_code=400, detail="Ошибка изображения")
    db.add(SupportMessage(ticket_id=t.id, sender_id=user.id, text=text.strip(), image_url=img_url)); db.commit()
    return {"ticket_id": t.id}

@app.get("/api/support/tickets/{ticket_id}/messages")
def support_messages(ticket_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not t: raise HTTPException(status_code=404, detail="Обращение не найдено")
    if t.user_id != user.id and user.role not in ("moderator", "admin"): raise HTTPException(status_code=403, detail="Нет прав")
    msgs = db.query(SupportMessage).filter(SupportMessage.ticket_id == ticket_id).order_by(asc(SupportMessage.created_at)).all()
    return {"ticket": serialize_ticket(t, db),
            "messages": [{"id": m.id, "sender_id": m.sender_id, "text": m.text, "image_url": m.image_url,
                          "created_at": to_iso_utc(m.created_at)} for m in msgs]}

@app.post("/api/support/tickets/{ticket_id}/messages")
async def add_support_message(ticket_id: int, text: str = Form(...), image: Optional[UploadFile] = File(None),
                              user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not t: raise HTTPException(status_code=404, detail="Обращение не найдено")
    if t.user_id != user.id and user.role not in ("moderator", "admin"): raise HTTPException(status_code=403, detail="Нет прав")
    if not text.strip(): raise HTTPException(status_code=400, detail="Введите текст")
    img_url = None
    if image and image.filename:
        content = await image.read()
        try: img_url = f"/uploads/support/{save_compressed_image(content, 'uploads/support')}"
        except Exception: raise HTTPException(status_code=400, detail="Ошибка изображения")
    db.add(SupportMessage(ticket_id=ticket_id, sender_id=user.id, text=text.strip(), image_url=img_url))
    if user.role in ("moderator", "admin") and t.status == "open": t.status = "in_review"
    db.commit(); return {"status": "ok"}

@app.post("/api/support/tickets/{ticket_id}/close-by-user")
def close_ticket_by_user(ticket_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id, SupportTicket.user_id == user.id).first()
    if not t: raise HTTPException(status_code=404, detail="Обращение не найдено")
    t.status = "resolved"
    t.closed_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": "resolved"}

@app.post("/api/support/tickets/{ticket_id}/close")
def close_support_ticket(ticket_id: int, reply: str = Form(...), user: User = Depends(require_moderator), db: Session = Depends(get_db)):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not t: raise HTTPException(status_code=404, detail="Обращение не найдено")
    if not reply.strip(): raise HTTPException(status_code=400, detail="Ответ обязателен")
    now = datetime.now(timezone.utc)
    db.add(SupportMessage(ticket_id=t.id, sender_id=user.id, text=reply.strip()))
    t.status = "resolved"; t.closed_at = now
    if t.ticket_type == "complaint":
        target = db.query(User).filter(User.id == t.user_id).first()
        ann = Announcement(title="Ответ поддержки", text=reply.strip(),
                           target_unique_id=target.unique_id if target else None,
                           type="support_reply", starts_at=now,
                           expires_at=now + timedelta(days=36500))
        db.add(ann); db.commit(); db.refresh(ann)
        db.add(Notification(user_id=t.user_id, kind="local", announcement_id=ann.id,
                            message_ru=f"Ответ на вашу жалобу: {reply.strip()[:120]}",
                            message_en=f"Reply to your complaint: {reply.strip()[:120]}"))
    db.commit()
    return {"status": "resolved"}

@app.post("/api/support/tickets/{ticket_id}/rate")
def rate_support_ticket(ticket_id: int, rating: int = Form(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id, SupportTicket.user_id == user.id).first()
    if not t: raise HTTPException(status_code=404, detail="Обращение не найдено")
    if t.status not in ("resolved", "closed"): raise HTTPException(status_code=400, detail="Обращение ещё не закрыто")
    if rating < 1 or rating > 5: raise HTTPException(status_code=400, detail="Оценка 1-5")
    t.rating = rating; db.commit(); return {"status": "ok"}

@app.get("/api/support/tickets")
def list_support_tickets(search: Optional[str] = None, status: Optional[str] = None, sort: str = "newest",
                         page: int = 1, per_page: int = 5,
                         user: User = Depends(require_moderator), db: Session = Depends(get_db)):
    q = db.query(SupportTicket)
    if status and status != "all": q = q.filter(SupportTicket.status == status)
    if search:
        like = f"%{search.strip()}%"
        uids = [u.id for u in db.query(User).filter(User.unique_id.ilike(like)).all()]
        tids = [m.ticket_id for m in db.query(SupportMessage).filter(SupportMessage.text.ilike(like)).all()]
        q = q.filter(or_(SupportTicket.user_id.in_(uids), SupportTicket.id.in_(tids)))
    q = q.order_by(asc(SupportTicket.created_at) if sort == "oldest" else desc(SupportTicket.created_at))
    total = q.count(); items = q.offset((page - 1) * per_page).limit(per_page).all()
    return {"items": [serialize_ticket(t, db) for t in items], "total": total, "page": page,
            "pages": max(1, (total + per_page - 1) // per_page)}

@app.get("/api/site-feedback/my")
def my_site_feedback(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    f = db.query(SiteFeedback).filter(SiteFeedback.user_id == user.id).first()
    return {"feedback": {"id": f.id, "text": f.text, "rating": f.rating, "created_at": to_iso_utc(f.created_at)} if f else None}

@app.post("/api/site-feedback")
def create_site_feedback(data: SiteFeedbackUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not data.text.strip(): raise HTTPException(status_code=400, detail="Введите текст")
    f = db.query(SiteFeedback).filter(SiteFeedback.user_id == user.id).first()
    if f:
        f.text = data.text.strip(); f.rating = data.rating
    else:
        f = SiteFeedback(user_id=user.id, text=data.text.strip(), rating=data.rating); db.add(f)
    db.commit(); return {"status": "ok"}

@app.put("/api/site-feedback/my")
def update_site_feedback(data: SiteFeedbackUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return create_site_feedback(data, user, db)

@app.get("/api/admin/site-feedback")
def list_site_feedback(search: Optional[str] = None, page: int = 1, per_page: int = 5,
                       user: User = Depends(require_admin), db: Session = Depends(get_db)):
    q = db.query(SiteFeedback)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(SiteFeedback.text.ilike(like))
    q = q.order_by(desc(SiteFeedback.created_at))
    total = q.count(); items = q.offset((page - 1) * per_page).limit(per_page).all()
    return {"items": [{"id": f.id, "user_unique_id": (db.query(User).filter(User.id == f.user_id).first().unique_id if f.user_id else None),
                       "text": f.text, "rating": f.rating, "created_at": to_iso_utc(f.created_at)} for f in items],
            "total": total, "page": page, "pages": max(1, (total + per_page - 1) // per_page)}

@app.get("/api/shop/tariffs")
def get_tariffs(user: User = Depends(get_current_user)):
    return {"items": [{"code": k, **v} for k, v in TARIFFS.items()]}

@app.get("/api/shop/validate-promo")
def validate_promo(code: str = "", tariff: str = "", user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if tariff not in TARIFFS: raise HTTPException(status_code=400, detail="Неверный тариф")
    price = TARIFFS[tariff]["price"]
    discount = 0
    if code and code.strip():
        p = db.query(PromoCode).filter(PromoCode.code == code.strip().upper(), PromoCode.active == True).first()
        if not p: raise HTTPException(status_code=400, detail="Промокод не найден")
        if p.valid_until and as_utc(p.valid_until) < datetime.now(timezone.utc):
            raise HTTPException(status_code=400, detail="Промокод истёк")
        discount = p.discount_percent
    total = round(price * (100 - discount) / 100)
    return {"price": price, "discount": discount, "total": total, "promo_applied": discount > 0}

@app.post("/api/shop/purchase")
def purchase(data: ShopPurchaseRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.tariff not in TARIFFS: raise HTTPException(status_code=400, detail="Неверный тариф")
    t = TARIFFS[data.tariff]; price = t["price"]; discount = 0
    if data.promo_code:
        p = db.query(PromoCode).filter(PromoCode.code == data.promo_code.strip().upper(), PromoCode.active == True).first()
        if not p: raise HTTPException(status_code=400, detail="Промокод не найден")
        if p.valid_until and as_utc(p.valid_until) < datetime.now(timezone.utc):
            raise HTTPException(status_code=400, detail="Промокод истёк")
        discount = p.discount_percent
    expected = round(price * (100 - discount) / 100)
    now = datetime.now(timezone.utc)
    if not (user.role == "admin" or user.is_protected_admin):
        base = as_utc(user.feedback_until) if (user.feedback_until and as_utc(user.feedback_until) > now) else now
        user.feedback_until = base + timedelta(days=t["days"])
        if user.role == "user":
            user.role = "feedback"
    db.add(Subscription(user_id=user.id, tariff=data.tariff, expires_at=now + timedelta(days=t["days"]), active=True))
    db.commit(); db.refresh(user)
    add_log(db, user.unique_id, "shop_purchase", f"{data.tariff} за {expected}")
    return {"status": "paid", "user": serialize_user(user)}

@app.get("/api/admin/promocodes")
def list_promocodes(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    items = db.query(PromoCode).order_by(desc(PromoCode.created_at)).all()
    return {"items": [{"id": p.id, "code": p.code, "discount_percent": p.discount_percent,
                       "valid_until": to_iso_utc(p.valid_until), "active": p.active} for p in items]}

@app.post("/api/admin/promocodes")
def create_promocode(data: PromoCodeCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    code = data.code.strip().upper()
    if not code: raise HTTPException(status_code=400, detail="Введите название")
    if db.query(PromoCode).filter(PromoCode.code == code).first(): raise HTTPException(status_code=400, detail="Код уже существует")
    vu = None
    if data.valid_until:
        try: vu = datetime.fromisoformat(data.valid_until).replace(tzinfo=timezone.utc)
        except Exception: raise HTTPException(status_code=400, detail="Неверная дата")
    p = PromoCode(code=code, discount_percent=max(0, min(100, data.discount_percent)), valid_until=vu, active=True)
    db.add(p); db.commit(); return {"id": p.id}

@app.put("/api/admin/promocodes/{promo_id}")
def update_promocode(promo_id: int, data: PromoCodeCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    p = db.query(PromoCode).filter(PromoCode.id == promo_id).first()
    if not p: raise HTTPException(status_code=404, detail="Промокод не найден")
    code = data.code.strip().upper()
    if not code: raise HTTPException(status_code=400, detail="Введите название")
    if db.query(PromoCode).filter(PromoCode.code == code, PromoCode.id != promo_id).first():
        raise HTTPException(status_code=400, detail="Код уже существует")
    p.code = code
    p.discount_percent = max(0, min(100, data.discount_percent))
    if data.valid_until:
        try: p.valid_until = datetime.fromisoformat(data.valid_until).replace(tzinfo=timezone.utc)
        except Exception: raise HTTPException(status_code=400, detail="Неверная дата")
    else:
        p.valid_until = None
    db.commit(); return {"id": p.id}

@app.delete("/api/admin/promocodes/{promo_id}")
def delete_promocode(promo_id: int, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    p = db.query(PromoCode).filter(PromoCode.id == promo_id).first()
    if not p: raise HTTPException(status_code=404, detail="Промокод не найден")
    db.delete(p); db.commit(); return {"status": "deleted"}