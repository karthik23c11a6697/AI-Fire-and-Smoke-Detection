
import cv2
import time
import threading

from collections import deque
from pathlib import Path
from datetime import datetime

from flask import (
    Flask,
    render_template,
    Response,
    jsonify,
    request,
    send_from_directory
)

from src.detector import detect_frame
from src.alarm import play_alarm, stop_alarm
from src.evidence import save_evidence, get_evidence
from src.sms import send_sms


# =========================================================
# FLASK APPLICATION
# =========================================================

app = Flask(__name__)

PROJECT_DIR = Path(__file__).resolve().parent
MODEL_PATH = PROJECT_DIR / "trained_model" / "best.pt"

DEFAULT_CONFIDENCE = 0.30
REQUIRED_FRAMES = 3
EVIDENCE_COOLDOWN = 5
SMS_COOLDOWN = 60


# =========================================================
# SHARED APPLICATION STATE
# =========================================================

lock = threading.RLock()

camera = None
camera_connected = False
monitoring = False

camera_name = "Primary camera"
camera_source = "Not connected"

latest_frame = None
latest_jpeg = None

latest_detection = {
    "class": "None",
    "confidence": 0,
    "count": 0
}

events = deque(maxlen=200)

stats = {
    "total": 0,
    "fire": 0,
    "smoke": 0,
    "evidence": 0
}

confidence_threshold = DEFAULT_CONFIDENCE

alarm_enabled = True
sms_enabled = False

consecutive_detections = 0
last_evidence_time = 0

worker_thread = None
worker_stop = threading.Event()

start_time = time.time()


# =========================================================
# CAMERA FUNCTIONS
# =========================================================

def make_camera_source(source, url):

    if source == "usb":
        try:
            return int(url) if url else 0
        except ValueError:
            return 0

    return url.strip()


def connect_camera(source, url, name):

    global camera
    global camera_connected
    global camera_source
    global camera_name
    global latest_frame
    global latest_jpeg

    source_value = make_camera_source(source, url)

    if not source_value and source != "usb":
        raise ValueError("Camera URL is required.")

    new_camera = cv2.VideoCapture(source_value)

    if not new_camera.isOpened():
        new_camera.release()
        raise RuntimeError(
            "Could not open camera. Check URL and network connection."
        )

    new_camera.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    new_camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

    with lock:

        if camera is not None:
            camera.release()

        camera = new_camera
        camera_connected = True

        camera_source = source
        camera_name = name or "Primary camera"

        latest_frame = None
        latest_jpeg = None

    return True


def disconnect_camera():

    global camera
    global camera_connected
    global latest_frame
    global latest_jpeg

    stop_monitoring()

    with lock:

        if camera is not None:
            camera.release()

        camera = None
        camera_connected = False

        latest_frame = None
        latest_jpeg = None


# =========================================================
# SMS HELPER
# =========================================================

def sms_worker(detection_type, confidence):

    try:

        result = send_sms(
            detection_type,
            confidence
        )

        if result:
            print("TextBee: SMS request completed successfully.")
        else:
            print("TextBee: SMS request failed. Check configuration.")

    except Exception as error:

        print("TextBee SMS error:", error)


# =========================================================
# DETECTION AND MONITORING
# =========================================================

def monitoring_worker():

    global latest_frame
    global latest_jpeg
    global consecutive_detections
    global last_evidence_time

    last_sms_time = 0
    alert_active = False

    while not worker_stop.is_set():

        with lock:

            active = monitoring
            cap = camera
            threshold = confidence_threshold

        if not active or cap is None:

            time.sleep(0.1)
            continue

        success, frame = cap.read()

        if not success:

            time.sleep(0.1)
            continue

        try:

            annotated, detections = detect_frame(
                frame,
                confidence=threshold
            )

            detected = bool(detections)

            if detected:
                consecutive_detections += 1
            else:
                consecutive_detections = 0

            # -------------------------------------------------
            # CONFIRMED DETECTION
            # -------------------------------------------------

            if consecutive_detections >= REQUIRED_FRAMES:

                detection = max(
                    detections,
                    key=lambda item: item["confidence"]
                )

                detection_type = detection["class"]
                score = detection["confidence"]

                # Register a new incident only once.
                new_incident = not alert_active

                if new_incident:

                    alert_active = True

                    with lock:

                        latest_detection.update({
                            "class": detection_type,
                            "confidence": score,
                            "count": len(detections)
                        })

                        stats["total"] += 1

                        if detection_type == "fire":
                            stats["fire"] += 1

                        elif detection_type == "smoke":
                            stats["smoke"] += 1

                        events.appendleft({
                            "id": len(events) + 1,
                            "type": detection_type,
                            "confidence": score,
                            "timestamp": datetime.now().isoformat(
                                timespec="seconds"
                            ),
                            "camera": camera_name,
                            "status": "Detected"
                        })

                    print(
                        f"CONFIRMED ALERT: {detection_type.upper()} "
                        f"({score * 100:.1f}%)"
                    )

                else:

                    with lock:

                        latest_detection.update({
                            "class": detection_type,
                            "confidence": score,
                            "count": len(detections)
                        })

                # -------------------------------------------------
                # AUDIO ALARM
                # -------------------------------------------------

                if alarm_enabled:
                    play_alarm()
                else:
                    stop_alarm()

                # -------------------------------------------------
                # TEXTBEE SMS NOTIFICATION
                # -------------------------------------------------

                now = time.time()

                if (
                    new_incident
                    and sms_enabled
                    and now - last_sms_time >= SMS_COOLDOWN
                ):

                    threading.Thread(
                        target=sms_worker,
                        args=(detection_type, score),
                        daemon=True
                    ).start()

                    last_sms_time = now

                    print("TextBee SMS alert started.")

                # -------------------------------------------------
                # EVIDENCE RECORDING
                # -------------------------------------------------

                if now - last_evidence_time >= EVIDENCE_COOLDOWN:

                    saved = save_evidence(
                        annotated,
                        detection_type,
                        score
                    )

                    if saved:

                        with lock:
                            stats["evidence"] += 1

                    last_evidence_time = now

                # -------------------------------------------------
                # DISPLAY ALERT
                # -------------------------------------------------

                cv2.putText(
                    annotated,
                    f"{detection_type.upper()} ALERT",
                    (20, 45),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    1,
                    (0, 0, 255),
                    3
                )

            # -------------------------------------------------
            # NO CONFIRMED DETECTION
            # -------------------------------------------------

            else:

                stop_alarm()

                alert_active = False

                with lock:

                    latest_detection.update({
                        "class": "None",
                        "confidence": 0,
                        "count": 0
                    })

                cv2.putText(
                    annotated,
                    "MONITORING ACTIVE",
                    (20, 45),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.8,
                    (0, 255, 0),
                    2
                )

            # -------------------------------------------------
            # UPDATE LIVE VIDEO
            # -------------------------------------------------

            with lock:

                latest_frame = annotated.copy()

                encoded, buffer = cv2.imencode(
                    ".jpg",
                    annotated,
                    [cv2.IMWRITE_JPEG_QUALITY, 85]
                )

                if encoded:
                    latest_jpeg = buffer.tobytes()

        except Exception as error:

            print("Detection processing error:", error)
            time.sleep(0.2)


# =========================================================
# MONITORING CONTROLS
# =========================================================

def consecutive_reset():

    global consecutive_detections

    consecutive_detections = 0


def start_monitoring():

    global monitoring
    global worker_thread

    with lock:

        if not camera_connected or camera is None:
            raise RuntimeError(
                "Connect a camera before monitoring."
            )

        if monitoring:
            return

        monitoring = True

        consecutive_reset()

    worker_stop.clear()

    if worker_thread is None or not worker_thread.is_alive():

        worker_thread = threading.Thread(
            target=monitoring_worker,
            daemon=True
        )

        worker_thread.start()


def stop_monitoring():

    global monitoring

    with lock:
        monitoring = False

    stop_alarm()
    consecutive_reset()


# =========================================================
# LIVE VIDEO STREAM
# =========================================================

def generate_video():

    while True:

        with lock:

            frame = latest_jpeg
            active = monitoring

        if not active:

            time.sleep(0.1)
            continue

        if frame is None:

            time.sleep(0.05)
            continue

        yield (
            b"--frame\r\n"
            b"Content-Type: image/jpeg\r\n\r\n"
            + frame
            + b"\r\n"
        )

        time.sleep(0.03)


# =========================================================
# DASHBOARD
# =========================================================

@app.route("/")
def dashboard():

    return render_template("dashboard.html")


# =========================================================
# CAMERA API
# =========================================================

@app.route("/api/camera/connect", methods=["POST"])
def camera_connect_api():

    data = request.get_json(silent=True) or {}

    source = data.get("source", "usb")
    url = data.get("url", "")
    name = data.get("name", "Primary camera")

    try:

        connect_camera(source, url, name)

        return jsonify({
            "success": True,
            "message": "Camera connected successfully."
        })

    except Exception as error:

        return jsonify({
            "success": False,
            "error": str(error)
        }), 400


@app.route("/api/camera/disconnect", methods=["POST"])
def camera_disconnect_api():

    disconnect_camera()

    return jsonify({
        "success": True,
        "message": "Camera disconnected."
    })


# =========================================================
# MONITORING API
# =========================================================

@app.route("/api/monitor/start", methods=["POST"])
def monitor_start_api():

    global confidence_threshold
    global alarm_enabled

    data = request.get_json(silent=True) or {}

    try:

        if "confidence" in data:

            confidence_threshold = max(
                0.05,
                min(0.95, float(data["confidence"]))
            )

        if "alarm_enabled" in data:
            alarm_enabled = bool(data["alarm_enabled"])

        start_monitoring()

        return jsonify({
            "success": True,
            "message": "YOLOv8 monitoring started."
        })

    except Exception as error:

        return jsonify({
            "success": False,
            "error": str(error)
        }), 400


@app.route("/api/monitor/stop", methods=["POST"])
def monitor_stop_api():

    stop_monitoring()

    return jsonify({
        "success": True,
        "message": "Monitoring stopped."
    })


# =========================================================
# LIVE VIDEO FEED
# =========================================================

@app.route("/video_feed")
def video_feed():

    return Response(
        generate_video(),
        mimetype="multipart/x-mixed-replace; boundary=frame"
    )


# =========================================================
# STATUS API
# =========================================================

@app.route("/api/status")
def api_status():

    with lock:

        status = {

            "camera_connected": camera_connected,
            "monitoring": monitoring,

            "camera_message": (
                "Camera connected"
                if camera_connected
                else "No camera connected"
            ),

            "camera_name": camera_name,
            "camera_source": camera_source,

            "stats": dict(stats),

            "latest_detection": dict(latest_detection),

            "uptime": int(time.time() - start_time),

            "sms_enabled": sms_enabled,

            "components": {

                "camera": camera_connected,
                "model": MODEL_PATH.exists(),
                "alarm": True,
                "evidence": True,

                # Indicates the SMS alert setting is enabled.
                # It does not confirm delivery to a phone.
                "sms": sms_enabled
            }
        }

    return jsonify(status)


# =========================================================
# EVENTS API
# =========================================================

@app.route("/api/events")
def api_events():

    with lock:

        return jsonify({
            "events": list(events)
        })


# =========================================================
# EVIDENCE API
# =========================================================

@app.route("/api/evidence")
def api_evidence():

    return jsonify({
        "evidence": get_evidence()
    })


@app.route("/evidence/<category>/<filename>")
def evidence_file(category, filename):

    if category not in ("fire", "smoke"):

        return jsonify({
            "error": "Invalid evidence category"
        }), 400

    folder = PROJECT_DIR / "output" / "evidence" / category

    return send_from_directory(folder, filename)


# =========================================================
# SETTINGS API
# =========================================================

@app.route("/api/settings", methods=["POST"])
def api_settings():

    global confidence_threshold
    global alarm_enabled
    global sms_enabled

    data = request.get_json(silent=True) or {}

    try:

        with lock:

            if "confidence" in data:

                confidence_threshold = max(
                    0.05,
                    min(0.95, float(data["confidence"]))
                )

            if "alarm_enabled" in data:

                alarm_enabled = bool(
                    data["alarm_enabled"]
                )

            if "sms_enabled" in data:

                sms_enabled = bool(
                    data["sms_enabled"]
                )

        return jsonify({
            "success": True,
            "message": "Settings updated.",
            "sms_enabled": sms_enabled,
            "alarm_enabled": alarm_enabled,
            "confidence": confidence_threshold
        })

    except Exception as error:

        return jsonify({
            "success": False,
            "error": str(error)
        }), 400


# =========================================================
# APPLICATION START
# =========================================================

if __name__ == "__main__":

    print("---------------------------------------")
    print("       EMBERWATCH FIRE MONITORING")
    print("---------------------------------------")

    print("Model:", MODEL_PATH)
    print("Model available:", MODEL_PATH.exists())

    print("SMS module: Loaded")
    print("SMS enabled:", sms_enabled)

    print("Dashboard: http://127.0.0.1:5000")

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=False,
        threaded=True,
        use_reloader=False
    )
