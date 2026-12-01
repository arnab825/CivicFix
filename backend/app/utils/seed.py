import random
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.database import Base, SessionLocal, engine
from app.models.issue import Issue, IssueCategory, IssueSeverity, IssueStatus, IssueStatusHistory
from app.models.user import Department, Profile, UserRole

CATEGORIES = [
    ("Road Damage", "road-damage", "construction"),
    ("Garbage and Waste", "garbage-and-waste", "trash-2"),
    ("Streetlight Problems", "streetlight-problems", "lightbulb"),
    ("Water Leakage", "water-leakage", "droplets"),
    ("Drainage Problems", "drainage-problems", "waves"),
    ("Public Infrastructure", "public-infrastructure", "building-2"),
    ("Sanitation", "sanitation", "sparkles"),
    ("Other", "other", "help-circle"),
]

DEPARTMENTS = [
    ("Public Works & Roads", "Road repairs, potholes, and paving", "roads@civicfix.gov.in"),
    ("Sanitation & Waste", "Garbage collection and public sanitation", "sanitation@civicfix.gov.in"),
    ("Electrical & Lighting", "Streetlights and public electrical fixtures", "lighting@civicfix.gov.in"),
    ("Water & Drainage", "Water mains, leaks, and storm drains", "water@civicfix.gov.in"),
    ("Parks & Civic Facilities", "Benches, shelters, and public buildings", "facilities@civicfix.gov.in"),
]

SAMPLE_TITLES = [
    "Deep pothole on Oak Avenue near crosswalk",
    "Overflowing waste bin at Central Market",
    "Streetlight out on 4th Street corner",
    "Water main leak flooding Elm Street sidewalk",
    "Blocked storm drain at Maple & 9th",
    "Broken park bench in Riverside Park",
    "Unsanitary public restroom near transit hub",
    "Cracked asphalt causing traffic hazard",
    "Illegal dumping behind community center",
    "Flickering lamp post outside elementary school",
]


def seed_database(db: Session) -> None:
    if db.query(IssueCategory).count() > 0:
        return

    cats = []
    for name, slug, icon in CATEGORIES:
        c = IssueCategory(name=name, slug=slug, icon=icon)
        db.add(c)
        cats.append(c)

    depts = []
    for name, desc, email in DEPARTMENTS:
        d = Department(name=name, description=desc, contact_email=email)
        db.add(d)
        depts.append(d)
    db.flush()

    citizen = Profile(
        id=uuid.UUID("11111111-1111-1111-1111-111111111111"),
        email="citizen@civicfix.demo",
        full_name="Alex Rivera (Demo Citizen)",
        role=UserRole.CITIZEN.value,
    )
    admin = Profile(
        id=uuid.UUID("22222222-2222-2222-2222-222222222222"),
        email="admin@civicfix.demo",
        full_name="Morgan Chen (Demo Admin)",
        role=UserRole.ADMINISTRATOR.value,
    )
    worker1 = Profile(
        id=uuid.UUID("33333333-3333-3333-3333-333333333333"),
        email="worker@civicfix.demo",
        full_name="Samira Patel (Demo Worker)",
        role=UserRole.FIELD_WORKER.value,
        department_id=depts[0].id,
    )
    worker2 = Profile(
        id=uuid.UUID("44444444-4444-4444-4444-444444444444"),
        email="worker2@civicfix.demo",
        full_name="Jordan Lee (Demo Worker)",
        role=UserRole.FIELD_WORKER.value,
        department_id=depts[1].id,
    )
    db.add_all([citizen, admin, worker1, worker2])
    db.flush()

    statuses = [
        IssueStatus.SUBMITTED.value,
        IssueStatus.UNDER_REVIEW.value,
        IssueStatus.VERIFIED.value,
        IssueStatus.ASSIGNED.value,
        IssueStatus.IN_PROGRESS.value,
        IssueStatus.RESOLVED.value,
        IssueStatus.CLOSED.value,
    ]
    severities = [s.value for s in IssueSeverity]
    now = datetime.now(timezone.utc)

    for idx in range(1, 41):
        st = statuses[idx % len(statuses)]
        sev = severities[idx % len(severities)]
        cat = cats[idx % len(cats)]
        dept = depts[idx % len(depts)]
        created = now - timedelta(days=random.randint(1, 60))
        issue = Issue(
            report_code=f"CF-2026-{idx:04d}",
            title=f"{SAMPLE_TITLES[idx % len(SAMPLE_TITLES)]} (#{idx})",
            description="Reported via CivicFix demo seed. Requires municipal inspection and resolution.",
            category_id=cat.id,
            severity=sev,
            status=st,
            latitude=40.7128 + random.uniform(-0.04, 0.04),
            longitude=-74.0060 + random.uniform(-0.04, 0.04),
            address=f"{100 + idx * 5} Civic Center Blvd",
            reporter_id=citizen.id,
            department_id=dept.id if st not in {IssueStatus.SUBMITTED.value} else None,
            assigned_worker_id=worker1.id if st in {IssueStatus.ASSIGNED.value, IssueStatus.IN_PROGRESS.value, IssueStatus.RESOLVED.value} else None,
            resolution_deadline=created + timedelta(days=5),
            created_at=created,
            updated_at=created + timedelta(hours=random.randint(2, 48)),
        )
        db.add(issue)
        db.flush()
        db.add(
            IssueStatusHistory(
                issue_id=issue.id,
                from_status=None,
                to_status=IssueStatus.SUBMITTED.value,
                changed_by=citizen.id,
                note="Initial report submitted.",
            )
        )
        if st != IssueStatus.SUBMITTED.value:
            db.add(
                IssueStatusHistory(
                    issue_id=issue.id,
                    from_status=IssueStatus.SUBMITTED.value,
                    to_status=st,
                    changed_by=admin.id,
                    note=f"Transitioned to {st}.",
                )
            )
    db.commit()


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        seed_database(session)
    print("Seeded CivicFix database successfully.")
