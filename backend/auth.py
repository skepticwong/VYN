import os
from typing import Optional

from fastapi import Header, HTTPException


def require_admin(x_admin_token: Optional[str] = Header(None)):
    if x_admin_token != os.getenv("VYN_ADMIN_TOKEN", "secret-admin-token"):
        raise HTTPException(status_code=403, detail="Admin token required")
