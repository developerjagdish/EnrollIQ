import csv, io, zipfile
from fastapi import APIRouter, HTTPException, UploadFile
from openpyxl import load_workbook
from pydantic import ValidationError
from sqlalchemy import select, func, delete
from .access import permit
from .db import (
    audit,
    verified_actor,
    Student,
    Course,
    Enrollment,
    Payment,
    Enquiry,
    Recommendation,
    write,
    today,
)
from .forms import (
    StudentForm,
    CourseForm,
    EnquiryForm,
    Register,
    EditRegistration,
    Installment,
)

router = APIRouter()


def check(condition, message, status=409):
    if not condition:
        raise HTTPException(status, message)


def find(db, model, key):
    obj = db.get(model, key)
    check(obj is not None, "Record not found", 404)
    return obj


def assign(obj, form):
    for k, v in form.model_dump().items():
        setattr(obj, k, v)


def invalidate(db, student_id=None):
    stmt = delete(Recommendation)
    if student_id:
        stmt = stmt.where(Recommendation.student_id == student_id)
    db.execute(stmt)


@router.post("/students")
@permit("records")
def add_student(form: StudentForm):
    return save_student(form, None)


@router.put("/students/{key}")
@permit("records")
def update_student(form: StudentForm, key: int):
    return save_student(form, key)


def save_student(form: StudentForm, key: int | None):
    with write() as db:
        s = find(db, Student, key) if key is not None else Student()
        assign(s, form)
        db.add(s)
        db.flush()
        if key is not None:
            invalidate(db, s.id)
            if not s.consent:
                for q in db.scalars(select(Enquiry).where(Enquiry.student_id == s.id)):
                    q.follow_up = None
        audit(db, "Updated" if key is not None else "Created", "Student", s.id)
        return {"id": s.id}


def read_sheet(name, content):
    if name.endswith(".csv"):
        yield from csv.reader(io.StringIO(content.decode("utf-8-sig")), strict=True)
    elif name.endswith(".xlsx"):
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            check(
                sum(f.file_size for f in z.infolist()) <= 25_000_000,
                "Workbook too large",
                413,
            )
        book = load_workbook(
            io.BytesIO(content), read_only=True, data_only=True, keep_links=False
        )
        try:
            yield from book.worksheets[0].iter_rows(values_only=True, max_col=30)
        finally:
            book.close()
    else:
        raise HTTPException(422, "Choose a .csv or .xlsx file")


@router.post("/import")
@permit("records")
def upload(file: UploadFile):
    content = file.file.read(5_000_001)
    check(len(content) <= 5_000_000, "File must be at most 5 MB", 413)
    try:
        lines = read_sheet((file.filename or "").lower(), content)
        headers = [str(v or "").strip().lower() for v in next(lines)]
        named = [h for h in headers if h]
        check(
            {"code", "name"} <= set(named) <= set(StudentForm.model_fields)
            and len(named) == len(set(named)),
            "Use the template headers including code and name",
            422,
        )
        valid = []
        errors = []
        for n, row in enumerate(lines, 2):
            check(n <= 10001, "Upload up to 10,000 rows", 413)
            data = {
                k: str(v).strip()
                for k, v in zip(headers, row)
                if k and v is not None and str(v).strip()
            }
            if not data:
                continue
            try:
                valid.append((n, StudentForm(**data)))
            except ValidationError as exc:
                err = exc.errors()[0]
                errors.append(f"Row {n} • {err['loc'][0]} — {err['msg']}")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            422, "Unreadable spreadsheet. Check encoding, headers and sheet format."
        )
    with write() as db:
        codes = set()
        emails = set()
        phones = set()
        for code, email, phone in db.execute(
            select(Student.code, Student.email, Student.phone)
        ):
            codes.add(code)
            emails.add(email)
            phones.add(phone)
        added = 0
        for n, s in valid:
            if (
                s.code in codes
                or (s.email and s.email in emails)
                or (s.phone and s.phone in phones)
            ):
                errors.append(f"Row {n} • Duplicate code, email or phone")
                continue
            db.add(Student(**s.model_dump()))
            added += 1
            codes.add(s.code)
            emails.add(s.email)
            phones.add(s.phone)
        audit(db, "Imported", "Roster", str(added) + " added")
        return {"added": added, "errors": errors}


@router.delete("/students/{key}")
@permit("delete")
def drop_student(key: int):
    with write() as db:
        db.delete(find(db, Student, key))
        audit(db, "Deleted", "Student", key)
    return {"ok": True}


def occupied(db, key):
    return db.scalar(
        select(func.count())
        .select_from(Enrollment)
        .where(Enrollment.course_id == key, Enrollment.live.is_(True))
    )


def available(c, count):
    return (
        c.status == "Active"
        and count < c.capacity
        and all(not d or d >= today() for d in (c.deadline, c.end))
    )


@router.post("/courses")
@permit("catalog")
def add_course(form: CourseForm):
    return save_course(form, None)


@router.put("/courses/{key}")
@permit("catalog")
def update_course(form: CourseForm, key: int):
    return save_course(form, key)


def save_course(form: CourseForm, key: int | None):
    with write() as db:
        c = find(db, Course, key) if key is not None else Course()
        if key is not None:
            check(
                form.capacity >= occupied(db, key),
                "Capacity below existing registrations",
            )
        assign(c, form)
        db.add(c)
        db.flush()
        invalidate(db)
        audit(db, "Updated" if key is not None else "Created", "Course", c.id)
        return {"id": c.id}


@router.delete("/courses/{key}")
@permit("delete")
def drop_course(key: int):
    with write() as db:
        invalidate(db)
        db.delete(find(db, Course, key))
        audit(db, "Deleted", "Course", key)
    return {"ok": True}


@router.post("/enquiries")
@permit("records")
def add_enquiry(form: EnquiryForm):
    return save_enquiry(form, None)


@router.put("/enquiries/{key}")
@permit("records")
def update_enquiry(form: EnquiryForm, key: int):
    return save_enquiry(form, key)


def save_enquiry(form: EnquiryForm, key: int | None):
    with write() as db:
        s = find(db, Student, form.student_id)
        find(db, Course, form.course_id)
        q = find(db, Enquiry, key) if key is not None else Enquiry()
        if key is not None:
            check(
                q.status != "Enrolled"
                and (q.student_id, q.course_id) == (s.id, form.course_id),
                "Converted or mismatched enquiry",
            )
        assign(q, form)
        if q.status == "Not interested":
            q.follow_up = None
            for related in db.scalars(
                select(Enquiry).filter_by(student_id=s.id, course_id=form.course_id)
            ):
                related.follow_up = None
        elif q.follow_up:
            check(
                not db.scalar(
                    select(Enquiry.id).filter_by(
                        student_id=s.id,
                        course_id=form.course_id,
                        status="Not interested",
                    )
                ),
                "Student declined this course",
            )

        check(
            s.consent or not q.follow_up,
            "Contact permission is required to schedule follow-up",
        )
        db.add(q)
        db.flush()
        invalidate(db, s.id)
        audit(db, "Updated" if key is not None else "Created", "Enquiry", q.id)
        return {"id": q.id}


@router.post("/enrollments")
@permit("register")
def enroll(form: Register):
    with write() as db:
        s = find(db, Student, form.student_id)
        c = find(db, Course, form.course_id)
        if verified_actor(db).role == "Admissions":
            check(
                not form.discount and not form.paid,
                "A manager must approve discounts. Finance records payments.",
                403,
            )
        check(available(c, occupied(db, c.id)), "Course full or registration closed")
        check(form.expected_fee == c.fee, "Course fee changed. Refresh and review.")
        check(form.date_joined <= today(), "Enrollment date cannot be in the future")
        check(
            form.discount + form.paid <= c.fee,
            "Discount and payment exceed the course fee",
        )
        if form.enquiry_id is not None:
            q = find(db, Enquiry, form.enquiry_id)
            check(
                (q.student_id, q.course_id) == (s.id, c.id)
                and q.status not in ("Enrolled", "Not interested")
                and q.opened <= form.date_joined,
                "Enquiry does not match this enrollment or date",
            )
            audit(db, "Converted", "Enquiry", q.id)
            q.status = "Enrolled"
            q.follow_up = None
        e = Enrollment(
            student_id=s.id,
            course_id=c.id,
            fee=c.fee,
            discount=form.discount,
            live=True,
            date_joined=form.date_joined,
            remarks=form.remarks,
        )
        db.add(e)
        db.flush()
        if form.paid:
            payment = Payment(enrollment_id=e.id, amount=form.paid, method=form.method)
            db.add(payment)
            db.flush()
            audit(db, "Recorded", "Payment", payment.id)
        audit(db, "Created", "Enrollment", e.id)
        invalidate(db, s.id)
        return {"id": e.id}


def paid(db, key):
    return (
        db.scalar(select(func.sum(Payment.amount)).where(Payment.enrollment_id == key))
        or 0
    )


@router.put("/enrollments/{key}")
@permit("catalog")
def change(form: EditRegistration, key: int):
    with write() as db:
        e = find(db, Enrollment, key)
        check(e.live, "Cancelled records are final")
        if form.status == "Cancelled":
            check(not paid(db, key), "A paid enrollment cannot be cancelled")
            e.live = None
        assign(e, form)
        audit(db, "Marked " + form.status, "Enrollment", e.id)
    return {"ok": True}


@router.post("/enrollments/{key}/payments")
@permit("finance")
def pay(form: Installment, key: int):
    with write() as db:
        e = find(db, Enrollment, key)
        balance = e.fee - e.discount - paid(db, key)
        check(
            form.expected_due == balance,
            "Balance changed. Refresh before recording another payment.",
        )
        check(
            e.live and 0 < form.amount <= balance,
            "Payment must be positive and no greater than the balance",
        )
        p = Payment(enrollment_id=key, amount=form.amount, method=form.method)
        db.add(p)
        db.flush()
        audit(db, "Recorded", "Payment", p.id)
        return {"id": p.id}
