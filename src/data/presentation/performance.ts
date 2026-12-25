/** Frames a second drawn at most on a touch device (TD-370): a high-refresh phone would otherwise draw 90 or 120 and run hot. */
export const TOUCH_MAX_RENDER_HZ = 60;
/** How far past the screen edge, in screen pixels, an arena object is still drawn: covers what one draws outside the outline it was built with. */
export const CULL_MARGIN_PX = 160;
/** Elsewhere: a 144 or 240 Hz screen gains nothing it can show from more, and a laptop runs warm. */
export const MAX_RENDER_HZ = 120;
/** While the fight stands still behind a menu nothing moves, so it is drawn just often enough to follow a resized window. */
export const PAUSED_RENDER_HZ = 8;
