"""In-app notification helper."""

from sqlalchemy.orm import Session

from app.models import Notification


def notify(
    db: Session,
    user_id: int,
    type: str,
    title: str,
    body: str | None = None,
    link_path: str | None = None,
) -> None:
    db.add(
        Notification(
            user_id=user_id,
            type=type,
            title=title,
            body=body,
            link_path=link_path,
        )
    )
