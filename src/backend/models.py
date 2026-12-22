from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from database import Base

def utc_now():
    return datetime.now(timezone.utc)

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    unique_id = Column(String(9), unique=True, index=True, nullable=False)
    login = Column(String(35), unique=True, index=True, nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=True)
    phone = Column(String(30), unique=True, index=True, nullable=True)
    name = Column(String(35), default="Пользователь")
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="user")
    is_protected_admin = Column(Boolean, default=False)
    is_blocked = Column(Boolean, default=False)
    blocked_until = Column(DateTime, nullable=True)
    is_muted = Column(Boolean, default=False)
    muted_until = Column(DateTime, nullable=True)
    avatar_url = Column(String(255), nullable=True)
    theme = Column(String(10), default="dark")
    language = Column(String(5), default="ru")
    role_pref_mode = Column(String(15), default="highest")
    last_selected_role = Column(String(20), default="user")
    notification_level = Column(String(20), default="all")
    notifications_enabled_at = Column(DateTime, nullable=True)
    feedback_until = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now)

    feedbacks = relationship("Feedback", back_populates="author", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")

class Feedback(Base):
    __tablename__ = "feedbacks"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(70), nullable=False)
    category = Column(String(40), default="general")
    topics = Column(Text, nullable=True)
    rating = Column(Integer, nullable=True)
    text = Column(Text, nullable=False)
    media_url = Column(String(255), nullable=True)
    status = Column(String(20), default="new")
    rejection_reason = Column(Text, nullable=True)
    rejection_reason_edited = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utc_now)
    author = relationship("User", back_populates="feedbacks")

class Announcement(Base):
    __tablename__ = "announcements"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(120), nullable=False)
    text = Column(Text, nullable=False)
    target_unique_id = Column(String(9), nullable=True)
    type = Column(String(20), default="manual")
    content_type = Column(String(20), default="announcement")
    poll_data = Column(Text, nullable=True)
    feedback_template = Column(Text, nullable=True)
    starts_at = Column(DateTime, default=utc_now, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=utc_now)

class AnnouncementDismissal(Base):
    __tablename__ = "announcement_dismissals"
    id = Column(Integer, primary_key=True, index=True)
    announcement_id = Column(Integer, ForeignKey("announcements.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    dismissed_at = Column(DateTime, default=utc_now)

class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    kind = Column(String(20), default="status")
    message_ru = Column(String(300), nullable=False)
    message_en = Column(String(300), nullable=False)
    announcement_id = Column(Integer, nullable=True)
    is_read = Column(Boolean, default=False)
    read_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now)
    user = relationship("User", back_populates="notifications")

class NotificationDismissal(Base):
    __tablename__ = "notification_dismissals"
    id = Column(Integer, primary_key=True, index=True)
    notification_id = Column(Integer, ForeignKey("notifications.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    dismissed_at = Column(DateTime, default=utc_now)

class ActionLog(Base):
    __tablename__ = "action_logs"
    id = Column(Integer, primary_key=True, index=True)
    actor_unique_id = Column(String(9), nullable=False)
    action = Column(String(100), nullable=False)
    details = Column(String(300), default="")
    created_at = Column(DateTime, default=utc_now)

class AnnouncementResponse(Base):
    __tablename__ = "announcement_responses"
    id = Column(Integer, primary_key=True, index=True)
    announcement_id = Column(Integer, ForeignKey("announcements.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    response_type = Column(String(20), default="feedback")
    title = Column(String(120), nullable=True)
    topics = Column(Text, nullable=True)
    rating = Column(Integer, nullable=True)
    text = Column(Text, nullable=True)
    answers = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now)

class FeedbackProfile(Base):
    __tablename__ = "feedback_profiles"
    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(120), nullable=False)
    slogan = Column(String(200), default="")
    avatar_url = Column(String(255), nullable=True)
    code = Column(String(20), unique=True, index=True, nullable=False)
    allow_anonymous = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utc_now)

class FeedbackCampaign(Base):
    __tablename__ = "feedback_campaigns"
    id = Column(Integer, primary_key=True, index=True)
    profile_id = Column(Integer, ForeignKey("feedback_profiles.id", ondelete="CASCADE"), nullable=False)
    kind = Column(String(20), default="feedback")
    title = Column(String(120), nullable=False)
    description = Column(Text, default="")
    topics = Column(Text, nullable=True)
    questions = Column(Text, nullable=True)
    anonymous = Column(Boolean, default=False)
    rating_required = Column(Boolean, default=True)
    code = Column(String(20), unique=True, index=True, nullable=False)
    created_at = Column(DateTime, default=utc_now)

class CampaignResponse(Base):
    __tablename__ = "campaign_responses"
    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("feedback_campaigns.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    title = Column(String(70), nullable=True)
    topics = Column(Text, nullable=True)
    rating = Column(Integer, nullable=True)
    text = Column(Text, nullable=True)
    media_url = Column(String(255), nullable=True)
    answers = Column(Text, nullable=True)
    anonymous = Column(Boolean, default=False)
    status = Column(String(20), default="pending")
    rejection_reason = Column(Text, nullable=True)
    rejection_reason_edited = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utc_now)

class SupportTicket(Base):
    __tablename__ = "support_tickets"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    ticket_type = Column(String(20), default="support")
    status = Column(String(20), default="open")
    rating = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=utc_now)
    closed_at = Column(DateTime, nullable=True)

class SupportMessage(Base):
    __tablename__ = "support_messages"
    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("support_tickets.id", ondelete="CASCADE"), nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    text = Column(Text, nullable=False)
    image_url = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=utc_now)

class SiteFeedback(Base):
    __tablename__ = "site_feedbacks"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    text = Column(Text, nullable=False)
    rating = Column(Integer, default=5)
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

class PromoCode(Base):
    __tablename__ = "promo_codes"
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(40), unique=True, index=True, nullable=False)
    discount_percent = Column(Integer, default=0)
    valid_until = Column(DateTime, nullable=True)
    active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utc_now)

class Subscription(Base):
    __tablename__ = "subscriptions"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    tariff = Column(String(20), nullable=False)
    started_at = Column(DateTime, default=utc_now)
    expires_at = Column(DateTime, nullable=False)
    active = Column(Boolean, default=True)