from typing import Any
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.models.user import Profile, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


def decode_supabase_jwt(token: str) -> dict[str, Any]:
    """Decode and validate a Supabase-issued JWT (supports both JWKS ES256/RS256 and HS256)."""
    settings = get_settings()
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg", "HS256")
        allowed_algs = {"HS256", "ES256", "RS256"}
        if alg not in allowed_algs:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unsupported token signing algorithm.",
            )

        if alg in {"ES256", "RS256"}:
            if not settings.SUPABASE_URL:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="SUPABASE_URL is required for asymmetric JWT verification.",
                )
            jwks_url = f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/.well-known/jwks.json"
            jwk_client = jwt.PyJWKClient(jwks_url)
            signing_key = jwk_client.get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
            )

        if not settings.SUPABASE_JWT_SECRET or settings.SUPABASE_JWT_SECRET == "your-supabase-jwt-secret":
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="SUPABASE_JWT_SECRET is not configured on the server.",
            )
        return jwt.decode(
            token,
            settings.SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            audience="authenticated",
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc


def get_authenticated_profile(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Profile:
    """Validate the Bearer token and return the corresponding user Profile (even if inactive)."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )

    payload = decode_supabase_jwt(credentials.credentials)
    sub = payload.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject claim.",
        )

    try:
        user_id = UUID(sub)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user ID in token.",
        ) from exc

    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if profile is None:
        # Auto-provision profile on first authenticated API call
        email = payload.get("email", f"{user_id}@civicfix.local")
        user_meta = payload.get("user_metadata") or {}
        full_name = user_meta.get("full_name") or user_meta.get("name") or email.split("@")[0]
        avatar_url = user_meta.get("avatar_url")
        requested_role = user_meta.get("requested_role")
        is_worker_signup = requested_role == UserRole.FIELD_WORKER.value
        safe_role = (
            UserRole.FIELD_WORKER.value
            if is_worker_signup
            else UserRole.CITIZEN.value
        )
        profile = Profile(
            id=user_id,
            email=email,
            full_name=full_name,
            role=safe_role,
            avatar_url=avatar_url,
            is_active=not is_worker_signup,
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)

    return profile


def get_current_user(
    profile: Profile = Depends(get_authenticated_profile),
) -> Profile:
    """Return the authenticated active user Profile, raising 403 if inactive."""
    if not profile.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is pending approval or deactivated.",
        )
    return profile


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Profile | None:
    """Return the authenticated active user if a valid token is provided, otherwise None."""
    if credentials is None or not credentials.credentials:
        return None
    try:
        profile = get_authenticated_profile(credentials=credentials, db=db)
        return get_current_user(profile=profile)
    except HTTPException:
        return None


def require_roles(*allowed_roles: UserRole | str):
    """Dependency factory enforcing role-based access control."""
    allowed = {r.value if isinstance(r, UserRole) else r for r in allowed_roles}

    def _role_checker(current_user: Profile = Depends(get_current_user)) -> Profile:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )
        return current_user

    return _role_checker


def resolve_user_organization_id(user: Profile, db: Session) -> UUID | None:
    """
    Resolve the user's active Organization ID without duplicating user accounts.
    Checks OrganizationMember first, then Profile.organization_id.
    """
    from app.models.government import Organization, OrganizationMember

    member = (
        db.query(OrganizationMember)
        .filter(OrganizationMember.user_id == user.id, OrganizationMember.is_active.is_(True))
        .first()
    )
    if member:
        return member.organization_id
    if user.organization_id:
        return user.organization_id
    default_org = db.query(Organization).filter(Organization.is_active.is_(True)).first()
    return default_org.id if default_org else None
