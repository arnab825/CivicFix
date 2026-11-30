from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.issue import IssueCategory
from app.models.user import Department, Profile, UserRole
from app.schemas.common import (
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    DepartmentCreate,
    DepartmentOut,
    DepartmentUpdate,
)

router = APIRouter(tags=["Departments & Categories"])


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
