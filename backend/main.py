"""PawMatch backend (Parts A to C). Run from this folder: uvicorn main:app --reload"""
import base64
import hashlib
import json
import secrets
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal, Optional

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import store
from matching import compute_match

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR.parent / "frontend"
SAMPLE_FILE = BASE_DIR / "sample_pets.json"
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)
MAX_PHOTO_BYTES = 2 * 1024 * 1024
PHOTO_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
ApplicationStatus = Literal["submitted", "reviewing", "contact_requested", "closed"]

app = FastAPI(title="PawMatch API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["*"])


# ---- Request models: validation happens here ----

class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    role: Literal["adopter", "shelter"]


class LoginIn(BaseModel):
    email: str
    password: str


class ProfileIn(BaseModel):
    home_type: Literal["apartment", "house"]
    outdoor_access: bool
    hours_per_day: float = Field(ge=0, le=24)
    budget_level: Literal["low", "medium", "high"]
    experience: Literal["first_time", "some", "experienced"]
    preferred_species: Literal["any", "dog", "cat", "rabbit"]
    preferred_sizes: list[Literal["small", "medium", "large"]] = Field(default_factory=list)
    activity_preference: Literal["low", "medium", "high"]


class PetIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    species: Literal["dog", "cat", "rabbit"]
    breed: str = Field(min_length=1, max_length=80)
    age_years: float = Field(ge=0, le=30)
    size: Literal["small", "medium", "large"]
    activity_level: Literal["low", "medium", "high"]
    hours_needed_per_day: float = Field(ge=0, le=24)
    housing_needs: Literal["house_or_yard", "any"]
    care_cost_level: Literal["low", "medium", "high"]
    experience_needed: Literal["none", "some"]
    description: str = Field(min_length=10, max_length=500)
    temperament: str = Field(min_length=1, max_length=80)
    special_needs: str = Field(default="", max_length=300)
    status: Literal["available", "pending", "adopted"]

class PhotoIn(BaseModel):
    filename: str = Field(max_length=120)
    content_type: Literal["image/jpeg", "image/png", "image/webp"]
    data_base64: str = Field(min_length=4)


class ApplicationIn(BaseModel):
    pet_id: str = Field(max_length=64)
    message: str = Field(min_length=10, max_length=1000)


class StatusIn(BaseModel):
    status: ApplicationStatus


# ---- Helpers ----

def now():
    return datetime.now(timezone.utc).isoformat()


def public_user(user):
    return {"id": user["id"], "name": user["name"], "email": user["email"], "role": user["role"]}


def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000).hex()
    return salt, digest


def current_user(authorization):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please sign in first.")
    db = store.read()
    user_id = db["sessions"].get(authorization.removeprefix("Bearer "))
    user = next((u for u in db["users"] if u["id"] == user_id), None)
    if user is None:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    return user


def require_role(user, role):
    if user["role"] != role:
        raise HTTPException(403, f"Only {role} accounts can do this.")


def shelter_user(authorization):
    user = current_user(authorization)
    require_role(user, "shelter")
    return user


def load_sample_pets():
    return json.loads(SAMPLE_FILE.read_text(encoding="utf-8"))


def all_pets(db):
    return load_sample_pets() + db["pets"]


def public_pet(pet):
    """Hide internal fields (such as shelter_id) from public responses."""
    return {k: v for k, v in pet.items() if k != "shelter_id"}


def owned_pet(db, user, pet_id):
    """Return the pet only if this shelter owns it. Demo listings are read-only."""
    pet = next((p for p in db["pets"] if p["id"] == pet_id), None)
    if pet is None:
        if any(p["id"] == pet_id for p in load_sample_pets()):
            raise HTTPException(403, "Demo listings can't be edited.")
        raise HTTPException(404, "Pet not found")
    if pet["shelter_id"] != user["id"]:
        raise HTTPException(403, "You can only manage your own listings.")
    return pet


def sniff_image_type(data):
    """Check the file's first bytes, not just the name or browser-given type."""
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def adopter_view(a):
    return {k: a[k] for k in ("id", "pet_id", "pet_name", "message", "status", "created_at", "updated_at")}


def shelter_view(a):
    return {k: a[k] for k in ("id", "pet_id", "pet_name", "adopter_name", "adopter_email",
                              "message", "status", "created_at", "updated_at")}


# ---- Health and accounts ----

@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/auth/register")
def register(body: RegisterIn):
    email = body.email.strip().lower()
    if "@" not in email:
        raise HTTPException(422, "Please enter a valid email address.")
    salt, digest = hash_password(body.password)
    token = secrets.token_urlsafe(32)

    def add(db):
        if any(u["email"] == email for u in db["users"]):
            raise HTTPException(409, "An account with this email already exists.")
        user = {"id": str(uuid.uuid4()), "name": body.name.strip(), "email": email,
                "role": body.role, "salt": salt, "hash": digest, "created_at": now()}
        db["users"].append(user)
        db["sessions"][token] = user["id"]
        return user

    return {"token": token, "user": public_user(store.write(add))}


@app.post("/api/auth/login")
def login(body: LoginIn):
    email = body.email.strip().lower()
    token = secrets.token_urlsafe(32)

    def check(db):
        user = next((u for u in db["users"] if u["email"] == email), None)
        if user is None or not secrets.compare_digest(hash_password(body.password, user["salt"])[1], user["hash"]):
            raise HTTPException(401, "Email or password is incorrect.")
        db["sessions"][token] = user["id"]
        return user

    return {"token": token, "user": public_user(store.write(check))}


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(None)):
    token = (authorization or "").removeprefix("Bearer ")
    store.write(lambda db: db["sessions"].pop(token, None))
    return {"ok": True}


@app.get("/api/auth/me")
def me(authorization: Optional[str] = Header(None)):
    return public_user(current_user(authorization))


# ---- Adopter profile ----

@app.get("/api/profile")
def get_profile(authorization: Optional[str] = Header(None)):
    user = current_user(authorization)
    require_role(user, "adopter")
    return store.read()["profiles"].get(user["id"])


@app.put("/api/profile")
def save_profile(body: ProfileIn, authorization: Optional[str] = Header(None)):
    user = current_user(authorization)
    require_role(user, "adopter")
    data = {**body.model_dump(), "updated_at": now()}

    def save(db):
        db["profiles"][user["id"]] = data
        return data

    return store.write(save)


# ---- Pets (public) ----

@app.get("/api/pets")
def list_pets(species: Optional[str] = None, size: Optional[str] = None,
              activity_level: Optional[str] = None, status: Optional[str] = None):
    pets = [public_pet(p) for p in all_pets(store.read())]
    filters = {"species": species, "size": size, "activity_level": activity_level, "status": status}
    for key, value in filters.items():
        if value:
            pets = [p for p in pets if p.get(key) == value.lower()]
    return pets


@app.get("/api/pets/{pet_id}")
def get_pet(pet_id: str):
    pet = next((p for p in all_pets(store.read()) if p["id"] == pet_id), None)
    if pet is None:
        raise HTTPException(404, "Pet not found")
    return public_pet(pet)


@app.get("/api/pets/{pet_id}/match")
def pet_match(pet_id: str, authorization: Optional[str] = Header(None)):
    user = current_user(authorization)
    require_role(user, "adopter")
    db = store.read()
    profile = db["profiles"].get(user["id"])
    if profile is None:
        raise HTTPException(404, "Complete your profile to see your match.")
    pet = next((p for p in all_pets(db) if p["id"] == pet_id), None)
    if pet is None:
        raise HTTPException(404, "Pet not found")
    return compute_match(profile, pet)


# ---- Shelter listings ----

@app.get("/api/shelter/pets")
def shelter_pets(authorization: Optional[str] = Header(None)):
    user = shelter_user(authorization)
    return [p for p in store.read()["pets"] if p["shelter_id"] == user["id"]]


@app.post("/api/shelter/pets", status_code=201)
def create_pet(body: PetIn, authorization: Optional[str] = Header(None)):
    user = shelter_user(authorization)
    pet = {**body.model_dump(), "id": "pet-" + uuid.uuid4().hex[:8], "shelter_id": user["id"],
           "shelter_name": user["name"], "photo_url": None, "demo": False,
           "created_at": now(), "updated_at": now()}

    def add(db):
        db["pets"].append(pet)
        return pet

    return store.write(add)


@app.put("/api/shelter/pets/{pet_id}")
def update_pet(pet_id: str, body: PetIn, authorization: Optional[str] = Header(None)):
    user = shelter_user(authorization)

    def change(db):
        pet = owned_pet(db, user, pet_id)
        pet.update(body.model_dump())
        pet["updated_at"] = now()
        return pet

    return store.write(change)


@app.delete("/api/shelter/pets/{pet_id}")
def delete_pet(pet_id: str, authorization: Optional[str] = Header(None)):
    user = shelter_user(authorization)

    def remove(db):
        owned_pet(db, user, pet_id)
        db["pets"] = [p for p in db["pets"] if p["id"] != pet_id]
        return {"ok": True}

    return store.write(remove)


@app.post("/api/shelter/pets/{pet_id}/photo")
def upload_photo(pet_id: str, body: PhotoIn, authorization: Optional[str] = Header(None)):
    user = shelter_user(authorization)
    owned_pet(store.read(), user, pet_id)  # check ownership before writing any file

    try:
        data = base64.b64decode(body.data_base64, validate=True)
    except ValueError:
        raise HTTPException(400, "The photo could not be read. Please try another file.")
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "Photos must be 2 MB or smaller.")
    ext = PHOTO_TYPES[body.content_type]
    if sniff_image_type(data) != ext:
        raise HTTPException(400, "The file isn't a valid JPEG, PNG, or WebP image.")

    file_name = f"{uuid.uuid4().hex}.{ext}"
    (UPLOAD_DIR / file_name).write_bytes(data)
    url = f"/uploads/{file_name}"

    def attach(db):
        pet = owned_pet(db, user, pet_id)
        pet["photo_url"] = url
        pet["updated_at"] = now()
        return pet

    return store.write(attach)


# ---- Applications ----

@app.post("/api/applications", status_code=201)
def apply(body: ApplicationIn, authorization: Optional[str] = Header(None)):
    user = current_user(authorization)
    require_role(user, "adopter")

    def add(db):
        pet = next((p for p in db["pets"] if p["id"] == body.pet_id), None)
        if pet is None:
            if any(p["id"] == body.pet_id for p in load_sample_pets()):
                raise HTTPException(400, "Demo listings can't take applications.")
            raise HTTPException(404, "Pet not found")
        if pet["status"] != "available":
            raise HTTPException(409, "This pet isn't accepting applications right now.")
        if any(a["adopter_id"] == user["id"] and a["pet_id"] == pet["id"] and a["status"] != "closed"
               for a in db["applications"]):
            raise HTTPException(409, "You already have an open application for this pet.")
        record = {"id": uuid.uuid4().hex[:12], "pet_id": pet["id"], "pet_name": pet["name"],
                  "shelter_id": pet["shelter_id"], "adopter_id": user["id"], "adopter_name": user["name"],
                  "adopter_email": user["email"], "message": body.message.strip(), "status": "submitted",
                  "created_at": now(), "updated_at": now()}
        db["applications"].append(record)
        return record

    return adopter_view(store.write(add))


@app.get("/api/applications")
def my_applications(authorization: Optional[str] = Header(None)):
    user = current_user(authorization)
    require_role(user, "adopter")
    return [adopter_view(a) for a in store.read()["applications"] if a["adopter_id"] == user["id"]]


@app.get("/api/shelter/applications")
def shelter_applications(authorization: Optional[str] = Header(None)):
    user = shelter_user(authorization)
    return [shelter_view(a) for a in store.read()["applications"] if a["shelter_id"] == user["id"]]


@app.put("/api/shelter/applications/{app_id}/status")
def set_status(app_id: str, body: StatusIn, authorization: Optional[str] = Header(None)):
    user = shelter_user(authorization)

    def change(db):
        record = next((a for a in db["applications"] if a["id"] == app_id), None)
        if record is None:
            raise HTTPException(404, "Application not found")
        if record["shelter_id"] != user["id"]:
            raise HTTPException(403, "You can only update applications for your own pets.")
        record["status"] = body.status
        record["updated_at"] = now()
        return shelter_view(record)

    return store.write(change)


# Uploaded photos, then the frontend last so API routes take priority.
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
