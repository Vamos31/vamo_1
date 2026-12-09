from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator

class TeamCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=50)

    @field_validator("name", mode="before")
    @classmethod
    def _strip_name(cls, v: object):
        if isinstance(v, str):
            return v.strip()
        return v

class TeamResponse(BaseModel):
    id: int
    name: str
    created_at: datetime
    role: Literal["admin", "member"]

class TeamListItem(BaseModel):
    id: int
    name: str
    joined_at: datetime
    role: Literal["admin", "member"]

class TeamListResponse(BaseModel):
    items: list[TeamListItem]

class TeamDetailResponse(BaseModel):
    id: int
    name: str
    created_at: datetime
    role: Literal["admin", "member"]
    member_count: int
