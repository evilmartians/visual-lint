export interface Example {
  title: string;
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
    title: 'The buttons don’t fit inside the card',
    width: 360,
    before: 'The buttons need more room than the card has, so the checkout button sticks out.',
    after: 'The checkout button moves to the next line. Both buttons fit inside the card.',
    selector: '.actions',
    remove: 'display: flex;\n    gap: 8px;',
    add: 'display: flex;\n    flex-wrap: wrap;\n    gap: 8px;',
  },
  'text-overflow': {
    title: 'The label spills out of the button',
    width: 360,
    before: 'The label wraps onto a second line, but the button stays the same height.',
    after: 'The button grows taller to fit both lines of text.',
    selector: '.notice button',
    remove: 'height: 36px;\n    padding: 0 14px;',
    add: 'min-height: 36px;\n    padding: 7px 14px;',
  },
  'viewport-protrusion': {
    title: 'The page scrolls sideways',
    width: 360,
    before: 'The chart is wider than the screen. You have to scroll sideways to see the rest.',
    after: 'The chart shrinks to fit the screen, so you can see it all at once.',
    selector: '.chart',
    remove: 'width: 460px;',
    add: 'width: 100%;',
  },
};
