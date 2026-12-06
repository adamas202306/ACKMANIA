"""ACKMANIA Asset Selectors 
   (Profile dual-out, Pose, Scene & Light + Effect) + 
   JSON Editor & Image Upload."""
import json
import os
import tempfile
from pathlib import Path
from aiohttp import web
from server import PromptServer

BASE = Path(__file__).resolve().parent
REF_DIR = BASE / "Ref"

FILES = {
    "single": "single-asset.json",
    "couple": "couple-asset.json",
    "scenes": "Profile-Scenes.json",
    "lc": "Profile-LC.json",
    "effect": "Profile-Effect.json",
}

ALLOWED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}


def _norm_sex(val, default=3):
    try:
        n = int(val)
        return n if n in (1, 2, 3) else default
    except (TypeError, ValueError):
        return default


def _load_json(filename):
    path = BASE / filename
    if not path.is_file():
        return []
    raw = json.loads(path.read_text(encoding="utf-8-sig"))
    return raw if isinstance(raw, list) else []


def _save_json_atomic(filename, rows):
    if not isinstance(rows, list):
        raise ValueError("JSON root must be a list")
    target = BASE / filename
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".ack_", suffix=".tmp", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, target)
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


def _norm_img(val):
    if isinstance(val, str):
        s = val.strip()
        return s if s else None
    return None


def _norm_desc(row):
    d = row.get("Desc") if "Desc" in row else row.get("DESC", "")
    return d.strip() if isinstance(d, str) else ""


def _is_emotion(item):
    uid = str(item.get("id", ""))
    cat = str(item.get("cat", "")).strip().lower()
    return uid.startswith("SAem_") or cat == "emotion"


def _profile_order_rank(item):
    uid = str(item.get("id", ""))
    cat = str(item.get("cat", "")).strip().lower()
    if uid.startswith("SAbo_") or cat == "body":
        return 0
    if uid.startswith("SAha_") or cat == "hair":
        return 1
    if uid.startswith("SAWo_"):
        return 2
    return 3


def _scene_light_order_rank(item):
    group = str(item.get("group", "")).strip().lower()
    cat = str(item.get("cat", "")).strip().lower()
    if group == "effect":
        return 6
    if group == "scene" or cat == "background":
        return 0
    if cat == "weather":
        return 1
    if cat == "light":
        return 2
    if cat == "photo":
        return 3
    if cat == "camera fx":
        return 4
    return 5


def load_catalog(kind):
    items = []
    if kind == "profile":
        for i, r in enumerate(_load_json(FILES["single"])):
            if not isinstance(r, dict):
                continue
            uid = str(r.get("IDX") or f"single_{i}")
            items.append({
                "id": uid,
                "sex": _norm_sex(r.get("SEX"), 3),
                "cat": str(r.get("CAT") or "Other").strip(),
                "kor": str(r.get("KOR") or r.get("ENG") or uid).strip(),
                "eng": str(r.get("ENG") or r.get("KOR") or uid).strip(),
                "desc": _norm_desc(r),
                "img": _norm_img(r.get("IMG")),
            })
    elif kind == "pose":
        for i, r in enumerate(_load_json(FILES["couple"])):
            if not isinstance(r, dict):
                continue
            uid = str(r.get("IDX") or f"couple_{i}")
            items.append({
                "id": uid,
                "sex": _norm_sex(r.get("SEX"), 3),
                "cat": str(r.get("CAT") or "Other").strip(),
                "kor": str(r.get("KOR") or r.get("ENG") or uid).strip(),
                "eng": str(r.get("ENG") or r.get("KOR") or uid).strip(),
                "desc": _norm_desc(r),
                "img": _norm_img(r.get("IMG")),
            })
    elif kind == "scene_light":
        for group_key, fname in (
            ("Scene", FILES["scenes"]),
            ("Light & Color", FILES["lc"]),
            ("Effect", FILES["effect"]),
        ):
            for i, r in enumerate(_load_json(fname)):
                if not isinstance(r, dict):
                    continue
                sub = str(r.get("SUB") or r.get("CAT") or "Other").strip()
                kor = str(r.get("KOR") or r.get("ENG") or f"{group_key}_{i}").strip()
                eng = str(r.get("ENG") or r.get("KOR") or f"{group_key}_{i}").strip()
                uid = str(r.get("IDX") or f"{group_key}:{sub}:{i}:{kor}")
                items.append({
                    "id": uid,
                    "group": group_key,
                    "cat": sub,
                    "kor": kor,
                    "eng": eng,
                    "desc": _norm_desc(r),
                    "img": _norm_img(r.get("IMG")),
                })
    return items


def _parse_selected(state_json):
    try:
        state = json.loads(state_json) if isinstance(state_json, str) and state_json.strip() else {}
    except ValueError:
        return []
    if not isinstance(state, dict):
        return []
    selected = state.get("selected", [])
    return selected if isinstance(selected, list) else []


def compose_profile_outputs(enable, state_json):
    if not enable:
        return "", ""
    selected = _parse_selected(state_json)
    if not selected:
        return "", ""
    catalog = {item["id"]: item for item in load_catalog("profile")}
    profile_matched = []
    emotion_matched = []
    for idx, entry in enumerate(selected):
        if not isinstance(entry, dict):
            continue
        item = catalog.get(entry.get("id"))
        if not item or not item["desc"]:
            continue
        if _is_emotion(item):
            emotion_matched.append((idx, item))
        else:
            profile_matched.append((idx, item))
    profile_matched.sort(key=lambda t: (_profile_order_rank(t[1]), t[0]))
    profile_out = " ".join(item["desc"].strip() for _, item in profile_matched if item["desc"].strip())
    emotion_out = " ".join(item["desc"].strip() for _, item in emotion_matched if item["desc"].strip())
    return profile_out, emotion_out


def compose_output(kind, enable, state_json):
    if not enable:
        return ""
    selected = _parse_selected(state_json)
    if not selected:
        return ""
    catalog = {item["id"]: item for item in load_catalog(kind)}
    matched = []
    for idx, entry in enumerate(selected):
        if not isinstance(entry, dict):
            continue
        item = catalog.get(entry.get("id"))
        if item and item["desc"]:
            matched.append((idx, entry, item))
    if kind == "scene_light":
        # Fixed order: Scene -> Weather -> Light -> Photo -> Camera Fx -> Others -> Effect (last)
        matched.sort(key=lambda t: (_scene_light_order_rank(t[2]), t[0]))
    parts = [item["desc"].strip() for _, _, item in matched if item["desc"].strip()]
    return " ".join(parts)


def _safe_ref_path(rel_path):
    if not isinstance(rel_path, str) or not rel_path.strip():
        return None
    candidate = (REF_DIR / rel_path.strip()).resolve()
    ref_root = REF_DIR.resolve()
    try:
        candidate.relative_to(ref_root)
    except ValueError:
        return None
    return candidate if candidate.is_file() else None


def save_uploaded_image_bytes(original_filename, data_bytes):
    if not isinstance(original_filename, str) or not original_filename.strip():
        raise ValueError("Filename is required.")
    clean_name = Path(original_filename.replace("\\", "/")).name.strip()
    if not clean_name or clean_name in (".", "..") or "/" in clean_name or "\\" in clean_name:
        raise ValueError("Invalid filename.")
    if Path(clean_name).suffix.lower() not in ALLOWED_IMAGE_EXTS:
        raise ValueError("Unsupported image format.")
    REF_DIR.mkdir(parents=True, exist_ok=True)
    target = (REF_DIR / clean_name).resolve()
    target.relative_to(REF_DIR.resolve())
    target.write_bytes(data_bytes)
    return clean_name


routes = PromptServer.instance.routes


@routes.get("/ackmania/assets/catalog/{kind}")
async def get_catalog(request):
    kind = request.match_info.get("kind", "")
    if kind not in ("profile", "pose", "scene_light"):
        return web.json_response({"error": "Unknown catalog kind"}, status=404)
    return web.json_response({"items": load_catalog(kind)}, headers={"Cache-Control": "no-store"})


@routes.get("/ackmania/assets/raw/{dataset}")
async def get_raw_dataset(request):
    dataset = request.match_info.get("dataset", "")
    if dataset not in FILES:
        return web.json_response({"error": "Unknown dataset"}, status=404)
    return web.json_response({"dataset": dataset, "filename": FILES[dataset], "rows": _load_json(FILES[dataset])}, headers={"Cache-Control": "no-store"})


@routes.post("/ackmania/assets/save/{dataset}")
async def save_raw_dataset(request):
    dataset = request.match_info.get("dataset", "")
    if dataset not in FILES:
        return web.json_response({"error": "Unknown dataset"}, status=404)
    try:
        payload = await request.json()
        rows = payload.get("rows") if isinstance(payload, dict) else None
        if not isinstance(rows, list) or any(not isinstance(r, dict) for r in rows):
            return web.json_response({"error": "rows must be a list of objects"}, status=400)
        _save_json_atomic(FILES[dataset], rows)
        return web.json_response({"ok": True, "count": len(rows)}, headers={"Cache-Control": "no-store"})
    except Exception as exc:
        return web.json_response({"error": str(exc)}, status=400)


@routes.post("/ackmania/assets/upload_image")
async def upload_image(request):
    try:
        reader = await request.multipart()
        field = await reader.next()
        while field is not None and field.name != "file":
            field = await reader.next()
        if field is None:
            return web.json_response({"error": "Missing file field"}, status=400)
        filename = field.filename or ""
        buf = bytearray()
        while True:
            chunk = await field.read_chunk(65536)
            if not chunk:
                break
            buf.extend(chunk)
            if len(buf) > 20 * 1024 * 1024:
                return web.json_response({"error": "Image file too large (max 20MB)"}, status=400)
        saved_name = save_uploaded_image_bytes(filename, bytes(buf))
        return web.json_response({"ok": True, "filename": saved_name}, headers={"Cache-Control": "no-store"})
    except Exception as exc:
        return web.json_response({"error": str(exc)}, status=400)


@routes.get("/ackmania/assets/image")
async def get_image(request):
    rel = request.query.get("path", "")
    target = _safe_ref_path(rel)
    if target is None:
        return web.Response(status=404)
    return web.FileResponse(target)


class _BaseAssetSelector:
    KIND = ""
    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("out",)
    FUNCTION = "run"
    CATEGORY = "ACKMANIA"

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "enable": ("BOOLEAN", {"default": True}),
                "state": ("STRING", {"default": "{}", "multiline": False}),
            }
        }

    def run(self, enable, state):
        return (compose_output(self.KIND, enable, state),)


class AckmanProfileAssetSelector(_BaseAssetSelector):
    KIND = "profile"
    RETURN_TYPES = ("STRING", "STRING")
    RETURN_NAMES = ("profile out", "emotion out")

    def run(self, enable, state):
        return compose_profile_outputs(enable, state)


class AckmanPoseAssetSelector(_BaseAssetSelector):
    KIND = "pose"


class AckmanSceneLightSelector(_BaseAssetSelector):
    KIND = "scene_light"


NODE_CLASS_MAPPINGS = {
    "ACKMANProfileAssetSelector": AckmanProfileAssetSelector,
    "ACKMANPoseAssetSelector": AckmanPoseAssetSelector,
    "ACKMANSceneLightSelector": AckmanSceneLightSelector,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "ACKMANProfileAssetSelector": "ACKMAN Profile Asset Selector",
    "ACKMANPoseAssetSelector": "ACKMAN Pose Asset Selector",
    "ACKMANSceneLightSelector": "ACKMAN Scene & Light Selector",
}
