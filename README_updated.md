# AI-Based Fire and Smoke Detection System

A Python-based fire and smoke detection project using YOLOv8 and OpenCV,
with a web dashboard and supporting alert and evidence modules.

> **Project documentation note:** This README is based on the project
> structure and implementation details currently available. Confirm the
> application entry-point filename and dependency list against the final
> source code before relying on the run commands.

## Overview

The **AI-Based Fire and Smoke Detection System** is designed to identify
fire and smoke in supported video input. The detection pipeline uses a
trained YOLOv8 model, while OpenCV handles image and video processing. A
web dashboard presents monitoring information, and supporting modules
provide audio alerts, evidence recording, and SMS notifications.

## Project objectives

-   Detect fire and smoke in video frames using YOLOv8.
-   Process image and video input using OpenCV.
-   Display detection labels, bounding boxes, and confidence values
    where provided by the detection pipeline.
-   Trigger an audio alarm for qualifying detections.
-   Save evidence associated with detection events.
-   Send SMS notifications through the configured SMS gateway.
-   Provide a dashboard for monitoring system status and detection
    events.

## Main features and modules

  -----------------------------------------------------------------------------
  Module                  Purpose                 Known project files
  ----------------------- ----------------------- -----------------------------
  Video input             Supplies frames from a  Camera/input handling is
                          supported camera or     implemented in the
                          video source.           application and/or detector
                                                  code. Confirm the exact file
                                                  in the final source tree.

  Image processing        Captures and processes  `src/detector.py`
                          frames for inference.   

  Fire and smoke          Runs YOLOv8 inference   `src/detector.py`,
  detection               and identifies          `trained_model/best.pt`
                          fire/smoke classes.     

  Display and dashboard   Displays monitoring     `templates/dashboard.html`,
                          information in a        `static/js/dashboard.js`,
                          browser.                `static/css/style.css`

  Audio alarm             Plays the configured    `src/alarm.py`,
                          alarm audio.            `src/assets/alarm.mp3`

  Evidence recording      Saves detection         `src/evidence.py`,
                          evidence for later      `output/evidence/`
                          review.                 

  SMS notification        Sends event             `src/sms.py`
                          notifications through   
                          the configured SMS      
                          service.                
  -----------------------------------------------------------------------------

The exact behavior of each module depends on the current source code and
configuration.

## Technology stack

-   **Python** --- application and backend logic
-   **Ultralytics YOLOv8** --- object detection
-   **OpenCV** --- image and video processing
-   **Flask** --- web backend, if used by the current application entry
    point
-   **HTML, CSS, JavaScript** --- dashboard interface
-   **Pygame** --- audio playback, if used by the alarm module
-   **TextBee SMS Gateway** --- SMS delivery integration, if configured

## Repository structure

The following is the known core structure. Other root-level files may
exist; keep the tree in this README synchronized with the actual
repository.

``` text
AI-Fire-and-Smoke-Detection/
├── src/
│   ├── alarm.py
│   ├── check_dataset.py
│   ├── detector.py
│   ├── evidence.py
│   ├── prepare_clean_dataset.py
│   ├── sms.py
│   └── assets/
│       └── alarm.mp3
├── static/
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── dashboard.js
├── templates/
│   └── dashboard.html
├── trained_model/
│   └── best.pt
├── output/
│   └── evidence/
│       ├── fire/
│       └── smoke/
└── README.md
```

## Dataset and trained model

The project has used an annotated fire-and-smoke dataset from Roboflow:

[Roboflow Fire and Smoke Detection Dataset --- Version
4](https://universe.roboflow.com/fire-and-smoke-detection-ktjbv/fire-and-smoke-9utf0/dataset/4)

The trained model file is expected at:

``` text
trained_model/best.pt
```

The detector should load the model from the path configured in the
application. If the model file is not included in the GitHub repository,
obtain it from the project owner and place it in the expected location.

## Installation

These are general Windows setup steps. Check the repository for the
final `requirements.txt` and the actual application entry-point
filename.

### 1. Clone the repository

``` bash
git clone https://github.com/karthik23c11a6697/AI-Fire-and-Smoke-Detection.git
cd AI-Fire-and-Smoke-Detection
```

### 2. Create and activate a virtual environment

``` bash
python -m venv .venv
.venv\Scripts\activate
```

### 3. Install dependencies

If the repository contains `requirements.txt`:

``` bash
pip install -r requirements.txt
```

If it does not, install dependencies only after checking the imports
used by the actual project files. Do not assume an unverified dependency
list.

### 4. Configure credentials securely

If SMS notifications are enabled, provide the required SMS gateway
credentials through the configuration method used by the application.

-   Do not commit `.env` files, API keys, access tokens, or private
    phone numbers.
-   Keep credentials local.
-   If a credential has accidentally been committed, revoke or rotate
    it.

### 5. Check the trained model

Confirm that the model file exists at the path expected by the detector:

``` text
trained_model/best.pt
```

## Running the application

The exact startup command must match the Python file that creates and
runs the web application. Locate the project's main application file and
use its actual filename.

For example, **only if** the application entry point is named `app.py`,
run:

``` bash
python app.py
```

If the entry point has another name, replace `app.py` with that
filename. Open the local address printed in the terminal by the
application to access the dashboard.

## Dashboard and detection output

The dashboard files in this project are:

-   `templates/dashboard.html`
-   `static/css/style.css`
-   `static/js/dashboard.js`

The project is intended to present monitoring status and detection
information. Bounding boxes, class labels, confidence scores, camera
status, and event information depend on the current backend-to-dashboard
integration.

## Evidence and alerts

-   **Audio alarm:** `src/alarm.py` and `src/assets/alarm.mp3`
-   **Evidence recording:** `src/evidence.py`
-   **SMS notifications:** `src/sms.py`

Evidence output is organized under `output/evidence/`, including
separate `fire` and `smoke` folders in the known project structure.

SMS delivery requires valid gateway configuration and a working
supported device/service connection. Do not publish credentials in this
repository.

## Evaluation and results

Add evaluation results only when the corresponding files are present and
verified. Suitable artifacts include:

-   Training and validation results graph
-   Confusion matrix
-   Precision, recall, and mAP metrics
-   Sample prediction images or videos

Do not interpret training metrics as guaranteed real-world detection
accuracy. Performance depends on the dataset, training configuration,
camera conditions, and detection threshold.

## Applications

-   Fire and smoke monitoring in buildings
-   Industrial and factory safety monitoring
-   Warehouse and storage-area monitoring
-   CCTV-based fire and smoke surveillance

## Limitations

-   Detection quality depends on the training data and model.
-   Camera availability, lighting, distance, and video quality can
    affect results.
-   SMS alerts require correct gateway configuration and network
    availability.
-   This project is an academic prototype and should not be treated as a
    certified replacement for dedicated fire safety systems.

## Future enhancements

-   Expand and improve the diversity of training data.
-   Evaluate the model on additional real-world video conditions.
-   Improve remote/mobile camera connectivity.
-   Improve event history, reporting, and dashboard diagnostics.
-   Conduct systematic testing of detection thresholds and alert
    behavior.

## References

-   [Ultralytics Documentation](https://docs.ultralytics.com/)
-   [OpenCV Documentation](https://docs.opencv.org/)
-   [Flask Documentation](https://flask.palletsprojects.com/)
-   [Roboflow Universe](https://universe.roboflow.com/)

------------------------------------------------------------------------

**Project title:** AI-Based Fire and Smoke Detection System\
**Repository:**
https://github.com/karthik23c11a6697/AI-Fire-and-Smoke-Detection
