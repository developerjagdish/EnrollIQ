"""Team administration, scoped workloads and audit history."""

from datetime import date, timezone, timedelta
from typing import Literal
from fastapi import APIRouter
from pydantic import EmailStr, Field, SecretStr
from sqlalchemy import select

from .db import (
    Admin,
    Staff,
    Task,
    Activity,
    Session,
    write,
    audit,
    identity,
    verified_actor,
    public,
    now,
    hasher,
)
from .access import permit, RIGHTS
from .forms import Form, Label
from .records import check, find

router = APIRouter()
Role = Literal["Admissions", "Finance", "Manager"]
Status = Literal["To do", "In progress", "Done"]


class Member(Form):
    name: Label
    email: EmailStr
    role: Role


class NewMember(Member):
    password: SecretStr = Field(min_length=12, max_length=256)


class UpdateMember(Member):
    active: bool
    revision: int


class Reset(Form):
    password: SecretStr = Field(min_length=12, max_length=256)
    revision: int


class Assignment(Form):
    title: Label
    notes: str = ""
    assignee: int = Field(ge=0)
    due: date
    priority: Literal["Normal", "High", "Urgent"]
    status: Status = "To do"


class RevisedAssignment(Assignment):
    revision: int


class Progress(Form):
    status: Status
    revision: int


def check_email(db, email, key=None):
    email = email.lower()
    check(
        db.get(Admin, 1).email != email
        and not db.scalar(
            select(Staff.id).where(Staff.email == email, Staff.id != key)
        ),
        "An account already uses this email",
    )
    return email


def revision(row, expected):
    check(row.revision == expected, "This record changed. Refresh and review it first.")
    row.revision += 1


def revoke(row):
    row.token = row.expires = None


def team_state(db, user):
    manager = "assign" in RIGHTS[user.role]
    full = user.role == "Lead"
    staff = (
        [db.get(Admin, 1), *db.scalars(select(Staff).order_by(Staff.name))]
        if manager
        else [user]
    )
    people = []
    for person in staff:
        data = dict(
            id=identity(person),
            name=person.name,
            role=person.role,
            active=person.active,
        )
        if full:
            data.update(
                email=person.email,
                must_change=person.must_change,
                setup_expired=bool(
                    person.must_change
                    and (
                        not person.setup_until
                        or person.setup_until.replace(tzinfo=timezone.utc) <= now()
                    )
                ),
                revision=getattr(person, "revision", 0),
                last_login=getattr(person, "last_login", None),
                signed_in=bool(
                    person.token
                    and person.expires
                    and person.expires.replace(tzinfo=timezone.utc) > now()
                ),
            )
        people.append(data)
    q = select(Task).order_by(Task.due, Task.id.desc())
    if not manager:
        q = q.where(Task.assignee == user.id)
    return dict(
        me=dict(id=identity(user), role=user.role, rights=sorted(RIGHTS[user.role])),
        team=people,
        tasks=[dict(public(t), assignee=t.assignee or 0) for t in db.scalars(q)],
    )


@router.get("/work")
@permit("member")
def workload():
    with Session() as db:
        return team_state(db, verified_actor(db))


@router.post("/team")
@permit("team")
def create_member(form: NewMember):
    with write() as db:
        email = check_email(db, form.email)
        row = Staff(
            name=form.name,
            email=email,
            role=form.role,
            password=hasher.hash(form.password.get_secret_value()),
            setup_until=now() + timedelta(days=1),
        )
        db.add(row)
        db.flush()
        audit(db, "Created " + row.role, "Account", row.id)
        return {"id": row.id}


@router.put("/team/{key}")
@permit("team")
def edit_member(key: int, form: UpdateMember):
    with write() as db:
        row = find(db, Staff, key)
        revision(row, form.revision)
        email = check_email(db, form.email, key)
        action = "Updated"
        if row.active != form.active:
            action = "Restored" if form.active else "Suspended"
        if row.role != form.role:
            action += f" ({row.role} to {form.role})"
        # Invalidate even if only a name changed, to discard stale workspace data.
        revoke(row)
        row.name, row.email, row.active, row.role = (
            form.name,
            email,
            form.active,
            form.role,
        )
        audit(db, action, "Account", key)
        return {"ok": True}


@router.post("/team/{key}/reset")
@permit("team")
def reset_member(key: int, form: Reset):
    with write() as db:
        row = find(db, Staff, key)
        revision(row, form.revision)
        revoke(row)
        row.password = hasher.hash(form.password.get_secret_value())
        row.must_change = True
        row.setup_until = now() + timedelta(days=1)
        audit(db, "Reset password", "Account", key)
        return {"ok": True}


@router.post("/team/{key}/revoke")
@permit("team")
def end_session(key: int):
    with write() as db:
        row = find(db, Staff, key)
        revoke(row)
        audit(db, "Ended session", "Account", key)
        return {"ok": True}


def save_task(form, key=None):
    with write() as db:
        if form.assignee:
            check(find(db, Staff, form.assignee).active, "Choose an active assignee")
        task = find(db, Task, key) if key else Task()
        if key:
            revision(task, form.revision)
        for k, v in form.model_dump(exclude={"revision"}).items():
            setattr(task, k, v)
        task.assignee = form.assignee or None
        db.add(task)
        db.flush()
        audit(db, "Updated" if key else "Assigned", "Task", task.id)
        return {"id": task.id}


@router.post("/tasks")
@permit("assign")
def create_task(form: Assignment):
    return save_task(form)


@router.put("/tasks/{key}")
@permit("assign")
def edit_task(key: int, form: RevisedAssignment):
    check(key > 0, "Invalid task", 404)
    return save_task(form, key)


@router.put("/tasks/{key}/progress")
@permit("member")
def progress(key: int, form: Progress):
    with write() as db:
        user = verified_actor(db)
        row = find(db, Task, key)
        check(
            "assign" in RIGHTS[user.role] or row.assignee == user.id,
            "Task unavailable",
            403,
        )
        revision(row, form.revision)
        row.status = form.status
        audit(db, "Marked " + form.status, "Task", row.id)
        return {"ok": True}


@router.get("/activity")
@permit("audit")
def activity(before: int | None = None, actor: int | None = None, resource: str = ""):
    with Session() as db:
        verified_actor(db)
        query = select(Activity)
        if actor is not None:
            query = query.where(Activity.actor_id == actor)
        if resource:
            query = query.where(Activity.resource == resource)
        if before is not None:
            query = query.where(Activity.id < before)
        events = list(db.scalars(query.order_by(Activity.id.desc()).limit(51)))
        return {
            "events": [
                dict(public(e), created=e.created.replace(tzinfo=timezone.utc))
                for e in events[:50]
            ],
            "more": len(events) > 50,
        }
