
import os
import requests
from dotenv import load_dotenv

# Load TextBee configuration from the project root
load_dotenv("config.env")

API_KEY = os.getenv("TEXTBEE_API_KEY")
PHONE = os.getenv("TEXTBEE_PHONE")

API_URL = "https://api.textbee.dev/api/v1/gateway/send-sms"


def send_sms(detection_type, confidence):
    if not API_KEY or not PHONE:
        print("TextBee API key or phone number is missing.")
        return False

    message = (
        f"EMBERWATCH ALERT: {detection_type.upper()} detected. "
        f"Confidence: {confidence * 100:.1f}%. "
        "Please check the monitored area."
    )

    try:
        response = requests.post(
            API_URL,
            headers={
                "x-api-key": API_KEY,
                "Content-Type": "application/json"
            },
            json={
                "recipients": [PHONE],
                "message": message
            },
            timeout=20
        )

        print("TextBee response:", response.status_code, response.text)
        response.raise_for_status()
        return True

    except requests.RequestException as error:
        print("SMS sending error:", error)
        return False
