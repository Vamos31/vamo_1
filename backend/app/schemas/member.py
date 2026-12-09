from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Role = Literal["admin", "member"]


class UserRef(BaseModel):
    """「誰が」を表す最小の形。日程の作成者などに使う。"""

    user_id: int
    name: str


class MemberItem(BaseModel):
    user_id: int
    name: str
    email: str | None  # 幹事にだけ返す
    role: Role
    joined_at: datetime
    left_at: datetime | None


class MemberListResponse(BaseModel):
    items: list[MemberItem]


class RoleUpdateRequest(BaseModel):
    role: Role


class RoleResponse(BaseModel):
    user_id: int
    role: Role
