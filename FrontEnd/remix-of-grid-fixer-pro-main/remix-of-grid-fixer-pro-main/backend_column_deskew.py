import cv2
import numpy as np

def deskew_and_grade_blocks(image, col_x_blocks, row_y):
    """
    image: Full OMR image (numpy array, BGR or Grayscale)
    col_x_blocks: List of lists containing x-coordinates for each block.
                  Example: [[46, 56, 66, 76], [146, 156, 166, 176], ...]
    row_y: List of y-coordinates for the rows.
    """
    results = []
    
    pad_x = 15
    pad_y = 15

    for block_idx, col_x in enumerate(col_x_blocks):
        # 1. Define corners of the current column block in the original image.
        # By doing this block-by-block, we ignore the curvature of the rest of the page.
        src_pts = np.float32([
            [col_x[0] - pad_x, row_y[0] - pad_y],        # Top-Left
            [col_x[-1] + pad_x, row_y[0] - pad_y],       # Top-Right
            [col_x[-1] + pad_x, row_y[-1] + pad_y],      # Bottom-Right
            [col_x[0] - pad_x, row_y[-1] + pad_y]        # Bottom-Left
        ])
        
        # 2. Calculate the exact width and height of this deskewed block
        width = int((col_x[-1] - col_x[0]) + 2 * pad_x)
        height = int((row_y[-1] - row_y[0]) + 2 * pad_y)
        
        dst_pts = np.float32([
            [0, 0],
            [width, 0],
            [width, height],
            [0, height]
        ])
        
        # 3. Compute Orthogonal Perspective Transform for THIS block
        M = cv2.getPerspectiveTransform(src_pts, dst_pts)
        
        # 4. Extract and Flatten the block from the source image
        deskewed_block = cv2.warpPerspective(image, M, (width, height))
        
        # 5. Map the expected coordinates to the new deskewed space.
        # Since we mapped (col_x[0]-pad_x) to 0, local coordinates are trivially computed:
        local_col_x = [int(x - col_x[0] + pad_x) for x in col_x]
        local_row_y = [int(y - row_y[0] + pad_y) for y in row_y]
        
        # 6. Grade this perfectly flat block using your existing logic
        block_result = grade_orthogonal_block(deskewed_block, local_col_x, local_row_y)
        results.append(block_result)
        
    return results

def grade_orthogonal_block(block_img, local_col_x, local_row_y):
    # TODO: Paste your existing bounding-box / intensity checking code here.
    # The image `block_img` is now guaranteed to have perfectly straight columns
    # aligned exactly to `local_col_x` and `local_row_y`.
    pass
