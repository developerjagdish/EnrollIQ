import os, hashlib
from pydantic import EmailStr, TypeAdapter
from datetime import date, datetime, timezone
from contextlib import contextmanager
from dotenv import load_dotenv
from argon2 import PasswordHasher
from sqlalchemy import (
    ForeignKey,
    Date,
    DateTime,
    UniqueConstraint,
    CheckConstraint,
    create_engine,
    event,
    select,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column as col, sessionmaker

load_dotenv()
production = os.getenv("APP_ENV", "development") == "production"
url = os.getenv("DATABASE_URL", "sqlite:///./enrolliq.db")
if url.startswith(("postgres://", "postgresql://")):
    url = "postgresql+psycopg://" + url.split("://", 1)[1]
if production and not url.startswith("postgresql+psycopg://"):
    raise RuntimeError("Use PostgreSQL in production")
ledger = os.getenv("AI_LEDGER", "testing")
if ledger not in ("testing", "showcase"):
    raise RuntimeError("Unknown AI_LEDGER")
engine = create_engine(
    url,
    pool_pre_ping=True,
    connect_args={"check_same_thread": False, "timeout": 20}
    if url.startswith("sqlite")
    else {},
)
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def constraints(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")


Session = sessionmaker(engine, expire_on_commit=False)
hasher = PasswordHasher(memory_cost=19456, time_cost=3, parallelism=1)


def now():
    return datetime.now(timezone.utc)


def today():
    return now().date()


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


class Base(DeclarativeBase):
    id: Mapped[int] = col(primary_key=True)


class Admin(Base):
    __tablename__ = "admins"
    email: Mapped[str] = col(unique=True)
    name: Mapped[str] = col(default="Administrator")
    password: Mapped[str]
    token: Mapped[str | None] = col(unique=True)
    expires: Mapped[datetime | None] = col(DateTime(timezone=True))
    college: Mapped[str] = col(default="College Office")
    logo: Mapped[str] = col(default="")
    year: Mapped[str] = col(default="2026–27")
    currency: Mapped[str] = col(default="INR")
    testing: Mapped[int] = col(default=1000)
    showcase: Mapped[int] = col(default=1000)
    batch: Mapped[int] = col(default=5)


class Student(Base):
    __tablename__ = "students"
    code: Mapped[str] = col(unique=True)
    name: Mapped[str]
    email: Mapped[str | None] = col(unique=True)
    phone: Mapped[str | None] = col(unique=True)
    department: Mapped[str] = col(default="")
    year: Mapped[str] = col(default="")
    semester: Mapped[str] = col(default="")
    interests: Mapped[str] = col(default="")
    previous: Mapped[str] = col(default="")
    consent: Mapped[bool] = col(default=False)
    notes: Mapped[str] = col(default="")


class Course(Base):
    __tablename__ = "courses"
    name: Mapped[str] = col(unique=True)
    category: Mapped[str] = col(default="")
    description: Mapped[str] = col(default="")
    fee: Mapped[int]
    duration: Mapped[str] = col(default="")
    eligibility: Mapped[str] = col(default="")
    instructor: Mapped[str] = col(default="")
    start: Mapped[date | None] = col(Date)
    end: Mapped[date | None] = col(Date)
    deadline: Mapped[date | None] = col(Date)
    capacity: Mapped[int]
    status: Mapped[str]
    __table_args__ = (CheckConstraint("capacity > 0 AND fee >= 0"),)


class Enrollment(Base):
    __tablename__ = "enrollments"
    student_id: Mapped[int] = col(ForeignKey("students.id"), index=True)
    course_id: Mapped[int] = col(ForeignKey("courses.id"), index=True)
    date_joined: Mapped[date]
    fee: Mapped[int]
    discount: Mapped[int] = col(default=0)
    status: Mapped[str] = col(default="Active")
    remarks: Mapped[str] = col(default="")
    # NULL lets a cancelled pair enroll again.
    live: Mapped[bool | None] = col(nullable=True)
    __table_args__ = (
        UniqueConstraint("student_id", "course_id", "live"),
        CheckConstraint("discount >= 0 AND discount <= fee"),
    )


class Payment(Base):
    __tablename__ = "payments"
    enrollment_id: Mapped[int] = col(ForeignKey("enrollments.id"), index=True)
    amount: Mapped[int]
    method: Mapped[str]
    paid_on: Mapped[date] = col(default=today)
    __table_args__ = (CheckConstraint("amount > 0"),)


class Enquiry(Base):
    __tablename__ = "enquiries"
    student_id: Mapped[int] = col(ForeignKey("students.id"), index=True)
    course_id: Mapped[int] = col(ForeignKey("courses.id"))
    opened: Mapped[date]
    source: Mapped[str]
    status: Mapped[str]
    last_contact: Mapped[date | None]
    follow_up: Mapped[date | None]
    notes: Mapped[str] = col(default="")


class Recommendation(Base):
    __tablename__ = "recommendations"
    student_id: Mapped[int] = col(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    target: Mapped[int]
    fingerprint: Mapped[str]
    result: Mapped[str]
    created: Mapped[datetime] = col(DateTime(timezone=True), default=now)
    __table_args__ = (UniqueConstraint("student_id", "target"),)


class Usage(Base):
    __tablename__ = "usage_log"
    ledger: Mapped[str]
    model: Mapped[str]
    feature: Mapped[str]
    micros: Mapped[int]
    inputs: Mapped[int] = col(default=0)
    outputs: Mapped[int] = col(default=0)
    status: Mapped[str] = col(default="reserved")
    created: Mapped[datetime] = col(DateTime(timezone=True), default=now)


@contextmanager
def write():
    """Serialize short writes through the singleton admin row. Never wait for AI here."""
    with Session.begin() as db:
        if engine.dialect.name == "sqlite":
            db.execute(text("BEGIN IMMEDIATE"))
        else:
            db.scalar(select(Admin.id).where(Admin.id == 1).with_for_update())
        yield db


def initialize():
    Base.metadata.create_all(engine)
    with write() as db:
        if not db.get(Admin, 1):
            password = os.getenv("ADMIN_PASSWORD", "")
            email = os.getenv("ADMIN_EMAIL", "").strip().lower()
            if not 12 <= len(password) <= 256 or "@" not in email:
                raise RuntimeError(
                    "Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters) for first start"
                )
            db.add(
                Admin(
                    id=1,
                    email=TypeAdapter(EmailStr).validate_python(email).lower(),
                    password=hasher.hash(password),
                )
            )


def rows(db, model):
    return list(db.scalars(select(model).order_by(model.id.desc())))


def public(row):
    return {field.name: getattr(row, field.name) for field in row.__table__.columns}
