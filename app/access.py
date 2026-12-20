"""One college. The existing Admin row owns the college and cannot be delegated."""

from datetime import timezone
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select

from .db import Admin, Staff, Session, now, digest, current_user, identity

COOKIE = "enrolliq"
RIGHTS = {
    "Lead": {
        "records",
        "catalog",
        "delete",
        "finance",
        "register",
        "ai",
        "assign",
        "team",
        "settings",
        "audit",
    },
    "Manager": {"records", "catalog", "finance", "register", "ai", "assign"},
    "Admissions": {"records", "register", "ai"},
    "Finance": {"finance"},
}


def permit(right):
    """Unannotated private routes are lead-only. No URL matching."""

    def mark(fn):
        fn.permission = right
        return fn

    return mark


def authenticate(req: Request):
    value = req.cookies.get(COOKIE)
    if value:
        fingerprint = digest(value)
        with Session() as db:
            actor = db.scalar(
                select(Admin).where(Admin.token == fingerprint)
            ) or db.scalar(select(Staff).where(Staff.token == fingerprint))
            if (
                actor
                and actor.active
                and actor.expires
                and actor.expires.replace(tzinfo=timezone.utc) > now()
            ):
                return actor
    raise HTTPException(401, "Please sign in")


async def authorize(req: Request, actor=Depends(authenticate)):
    if req.headers.get("x-workspace-user", str(identity(actor))) != str(identity(actor)):
        raise HTTPException(401, "Account changed. Sign in again.")
    right = getattr(req.scope["endpoint"], "permission", "lead")
    if actor.must_change and right != "session":
        raise HTTPException(403, "Change the temporary password first")
    if (
        actor.role != "Lead"
        and right not in {"session", "member"}
        and right not in RIGHTS[actor.role]
    ):
        raise HTTPException(403, "Your role does not permit this action")
    token = current_user.set(actor)
    try:
        yield
    finally:
        current_user.reset(token)
