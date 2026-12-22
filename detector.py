import cv2
from ultralytics import YOLO
from pathlib import Path

MODEL_PATH = Path("trained_model/best.pt")

_model = None


def load_model():
    global _model

    if _model is None:
        if not MODEL_PATH.exists():
            raise FileNotFoundError(f"Trained model not found: {MODEL_PATH}")

        _model = YOLO(str(MODEL_PATH))
        print("YOLOv8 model loaded:", _model.names)

    return _model


def detect_frame(frame, confidence=0.30):
    model = load_model()

    results = model.predict(
        source=frame,
        conf=confidence,
        verbose=False
    )

    result = results[0]
    annotated_frame = result.plot()

    detections = []

    for box in result.boxes:
        class_id = int(box.cls[0])
        class_name = str(model.names[class_id]).lower()
        score = float(box.conf[0])

        if class_name in ("fire", "smoke"):
            detections.append({
                "class": class_name,
                "confidence": score
            })

    return annotated_frame, detections