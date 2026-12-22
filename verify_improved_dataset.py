
from pathlib import Path
from collections import Counter

root = Path("datasets/fire_smoke_improved")
extensions = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

total_images = 0
total_labels = 0
classes = Counter()
errors = []

for split in ["train", "valid", "test"]:
    images = [
        f for f in (root / split / "images").iterdir()
        if f.suffix.lower() in extensions
    ]

    labels = list((root / split / "labels").glob("*.txt"))

    total_images += len(images)
    total_labels += len(labels)

    image_stems = {f.stem for f in images}
    label_stems = {f.stem for f in labels}

    if image_stems != label_stems:
        errors.append(f"Image/label mismatch in {split}")

    for label in labels:
        for line in label.read_text().splitlines():
            if line.strip():
                parts = line.split()
                if len(parts) == 5 and parts[0] in ["0", "1"]:
                    classes[parts[0]] += 1
                else:
                    errors.append(f"Invalid label: {label.name}")

    print(split.upper(), "Images:", len(images), "Labels:", len(labels))

print("\nTOTAL IMAGES:", total_images)
print("TOTAL LABELS:", total_labels)
print("FIRE:", classes["0"])
print("SMOKE:", classes["1"])
print("ERRORS:", errors if errors else "None")
print("\nYAML EXISTS:", (root / "data.yaml").exists())
