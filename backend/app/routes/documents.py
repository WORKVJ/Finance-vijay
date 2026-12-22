"""Uploaded documents. The files are kept in the database and only served to a logged-in user."""

import os
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, File, Form, HTTPException, Query, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..database import DB_PATH, ON_VERCEL
from ..models import Document, DocumentFile, Recurring
from ..schemas import DocumentOut, DocumentUpdate
from .common import DB, ensure_account, get_or_404

# Versions before 1.2 kept files on disk here. They are copied into the database once.
LEGACY_DIR = DB_PATH.parent / "documents" if DB_PATH else None
# Vercel refuses request bodies over 4.5 MB.
MAX_UPLOAD_MB = float(os.environ.get("MAX_UPLOAD_MB") or (4 if ON_VERCEL else 15))
MAX_BYTES = int(MAX_UPLOAD_MB * 1024 * 1024)
CHUNK = 1024 * 1024

# Extension -> (content type, accepted leading bytes). The type comes from this
# table, never from the browser, and the first bytes must match it.
ALLOWED = {
    ".pdf": ("application/pdf", [b"%PDF"]),
    ".jpg": ("image/jpeg", [b"\xff\xd8\xff"]),
    ".jpeg": ("image/jpeg", [b"\xff\xd8\xff"]),
    ".png": ("image/png", [b"\x89PNG"]),
    ".webp": ("image/webp", [b"RIFF"]),
    ".heic": ("image/heic", [None]),
    ".heif": ("image/heif", [None]),
    ".doc": ("application/msword", [b"\xd0\xcf\x11\xe0"]),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", [b"PK"]),
    ".xls": ("application/vnd.ms-excel", [b"\xd0\xcf\x11\xe0"]),
    ".xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", [b"PK"]),
}
SHOWN_IN_BROWSER = {"application/pdf", "image/jpeg", "image/png", "image/webp"}

router = APIRouter(prefix="/api/documents", tags=["documents"])


def _check_links(db, meta: DocumentUpdate) -> None:
    ensure_account(db, meta.account_id)
    if meta.recurring_id is not None and db.get(Recurring, meta.recurring_id) is None:
        raise HTTPException(status_code=400, detail="That payment does not exist.")


def _looks_right(head: bytes, signatures) -> bool:
    if signatures == [None]:
        return len(head) >= 12 and head[4:8] == b"ftyp"  # HEIC/HEIF container
    return any(head.startswith(sig) for sig in signatures)


@router.get("", response_model=list[DocumentOut])
def list_documents(db: DB):
    return db.scalars(select(Document).order_by(Document.uploaded_at.desc())).all()


@router.post("", response_model=DocumentOut, status_code=201)
def upload_document(
    db: DB,
    file: Annotated[UploadFile, File()],
    title: Annotated[str, Form()] = "",
    category: Annotated[str, Form()] = "other",
    expires_on: Annotated[str, Form()] = "",
    account_id: Annotated[str, Form()] = "",
    recurring_id: Annotated[str, Form()] = "",
    note: Annotated[str, Form()] = "",
):
    original = Path(file.filename or "file").name[:200]
    extension = Path(original).suffix.lower()
    if extension not in ALLOWED:
        raise HTTPException(status_code=400, detail="Upload a PDF, photo (JPG, PNG, WEBP, HEIC), Word or Excel file.")
    content_type, signatures = ALLOWED[extension]

    try:
        meta = DocumentUpdate(
            title=title or Path(original).stem,
            category=category,
            expires_on=expires_on or None,
            account_id=account_id or None,
            recurring_id=recurring_id or None,
            note=note or None,
        )
    except ValidationError as e:
        raise RequestValidationError(e.errors()) from e
    _check_links(db, meta)

    data = bytearray()
    while chunk := file.file.read(CHUNK):
        if not data and not _looks_right(chunk[:16], signatures):
            raise HTTPException(status_code=400, detail=f"This doesn't look like a real {extension[1:].upper()} file.")
        data += chunk
        if len(data) > MAX_BYTES:
            raise HTTPException(status_code=413, detail=f"File is too big. The limit is {MAX_UPLOAD_MB:g} MB.")
    if not data:
        raise HTTPException(status_code=400, detail="The file is empty.")

    doc = Document(
        **meta.model_dump(),
        original_name=original,
        stored_name=secrets.token_hex(16) + extension,
        content_type=content_type,
        size=len(data),
        uploaded_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(doc)
    db.flush()
    db.add(DocumentFile(document_id=doc.id, data=bytes(data)))
    db.commit()
    db.refresh(doc)
    return doc


@router.put("/{item_id}", response_model=DocumentOut)
def update_document(item_id: int, data: DocumentUpdate, db: DB):
    doc = get_or_404(db, Document, item_id)
    _check_links(db, data)
    for key, value in data.model_dump().items():
        setattr(doc, key, value)
    db.commit()
    db.refresh(doc)
    return doc


@router.delete("/{item_id}", status_code=204)
def delete_document(item_id: int, db: DB):
    doc = get_or_404(db, Document, item_id)
    stored_name = doc.stored_name
    db.execute(delete(DocumentFile).where(DocumentFile.document_id == item_id))
    db.delete(doc)
    db.commit()
    if LEGACY_DIR:
        (LEGACY_DIR / stored_name).unlink(missing_ok=True)
    return Response(status_code=204)


@router.get("/{item_id}/file")
def document_file(item_id: int, db: DB, download: Annotated[bool, Query()] = False):
    doc = get_or_404(db, Document, item_id)
    stored = db.get(DocumentFile, item_id)
    if stored is None:
        raise HTTPException(status_code=404, detail="The file is missing from the server.")
    show = doc.content_type in SHOWN_IN_BROWSER and not download
    name = quote(doc.original_name)
    filename = f"filename*=utf-8''{name}" if name != doc.original_name else f'filename="{doc.original_name}"'
    return Response(
        content=stored.data,
        media_type=doc.content_type,
        headers={
            "Content-Disposition": f"{'inline' if show else 'attachment'}; {filename}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


def import_legacy_files(db: Session) -> int:
    """Copy files saved on disk by older versions into the database. Runs at start-up."""
    if not LEGACY_DIR or not LEGACY_DIR.is_dir():
        return 0
    have = set(db.scalars(select(DocumentFile.document_id)))
    copied = 0
    for doc in db.scalars(select(Document)):
        path = LEGACY_DIR / doc.stored_name
        if doc.id not in have and path.is_file():
            db.add(DocumentFile(document_id=doc.id, data=path.read_bytes()))
            copied += 1
    db.commit()
    return copied
