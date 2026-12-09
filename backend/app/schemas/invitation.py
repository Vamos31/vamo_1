from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.member import UserRef


class InvitationCreatedResponse(BaseModel):
    id: int
    token: str
    invite_path: str
    created_at: datetime
    expires_at: datetime


class InvitationItem(BaseModel):
    id: int
    token: str
    created_by: UserRef
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None
    status: Literal["active", "expired", "revoked"]


class InvitationListResponse(BaseModel):
    items: list[InvitationItem]


class InvitationPreviewResponse(BaseModel):
    team_id: int | None  # 在籍中の人にだけ返す (チームホームへのリンク用)
    team_name: str
    already_member: bool
    expires_at: datetime


class InvitationAcceptResponse(BaseModel):
    team_id: int
    role: Literal["admin", "member"]
    rejoined: bool
