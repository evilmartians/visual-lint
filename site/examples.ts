export interface Example {
  /** Viewport width of the screenshots, in CSS pixels. */
  width: number;
  /** What the "before" screenshot shows. */
  before: string;
  /** What the "after" screenshot shows. */
  after: string;
  /** The CSS rule the fix is in. For display only. */
  selector: string;
  /** Text of the example that the fix replaces. Must occur exactly once. */
  remove: string;
  add: string;
}

/** Rule id → its example. The page is `examples/<rule id>.html`. */
export const examples: Record<string, Example> = {
  'element-protrusion': {
    width: 360,
    before: 'The two buttons cannot shrink, so the row leaves the card through its right edge.',
    after: 'The row wraps, and both buttons stay inside the card.',
    selector: '.actions',
    remove: 'display: flex;\n    gap: 8px;',
    add: 'display: flex;\n    flex-wrap: wrap;\n    gap: 8px;',
  },
  'text-overflow': {
    width: 360,
    before: 'The label wraps, but the button has a fixed height, so the text spills out of it.',
    after: 'The button has a minimum height instead and grows with its label.',
    selector: '.notice button',
    remove: 'height: 36px;\n    padding: 0 14px;',
    add: 'min-height: 36px;\n    padding: 7px 14px;',
  },
  'viewport-protrusion': {
    width: 360,
    before: 'The chart has a fixed width, runs off the screen and makes the whole page scroll sideways.',
    after: 'The chart takes the width that is available.',
    selector: '.chart',
    remove: 'width: 460px;',
    add: 'width: 100%;',
  },
};
