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
from . import ai, records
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
COOKIE = "enrolliq"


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


def authenticate(req: Request):
    token = req.cookies.get(COOKIE, "")
    with Session() as db:
        a = db.get(Admin, 1)
        check(
            token
            and a.token
            and secrets.compare_digest(a.token, digest(token))
            and a.expires
            and a.expires.replace(tzinfo=timezone.utc) > now(),
            "Please sign in",
            401,
        )
        return a


@app.get("/api/session")
def session_status(req: Request):
    if not req.cookies.get(COOKIE):
        return {"authenticated": False}
    try:
        a = authenticate(req)
    except HTTPException:
        return {"authenticated": False}
    return {"authenticated": True, "expires": a.expires.replace(tzinfo=timezone.utc)}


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
        a = db.get(Admin, 1)
        try:
            valid = hasher.verify(a.password, form.password.get_secret_value())
        except VerificationError:
            valid = False
        check(
            valid and a.email == form.email.strip().lower(),
            "Incorrect email or password",
            401,
        )
        token = secrets.token_urlsafe(32)
        a.token = digest(token)
        a.expires = now() + timedelta(hours=8)
    response.set_cookie(
        COOKIE,
        token,
        max_age=28800,
        secure=production,
        httponly=True,
        samesite="strict",
    )
    return {"ok": True}


private = APIRouter(prefix="/api", dependencies=[Depends(authenticate)])
private.include_router(records.router)
private.include_router(ai.router)


@private.post("/logout")
def logout(response: Response):
    with write() as db:
        db.get(Admin, 1).token = None
    response.delete_cookie(COOKIE)
    return {"ok": True}


@private.put("/password")
def password(form: Password, response: Response):
    with write() as db:
        a = db.get(Admin, 1)
        try:
            hasher.verify(a.password, form.current.get_secret_value())
        except VerificationError:
            raise HTTPException(422, "Incorrect current password")
        a.password = hasher.hash(form.new.get_secret_value())
        a.token = None
    response.delete_cookie(COOKIE)
    return {"ok": True}


@private.put("/settings")
def settings(form: Settings):
    with write() as db:
        a = db.get(Admin, 1)
        if a.currency != form.currency:
            check(
                not db.scalar(select(Course.id).limit(1)),
                "Set currency before adding courses",
            )
        setattr(a, ledger, form.budget)
        for k, v in form.model_dump(exclude={"budget"}).items():
            setattr(a, k, v)
        a.email = a.email.lower()
    return {"ok": True}


@private.get("/state")
def state():
    # Single admin pilot. One coherent dashboard payload, no personal data in localStorage.
    with Session() as db:
        if db.get_bind().dialect.name == "postgresql":
            db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
        else:
            db.execute(text("BEGIN"))
        a = db.get(Admin, 1)
        courses = rows(db, Course)
        enrollments = rows(db, Enrollment)
        catalog = ai.open_courses(db)
        recs = []
        for r in rows(db, Recommendation):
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
        return dict(
            today=today(),
            expires=a.expires.replace(tzinfo=timezone.utc),
            profile={
                k: getattr(a, k)
                for k in ("name", "email", "college", "logo", "year", "currency")
            },
            ai=ai.stats(db, a),
            students=[public(s) for s in rows(db, Student)],
            courses=[dict(public(c), available=c.id in catalog) for c in courses],
            enrollments=[public(e) for e in enrollments],
            payments=[public(p) for p in rows(db, Payment)],
            enquiries=[public(q) for q in rows(db, Enquiry)],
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
