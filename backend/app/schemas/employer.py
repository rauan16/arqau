from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class EmployerCreate(BaseModel):
    legal_name: str = Field(..., min_length=1)
    display_name: Optional[str] = None
    registration_number: Optional[str] = None
    country: Optional[str] = None


class EmployerRead(BaseModel):
    id: str
    legal_name: str
    display_name: Optional[str] = None
    registration_number: Optional[str] = None
    country: Optional[str] = None
    status: str
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class EmployerProfileUpdate(BaseModel):
    """What an owner may correct. The status is not theirs to change."""

    legal_name: Optional[str] = Field(None, min_length=1, max_length=200)
    display_name: Optional[str] = Field(None, max_length=120)
    registration_number: Optional[str] = Field(None, max_length=40)

    @field_validator("legal_name")
    @classmethod
    def legal_name_must_not_be_empty(cls, value: Optional[str]) -> str:
        if not value or not value.strip():
            raise ValueError("legal_name cannot be empty or whitespace only")
        return value.strip()

    @field_validator("display_name", "registration_number")
    @classmethod
    def blank_is_none(cls, value: Optional[str]) -> Optional[str]:
        return (value or "").strip() or None
