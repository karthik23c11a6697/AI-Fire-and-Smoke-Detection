
from pathlib import Path
import shutil
from collections import Counter

SOURCE = Path("datasets/combined_fire_smoke_dataset")
DEST = Path("datasets/fire_smoke_clean")

SPLITS = ["train", "valid", "test"]

# Original class 0 = Fire, class 2 = Smoke
# New class 0 = Fire, class 1 = Smoke
CLASS_MAPPING = {
    "0": "0",
    "2": "1"
}

IMAGE_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".bmp", ".webp"
}


def prepare_dataset():

    if not SOURCE.exists():
        raise FileNotFoundError(f"Original dataset not found: {SOURCE}")

    if DEST.exists():
        raise FileExistsError(
            f"{DEST} already exists. Nothing was overwritten."
        )

    DEST.mkdir(parents=True)

    for split in SPLITS:

        source_images = SOURCE / split / "images"
        source_labels = SOURCE / split / "labels"

        dest_images = DEST / split / "images"
        dest_labels = DEST / split / "labels"

        dest_images.mkdir(parents=True)
        dest_labels.mkdir(parents=True)

        counts = Counter()
        kept_images = 0
        skipped_images = 0

        for label_file in source_labels.glob("*.txt"):

            image_file = None

            for ext in IMAGE_EXTENSIONS:
                candidate = source_images / (label_file.stem + ext)
                if candidate.exists():
                    image_file = candidate
                    break

            if image_file is None:
                print("WARNING: Missing image:", label_file.name)
                continue

            new_lines = []

            for line in label_file.read_text().splitlines():

                parts = line.split()

                if not parts:
                    continue

                old_class = parts[0]

                if old_class not in CLASS_MAPPING:
                    continue

                parts[0] = CLASS_MAPPING[old_class]
                new_lines.append(" ".join(parts))
                counts[parts[0]] += 1

            # Keep only images containing Fire or Smoke
            if new_lines:

                shutil.copy2(
                    image_file,
                    dest_images / image_file.name
                )

                (dest_labels / label_file.name).write_text(
                    "\n".join(new_lines) + "\n"
                )

                kept_images += 1

            else:
                skipped_images += 1

        print(f"\n{split.upper()}")
        print("Images retained:", kept_images)
        print("Images excluded:", skipped_images)
        print("Fire annotations:", counts["0"])
        print("Smoke annotations:", counts["1"])

    # Create corrected YAML
    yaml_content = """path: C:/AI/Fire_Smoke_Project/datasets/fire_smoke_clean

train: train/images
val: valid/images
test: test/images

names:
  0: fire
  1: smoke
"""

    (DEST / "data.yaml").write_text(yaml_content)

    print("\nSUCCESS!")
    print("Clean dataset created at:", DEST)
    print("Original dataset was not modified.")


if __name__ == "__main__":
    prepare_dataset()

