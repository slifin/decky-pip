export interface Rectangle {
    x: number;
    y: number;
    width: number;
    height: number;
}

const isValidPositiveRectangle = (rect: Rectangle): boolean =>
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 0 &&
    rect.height > 0;

export const intersectRectangles = (rectangles: Rectangle[]): Rectangle | null => {
    if (rectangles.length === 0) {
        return null;
    }

    const first = rectangles[0];
    if (!isValidPositiveRectangle(first)) {
        return null;
    }

    let intersection: Rectangle = { ...first };

    for (let i = 1; i < rectangles.length; i++) {
        const rect = rectangles[i];
        if (!isValidPositiveRectangle(rect)) {
            return null;
        }

        const x1 = Math.max(intersection.x, rect.x);
        const y1 = Math.max(intersection.y, rect.y);
        const x2 = Math.min(intersection.x + intersection.width, rect.x + rect.width);
        const y2 = Math.min(intersection.y + intersection.height, rect.y + rect.height);

        if (x2 <= x1 || y2 <= y1) {
            return null;
        }

        intersection = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    }

    return intersection;
};
