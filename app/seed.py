"""Generate synthetic data only on explicit operator request, never on startup."""

import sys, random
from datetime import timedelta
from sqlalchemy import select
from .db import (
    Admin,
    Student,
    Course,
    Enrollment,
    Payment,
    Enquiry,
    initialize,
    today,
    write,
)

courses = [
    ("AI & Machine Learning", 5000),
    ("AI Productivity Tools", 1500),
    ("Python Programming", 3000),
    ("Digital Marketing", 2500),
    ("Advanced Excel", 1000),
    ("Business Analytics", 3200),
    ("Web Development", 4000),
    ("Graphic Design", 1800),
    ("Cloud Fundamentals", 2700),
    ("Project Management", 2400),
    ("Public Speaking", 1300),
    ("Financial Literacy", 1600),
]
first = "Aarav Priya Riya Kabir Tanvi Anaya Vikram Advik Neha Rahul Saanvi Arjun Ishita Nikhil Tara Meera Sana Deepak Sahil Aisha".split()
last = "Kumar Rao Singh Shah Jain Patel Kapoor Khan Das Roy Sharma Gupta Joseph Mehta Menon Iyer Sen Nair Gupta Bose".split()


def seed():
    initialize()
    rng = random.Random(81)
    day = today()
    with write() as db:
        if db.scalar(select(Student.id)) or db.scalar(select(Course.id)):
            raise SystemExit("Use an empty demo database.")
        db.get(Admin, 1).college = "Northfield College"
        catalog = []
        for i, (name, price) in enumerate(courses):
            c = Course(
                name=name,
                category=["Technology", "Business", "Professional"][i % 3],
                fee=price * 100,
                capacity=180 if i < 5 else 130,
                duration=f"{4 + i % 5} weeks",
                start=day + timedelta(days=21 + i),
                deadline=day + timedelta(days=14 + i),
                end=day + timedelta(days=90 + i),
                status="Active" if i < 10 else "Upcoming",
                instructor=f"{first[i]} {last[i]}",
                description=f"Practical introduction to {name} with a guided project.",
            )
            db.add(c)
            catalog.append(c)
        students = []
        for i in range(5000):
            s = Student(
                code=f"NF-{i + 1:05}",
                name=f"{rng.choice(first)} {rng.choice(last)}",
                email=f"learner{i + 1}@example.org",
                department=rng.choice(["BCA", "BBA", "B.Com", "B.Sc", "BA", "B.Tech"]),
                year=str(i % 4 + 1),
                semester=str(2 * (i % 4) + 1),
                interests=rng.choice(courses[:10])[0],
                previous=rng.choice(["", "Python Basics", "Excel", "Design workshop"]),
                consent=i % 7 != 0,
            )
            students.append(s)
            db.add(s)
        db.flush()
        registrations = []
        picks = [
            idx
            for idx, n in enumerate([135, 126, 110, 96, 90, 83, 70, 60, 45, 35])
            for _ in range(n)
        ]
        rng.shuffle(picks)
        for i, k in enumerate(picks):
            c = catalog[k]
            e = Enrollment(
                student_id=students[i].id,
                course_id=c.id,
                fee=c.fee,
                live=True,
                date_joined=day - timedelta(days=rng.randrange(165)),
            )
            registrations.append(e)
            db.add(e)
        db.flush()
        for i, e in enumerate(registrations):
            if i % 11:
                db.add(
                    Payment(
                        enrollment_id=e.id,
                        paid_on=e.date_joined,
                        method=rng.choice(["Cash", "UPI", "Card"]),
                        amount=e.fee if i % 5 else e.fee // 2,
                    )
                )
        for i, s in enumerate(students[850:1100]):
            stage = rng.choice(
                [
                    "New",
                    "Interested",
                    "Contacted",
                    "Follow-up later",
                    "No response",
                    "Not interested",
                ]
            )
            db.add(
                Enquiry(
                    student_id=s.id,
                    course_id=next(c.id for c in catalog if c.name == s.interests),
                    status=stage,
                    source=rng.choice(["Workshop", "Website", "Walk-in"]),
                    opened=day - timedelta(days=rng.randint(6, 40)),
                    follow_up=day + timedelta(days=rng.randint(-4, 14))
                    if s.consent and stage != "Not interested"
                    else None,
                )
            )


if __name__ == "__main__":
    if sys.argv[1:] != ["--demo"]:
        raise SystemExit("Pass --demo to populate a separate empty database.")
    seed()
