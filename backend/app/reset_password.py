"""Set a new password from the command line, for when it is forgotten.

    cd backend
    .venv\\Scripts\\python -m app.reset_password vijay NEW_PASSWORD

Logs out every device.
"""

import sys

from sqlalchemy import delete, select

from .auth import hash_password
from .database import SessionLocal
from .migrate import upgrade_schema
from .models import LoginSession, Setting, User


def main() -> None:
    if len(sys.argv) != 3 or len(sys.argv[2]) < 6:
        print("Usage: python -m app.reset_password USERNAME NEW_PASSWORD  (6+ characters)")
        sys.exit(1)
    username, password = sys.argv[1].strip().lower(), sys.argv[2]
    upgrade_schema()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == username))
        if user is None:
            print(f"No user called {username!r}.")
            sys.exit(1)
        user.password_hash = hash_password(password)
        if (flag := db.get(Setting, "password_is_default")) is not None:
            db.delete(flag)
        db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
        db.commit()
    print(f"Password changed for {username}. Log in again on every device.")


if __name__ == "__main__":
    main()
