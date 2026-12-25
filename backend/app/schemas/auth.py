from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Literal, Optional


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    name: Optional[str] = None
    # The token of the invitation link. Required while registration is closed.
    invitation: Optional[str] = Field(default=None, max_length=200)

    @field_validator("password")
    @classmethod
    def password_must_fit_bcrypt_limit(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 UTF-8 bytes")
        return value


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserDemo(BaseModel):
    role: Optional[Literal["employee", "manager", "owner"]] = None
    expires_at: str


class UserResponse(BaseModel):
    id: str
    email: str
    name: Optional[str] = None
    is_verified: bool
    is_active: bool
    created_at: str
    # Only for accounts of the public demo.
    demo: Optional[UserDemo] = None

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user_id: str
    refresh_token: Optional[str] = None
    role: Optional[str] = None


class OnboardingData(BaseModel):
    pay_frequency: Optional[str] = None
    monthly_income_range: Optional[str] = None
    payday_range: Optional[str] = None
    financial_pressure: Optional[str] = None
    early_access_use_case: Optional[str] = None
    ai_help_preference: Optional[str] = None


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str


class PreferencesUpdate(BaseModel):
    """Security, job and money emails are not listed: they are always sent."""

    language: Optional[Literal["ru", "en"]] = None
    email_new_requests: Optional[bool] = None
    email_company_updates: Optional[bool] = None


class PreferencesRead(BaseModel):
    language: Optional[str] = None
    email_new_requests: bool
    email_company_updates: bool
    # Whether "new request" emails concern this person at all.
    decides_requests: bool
