
from pathlib import Path
from collections import Counter

dataset = Path("datasets/combined_fire_smoke_dataset")

for split in ["train", "valid", "test"]:
    counts = Counter()
    image_counts = Counter()

    label_folder = dataset / split / "labels"

    for file in label_folder.glob("*.txt"):
        classes_in_image = set()

        for line in file.read_text().splitlines():
            parts = line.split()

            if parts:
                class_id = parts[0]
                counts[class_id] += 1
                classes_in_image.add(class_id)

        for class_id in classes_in_image:
            image_counts[class_id] += 1

    print(f"\n{split.upper()}")
    print("Annotations:", dict(counts))
    print("Images containing classes:", dict(image_counts))

print("\nClass IDs: 0 = Fire, 1 = Smoke")
