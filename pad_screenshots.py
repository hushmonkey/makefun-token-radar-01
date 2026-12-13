#!/usr/bin/env python3
from PIL import Image
import os

def pad_screenshot(input_path, output_path, target_width=1280, target_height=900):
    with Image.open(input_path) as img:
        width, height = img.size
        print(f"Original: {width}x{height}")
        
        # Create new image with target dimensions (meets requirements: 900 >= 800, 1280 <= 1440)
        new_img = Image.new('RGB', (target_width, target_height), color='#f2f5f3')  # Match dashboard background
        
        # Calculate position to center the original
        x = (target_width - width) // 2
        y = (target_height - height) // 2
        
        # Paste original onto new image
        new_img.paste(img, (x, y))
        
        new_img.save(output_path, quality=95)
        print(f"Padded to: {target_width}x{target_height} -> {output_path}")

if __name__ == "__main__":
    screenshots_dir = "screenshots"
    for filename in ["1-board.png", "2-detail.png", "3-filtered.png", "4-live.png"]:
        input_path = os.path.join(screenshots_dir, filename)
        output_path = os.path.join(screenshots_dir, filename)
        if os.path.exists(input_path):
            pad_screenshot(input_path, output_path)
        else:
            print(f"Missing: {input_path}")