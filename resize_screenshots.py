#!/usr/bin/env python3
from PIL import Image
import os

def resize_screenshot(input_path, output_path):
    with Image.open(input_path) as img:
        width, height = img.size
        print(f"Original: {width}x{height}")
        
        # Requirements: short side >= 800, long side <= 1440
        short_side = min(width, height)
        long_side = max(width, height)
        
        if short_side >= 800 and long_side <= 1440:
            print(f"Already meets requirements")
            return
        
        # Calculate new dimensions
        if short_side < 800:
            # Scale up so short side is 800
            scale = 800 / short_side
            new_width = int(width * scale)
            new_height = int(height * scale)
        else:
            # Scale down so long side is 1440
            scale = 1440 / long_side
            new_width = int(width * scale)
            new_height = int(height * scale)
        
        # Ensure we don't exceed 1440 on long side
        if max(new_width, new_height) > 1440:
            scale = 1440 / max(new_width, new_height)
            new_width = int(new_width * scale)
            new_height = int(new_height * scale)
        
        print(f"Resizing to: {new_width}x{new_height}")
        
        # Resize with high quality
        resized = img.resize((new_width, new_height), Image.Resampling.LANCZOS)
        resized.save(output_path, quality=95)
        print(f"Saved to {output_path}")

if __name__ == "__main__":
    screenshots_dir = "screenshots"
    for filename in ["1-board.png", "2-detail.png", "3-filtered.png", "4-live.png"]:
        input_path = os.path.join(screenshots_dir, filename)
        output_path = os.path.join(screenshots_dir, filename)
        if os.path.exists(input_path):
            resize_screenshot(input_path, output_path)
        else:
            print(f"Missing: {input_path}")