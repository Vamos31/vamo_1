from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core import clock
from app.db import get_db
from app.deps import TeamContext, get_current_user, require_admin
from app.models.user import User
from app.schemas.invitation import (
    InvitationAcceptResponse,
    InvitationCreatedResponse,
    InvitationItem,
    InvitationListResponse,
    InvitationPreviewResponse,
)
from app.schemas.member import UserRef
from app.services import invitation_service

# /teams/{team_id}/invitations と /invitations/{token} の2系統があるため、prefix は付けずパスを個別に書く
router = APIRouter(tags=["invitations"])


@router.post(
    "/teams/{team_id}/invitations", response_model=InvitationCreatedResponse, status_code=201
)
def create_invitation(ctx: TeamContext = Depends(require_admin), db: Session = Depends(get_db)):
    invitation = invitation_service.create_invitation(db, ctx.membership.team_id, ctx.user.id)
    return InvitationCreatedResponse(
        id=invitation.id,
        token=invitation.token,
        invite_path=f"/invite/{invitation.token}",
        created_at=invitation.created_at,
        expires_at=invitation.expires_at,
    )


@router.get("/teams/{team_id}/invitations", response_model=InvitationListResponse)
def list_invitations(ctx: TeamContext = Depends(require_admin), db: Session = Depends(get_db)):
    now = clock.now()
    return InvitationListResponse(
        items=[
            InvitationItem(
                id=invitation.id,
                token=invitation.token,
                created_by=UserRef(user_id=creator.id, name=creator.name),
                created_at=invitation.created_at,
                expires_at=invitation.expires_at,
                revoked_at=invitation.revoked_at,
                status=invitation_service.status_of(invitation, now),
            )
            for invitation, creator in invitation_service.list_invitations(db, ctx.membership.team_id)
        ]
    )


@router.delete("/teams/{team_id}/invitations/{invitation_id}", status_code=204)
def revoke_invitation(
    invitation_id: int,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    invitation_service.revoke_invitation(db, ctx.membership.team_id, invitation_id)


@router.get("/invitations/{token}", response_model=InvitationPreviewResponse)
def preview_invitation(
    token: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    invitation, team, already_member = invitation_service.preview_invitation(db, user.id, token)
    return InvitationPreviewResponse(
        team_id=team.id if already_member else None,
        team_name=team.name,
        already_member=already_member,
        expires_at=invitation.expires_at,
    )


@router.post("/invitations/{token}/accept", response_model=InvitationAcceptResponse)
def accept_invitation(
    token: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    team_id, rejoined = invitation_service.accept_invitation(db, user.id, token)
    return InvitationAcceptResponse(team_id=team_id, role="member", rejoined=rejoined)
