export interface GridData {
  corners: [number, number][];
  rows: number;
  cols: number;
}

export function autoAlignGrid(_imageData: ImageData): GridData {
  return {
    corners: [[0, 0], [100, 0], [100, 100], [0, 100]],
    rows: 45,
    cols: 4,
  };
}
