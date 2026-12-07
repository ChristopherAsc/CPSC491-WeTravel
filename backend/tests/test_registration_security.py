
"""Sprint 6 regression tests for registration security and account integrity."""

import pytest
from models import User
from routes import verify_password
from sqlalchemy import select


@pytest.mark.requirement("AUTH-01")
def test_registration_stores_hashed_password(client, db):
    """Registration must store a password hash, never the plaintext password."""

    password = "SecureTestPassword123!"

    response = client.post(
        "/api/auth/register",
        json={
            "username": "sprint6_secure_user",
            "email": "sprint6_secure@example.com",
            "password": password,
        },
    )

    assert response.status_code == 201

    user = db.scalar(
        select(User).where(User.username == "sprint6_secure_user")
    )

    assert user is not None
    assert user.hashed_password != password
    assert verify_password(password, user.hashed_password)

    # The registration response must not expose password information.
    response_data = response.json()
    assert not any("password" in key.lower() for key in response_data)


@pytest.mark.requirement("AUTH-01")
def test_duplicate_username_preserves_existing_account(client, db, seeded_user):
    """A duplicate registration must not overwrite an existing account."""

    original_email = seeded_user.email
    original_password_hash = seeded_user.hashed_password

    response = client.post(
        "/api/auth/register",
        json={
            "username": seeded_user.username,
            "email": "attempted_replacement@example.com",
            "password": "ReplacementPassword123!",
        },
    )

    assert response.status_code == 409

    db.refresh(seeded_user)

    assert seeded_user.email == original_email
    assert seeded_user.hashed_password == original_password_hash

    # The rejected account must not be inserted.
    replacement = db.scalar(
        select(User).where(
            User.email == "attempted_replacement@example.com"
        )
    )

    assert replacement is None
