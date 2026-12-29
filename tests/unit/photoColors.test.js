import { expect, test } from 'vitest';
import { commonColors } from '../../src/utils/photoColors';

test('the most common, clearly different colors of a photo come first', () => {
    const area = (n, ...rgba) => Array(n).fill(rgba).flat();
    const data = [...area(20, 200, 30, 40, 255), ...area(50, 10, 20, 90, 255), ...area(10, 12, 22, 96, 255), ...area(5, 250, 250, 250, 255), ...area(99, 0, 255, 0, 0)];
    expect(commonColors(data)).toEqual(['#0a145a', '#c81e28', '#fafafa']); // not the see-through green
    expect(commonColors(data, 1)).toHaveLength(1);
    expect(commonColors([])).toEqual([]);
});
