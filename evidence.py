import cv2
from pathlib import Path
from datetime import datetime
import threading

EVIDENCE_DIR = Path("output/evidence")
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)

_lock = threading.Lock()


def save_evidence(frame, detection_type, confidence):
    now = datetime.now()
    filename = now.strftime("%Y%m%d_%H%M%S_%f") + ".jpg"

    folder = EVIDENCE_DIR / detection_type.lower()
    folder.mkdir(parents=True, exist_ok=True)

    image_path = folder / filename

    with _lock:
        success = cv2.imwrite(str(image_path), frame)

    if not success:
        return None

    return {
        "type": detection_type,
        "confidence": round(float(confidence), 4),
        "timestamp": now.isoformat(timespec="seconds"),
        "filename": filename,
        "path": str(image_path)
    }


def get_evidence():
    records = []

    for folder in ("fire", "smoke"):
        directory = EVIDENCE_DIR / folder

        if not directory.exists():
            continue

        for image_path in sorted(
            directory.glob("*.jpg"),
            key=lambda item: item.stat().st_mtime,
            reverse=True
        ):
            records.append({
                "type": folder,
                "filename": image_path.name,
                "url": f"/evidence/{folder}/{image_path.name}",
                "timestamp": datetime.fromtimestamp(
                    image_path.stat().st_mtime
                ).isoformat(timespec="seconds")
            })

    return records