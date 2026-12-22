from typing import Optional, List, Any
from pydantic import BaseModel, Field

class RegisterRequest(BaseModel):
    contact: str
    login: str = Field(min_length=3, max_length=35)
    password: str
    confirm_password: str

class LoginRequest(BaseModel):
    identifier: str
    password: str

class ProfileUpdateRequest(BaseModel):
    login: Optional[str] = Field(default=None, max_length=35)
    email: Optional[str] = None
    phone: Optional[str] = None
    name: Optional[str] = Field(default=None, max_length=35)
    old_password: Optional[str] = None
    password: Optional[str] = None
    confirm_password: Optional[str] = None

class SettingsUpdateRequest(BaseModel):
    theme: Optional[str] = None
    language: Optional[str] = None
    role_pref_mode: Optional[str] = None
    last_selected_role: Optional[str] = None
    notification_level: Optional[str] = None

class FeedbackStatusUpdate(BaseModel):
    status: str
    rejection_reason: Optional[str] = None

class UserAdminUpdate(BaseModel):
    role: Optional[str] = None
    is_blocked: Optional[bool] = None
    block_duration: Optional[str] = None
    is_muted: Optional[bool] = None
    mute_duration: Optional[str] = None

class AnnouncementCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    text: Optional[str] = ""
    target_unique_id: Optional[str] = None
    schedule_mode: str = "now"
    delay_minutes: Optional[int] = 0
    scheduled_at: Optional[str] = None
    duration: str = "1d"
    content_type: str = "announcement"
    poll_questions: Optional[List[Any]] = None
    feedback_topics: Optional[List[str]] = None
    rating_required: Optional[bool] = True

class AnnouncementUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    text: Optional[str] = ""
    content_type: Optional[str] = None
    poll_questions: Optional[List[Any]] = None
    feedback_topics: Optional[List[str]] = None
    rating_required: Optional[bool] = None

class CampaignCreate(BaseModel):
    kind: str = "feedback"
    title: str
    description: Optional[str] = ""
    topics: Optional[List[str]] = []
    questions: Optional[List[Any]] = []
    anonymous: bool = False
    rating_required: bool = True

class CampaignRespond(BaseModel):
    title: Optional[str] = None
    topics: Optional[List[str]] = []
    rating: Optional[int] = None
    text: Optional[str] = None
    answers: Optional[List[Any]] = []
    anonymous: bool = False

class ShopPurchaseRequest(BaseModel):
    tariff: str
    promo_code: Optional[str] = None

class PromoCodeCreate(BaseModel):
    code: str
    discount_percent: int = 0
    valid_until: Optional[str] = None

class SiteFeedbackUpdate(BaseModel):
    text: str
    rating: int