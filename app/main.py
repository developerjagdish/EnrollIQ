import json, secrets, time
from collections import defaultdict, deque
from threading import Lock
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, Request, Response, HTTPException, APIRouter
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, FileResponse
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from datetime import timedelta, timezone
from argon2.exceptions import VerificationError
from . import ai, records, team
from .access import authenticate, authorize, permit, COOKIE
from .db import Staff, verified_actor, audit
from .db import (
    initialize,
    Admin,
    Session,
    hasher,
    digest,
    production,
    now,
    write,
    rows,
    public,
    Student,
    Course,
    Enquiry,
    Enrollment,
    Recommendation,
    Payment,
    ledger,
    today,
)
from .forms import Login, Settings, Password
from .records import check


@asynccontextmanager
async def lifespan(app):
    initialize()
    yield


app = FastAPI(
    title="EnrollIQ",
    lifespan=lifespan,
    docs_url=None if production else "/docs",
    redoc_url=None,
    openapi_url=None if production else "/openapi.json",
)
app.add_middleware(GZipMiddleware, minimum_size=1000)
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(24))


@app.middleware("http")
async def security(req: Request, call_next):
    if (
        req.method not in {"GET", "HEAD", "OPTIONS"}
        and req.headers.get("x-enrolliq") != "1"
    ):
        return JSONResponse({"detail": "Missing same-origin request header"}, 403)
    if int(req.headers.get("content-length") or 0) > 5_500_000:
        return JSONResponse({"detail": "Request too large"}, 413)
    resp = await call_next(req)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "no-referrer"
    if production:
        resp.headers["Strict-Transport-Security"] = "max-age=31536000"
        resp.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        resp.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        )
    if req.url.path.startswith("/api") or req.url.path == "/":
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.exception_handler(RequestValidationError)
async def invalid(_, exc):
    err = exc.errors()[0]
    return JSONResponse({"detail": f"{err['loc'][-1]} • {err['msg']}"}, 422)


@app.exception_handler(IntegrityError)
async def conflict(_, exc):
    return JSONResponse(
        {
            "detail": "Duplicate value or linked history. Check codes, contacts, course names and existing registrations."
        },
        409,
    )


@app.get("/api/health")
def health():
    with Session() as db:
        db.execute(text("SELECT 1"))
    return {"ok": True}


attempts = defaultdict(deque)
gate = Lock()


@app.get("/api/session")
def session_status(req: Request):
    if not req.cookies.get(COOKIE):
        return {"authenticated": False}
    try:
        a = authenticate(req)
    except HTTPException:
        return {"authenticated": False}
    return {
        "authenticated": True,
        "account": team.identity(a),
        "must_change": a.must_change,
        "expires": a.expires.replace(tzinfo=timezone.utc),
    }


@app.post("/api/login")
def login(form: Login, req: Request, response: Response):
    ip = req.client.host if req.client else "local"
    with gate:
        recent = attempts[ip]
        stamp = time.monotonic()
        while recent and recent[0] < stamp - 60:
            recent.popleft()
        check(len(recent) < 10, "Too many attempts. Wait a minute.", 429)
        recent.append(stamp)
    with write() as db:
        email = form.email.strip().lower()
        a = db.scalar(select(Admin).where(Admin.email == email)) or db.scalar(
            select(Staff).where(Staff.email == email)
        )
        try:
            valid = hasher.verify(
                a.password if a else DUMMY_HASH, form.password.get_secret_value()
            )
        except VerificationError:
            valid = False
        check(
            valid
            and a
            and a.active
            and (
                not a.must_change
                or (
                    a.setup_until and a.setup_until.replace(tzinfo=timezone.utc) > now()
                )
            ),
            "Incorrect email or password",
            401,
        )
        token = secrets.token_urlsafe(32)
        a.token = digest(token)
        a.expires = now() + timedelta(hours=8)
        if isinstance(a, Staff):
            a.last_login = now()
            if a.must_change:
                a.expires = min(a.expires, a.setup_until.replace(tzinfo=timezone.utc))
        audit(db, "Signed in", "Session", actor=a)
    # Staff at the same campus may all share an IP. Only failures consume the quota.
    with gate:
        if stamp in recent:
            recent.remove(stamp)
    response.set_cookie(
        COOKIE,
        token,
        max_age=28800,
        secure=production,
        httponly=True,
        samesite="strict",
    )
    return {"ok": True, "must_change": a.must_change}


private = APIRouter(prefix="/api", dependencies=[Depends(authorize)])
private.include_router(records.router)
private.include_router(ai.router)
private.include_router(team.router)


@private.post("/logout")
@permit("session")
def logout(response: Response):
    with write() as db:
        a = verified_actor(db)
        team.revoke(a)
        audit(db, "Signed out", "Session")
    response.delete_cookie(COOKIE)
    return {"ok": True}


@private.put("/password")
@permit("session")
def password(form: Password, response: Response):
    with write() as db:
        a = verified_actor(db)
        try:
            hasher.verify(a.password, form.current.get_secret_value())
        except VerificationError:
            raise HTTPException(422, "Incorrect current password")
        check(
            form.current.get_secret_value() != form.new.get_secret_value(),
            "Choose a different password",
            422,
        )
        a.password = hasher.hash(form.new.get_secret_value())
        if isinstance(a, Staff):
            a.must_change = False
            a.setup_until = None
            a.revision += 1
        team.revoke(a)
        audit(db, "Changed password", "Session")
    response.delete_cookie(COOKIE)
    return {"ok": True}


@private.put("/settings")
@permit("settings")
def settings(form: Settings):
    with write() as db:
        a = db.get(Admin, 1)
        if a.currency != form.currency:
            check(
                not db.scalar(select(Course.id).limit(1)),
                "Set currency before adding courses",
            )
        check(
            not db.scalar(select(Staff.id).where(Staff.email == form.email.lower())),
            "A staff member uses this email",
        )
        audit(db, "Updated", "Settings")
        setattr(a, ledger, form.budget)
        for k, v in form.model_dump(exclude={"budget"}).items():
            setattr(a, k, v)
        a.email = a.email.lower()
    return {"ok": True}


@private.get("/state")
@permit("member")
def state():
    # One coherent dashboard payload, no personal data in localStorage.
    with Session() as db:
        if db.get_bind().dialect.name == "postgresql":
            db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
        else:
            db.execute(text("BEGIN"))
        a = db.get(Admin, 1)
        user = verified_actor(db)
        finance = user.role == "Finance"
        courses = rows(db, Course)
        enrollments = rows(db, Enrollment)
        catalog = ai.open_courses(db)
        recs = []
        for r in [] if finance else rows(db, Recommendation):
            result = json.loads(r.result)
            if result["course"] is not None and result["course"] not in catalog:
                continue
            if result["alternative"] not in catalog:
                result["alternative"] = None
            recs.append(
                dict(
                    student_id=r.student_id,
                    created=r.created,
                    target=r.target,
                    **result,
                )
            )
        # Finance needs enrollment identities and balances, never the outreach roster.
        if finance:
            student_ids = {e.student_id for e in enrollments}
            students = [
                dict(
                    id=s.id,
                    code=s.code,
                    name=s.name,
                    department=s.department,
                    email=None,
                    phone=None,
                    notes="",
                    year="",
                    semester="",
                    interests="",
                    previous="",
                    consent=False,
                )
                for s in rows(db, Student)
                if s.id in student_ids
            ]
        else:
            students = [public(s) for s in rows(db, Student)]
        return dict(
            **team.team_state(db, user),
            today=today(),
            expires=user.expires.replace(tzinfo=timezone.utc),
            profile=dict(
                name=user.name,
                email=user.email,
                college=a.college,
                logo=a.logo,
                year=a.year,
                currency=a.currency,
            ),
            ai=ai.stats(db, a) if not finance else {},
            students=students,
            courses=[dict(public(c), available=c.id in catalog) for c in courses],
            enrollments=[
                dict(public(e), remarks="") if finance else public(e)
                for e in enrollments
            ],
            payments=[public(p) for p in rows(db, Payment)],
            enquiries=[] if finance else [public(q) for q in rows(db, Enquiry)],
            recommendations=recs,
        )


app.include_router(private)
dist = Path(__file__).resolve().parent.parent / "web" / "dist"
if (dist / "assets").exists():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")


@app.get("/")
def index():
    if not (dist / "index.html").exists():
        raise HTTPException(503, "Build web or use Vite in development")
    return FileResponse(dist / "index.html")


@app.get("/icon.svg")
def icon():
    return FileResponse(dist / "icon.svg")


@app.get("/student.svg")
def mascot():
    return FileResponse(dist / "student.svg")
