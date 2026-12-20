from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.government import DepartmentRoutingRule, Ward
from app.models.issue import IssueCategory
from app.models.user import Department, Profile, UserRole
from app.schemas.common import (
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    DepartmentCreate,
    DepartmentOut,
    DepartmentUpdate,
    PublicDepartmentOut,
)

router = APIRouter(tags=["Departments & Categories"])


_DEFAULT_DEPT_CATEGORY_HINTS: dict[str, tuple[str, ...]] = {
    "road-damage": ("road", "public works", "highway", "transport"),
    "garbage-and-waste": ("sanitation", "waste", "garbage", "solid"),
    "streetlight-problems": ("light", "electric", "power", "energy"),
    "water-leakage": ("water", "supply", "plumb"),
    "drainage-problems": ("drain", "sewer", "storm", "water"),
    "public-infrastructure": ("public", "park", "infra", "building"),
    "sanitation": ("sanitation", "hygiene", "health", "waste"),
}


@router.get("/departments/public", response_model=list[PublicDepartmentOut])
def list_public_departments(db: Session = Depends(get_db)) -> list[PublicDepartmentOut]:
    """Return privacy-safe public department directory with categories and ward coverage."""
    depts = db.query(Department).order_by(Department.name).all()
    categories = db.query(IssueCategory).filter(IssueCategory.is_active.is_(True)).all()
    cat_by_id = {c.id: c for c in categories}
    rules = (
        db.query(DepartmentRoutingRule)
        .filter(DepartmentRoutingRule.is_active.is_(True))
        .all()
    )
    wards = db.query(Ward).filter(Ward.is_active.is_(True)).all()
    ward_by_id = {w.id: w.name for w in wards}

    out: list[PublicDepartmentOut] = []
    for dept in depts:
        matched_cats: dict[str, dict[str, str]] = {}
        ward_names: set[str] = set()
        for rule in rules:
            is_primary = rule.primary_department_id == dept.id
            is_supporting = str(dept.id) in (rule.supporting_department_ids or [])
            if is_primary or is_supporting:
                cat = cat_by_id.get(rule.category_id)
                if cat is not None:
                    matched_cats[str(cat.id)] = {
                        "id": str(cat.id),
                        "name": cat.name,
                        "slug": cat.slug,
                    }
                if rule.ward_id and rule.ward_id in ward_by_id:
                    ward_names.add(ward_by_id[rule.ward_id])

        # Fallback category hints from department name/description when no explicit routing rules exist yet
        if not matched_cats:
            dept_blob = f"{dept.name} {dept.description or ''}".lower()
            for cat in categories:
                hints = _DEFAULT_DEPT_CATEGORY_HINTS.get(cat.slug, ())
                if any(h in dept_blob for h in hints):
                    matched_cats[str(cat.id)] = {
                        "id": str(cat.id),
                        "name": cat.name,
                        "slug": cat.slug,
                    }

        responsibilities = list(dept.responsibilities or [])
        if not responsibilities and dept.description:
            responsibilities = [
                seg.strip() for seg in dept.description.split(".") if seg.strip()
            ][:3]

        coverage = sorted(ward_names)
        if not coverage and wards:
            coverage = [dept.coverage_notes] if dept.coverage_notes else ["All configured municipal wards"]
        elif dept.coverage_notes and dept.coverage_notes not in coverage:
            coverage.append(dept.coverage_notes)

        out.append(
            PublicDepartmentOut(
                id=dept.id,
                name=dept.name,
                description=dept.description,
                responsibilities=responsibilities,
                supported_categories=list(matched_cats.values()),
                ward_coverage=coverage,
                coverage_notes=dept.coverage_notes,
                is_active=dept.is_active,
            )
        )
    return out


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(db: Session = Depends(get_db)) -> list[Department]:
    return db.query(Department).order_by(Department.name).all()


@router.post("/departments", response_model=DepartmentOut, status_code=status.HTTP_201_CREATED)
def create_department(
    payload: DepartmentCreate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> Department:
    dept = Department(**payload.model_dump())
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return dept


@router.patch("/departments/{dept_id}", response_model=DepartmentOut)
def update_department(
    dept_id: UUID,
    payload: DepartmentUpdate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> Department:
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if dept is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found.")
    for key, val in payload.model_dump(exclude_unset=True).items():
        setattr(dept, key, val)
    db.commit()
    db.refresh(dept)
    return dept


DEFAULT_CATEGORIES = [
    ("Road Damage", "road-damage", "construction"),
    ("Garbage and Waste", "garbage-and-waste", "trash-2"),
    ("Streetlight Problems", "streetlight-problems", "lightbulb"),
    ("Water Leakage", "water-leakage", "droplets"),
    ("Drainage Problems", "drainage-problems", "waves"),
    ("Public Infrastructure", "public-infrastructure", "building-2"),
    ("Sanitation", "sanitation", "sparkles"),
    ("Other", "other", "help-circle"),
]


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)) -> list[IssueCategory]:
    cats = db.query(IssueCategory).filter(IssueCategory.is_active.is_(True)).order_by(IssueCategory.name).all()
    if not cats:
        for name, slug, icon in DEFAULT_CATEGORIES:
            db.add(IssueCategory(name=name, slug=slug, icon=icon))
        db.commit()
        cats = db.query(IssueCategory).filter(IssueCategory.is_active.is_(True)).order_by(IssueCategory.name).all()
    return cats


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> IssueCategory:
    cat = IssueCategory(**payload.model_dump())
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@router.patch("/categories/{cat_id}", response_model=CategoryOut)
def update_category(
    cat_id: UUID,
    payload: CategoryUpdate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> IssueCategory:
    cat = db.query(IssueCategory).filter(IssueCategory.id == cat_id).first()
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    for key, val in payload.model_dump(exclude_unset=True).items():
        setattr(cat, key, val)
    db.commit()
    db.refresh(cat)
    return cat
