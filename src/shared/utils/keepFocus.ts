/**
 * For `onMouseDown` on the buttons of a screen that players also drive with their keys: a click
 * must not move focus there, because Space / Enter belong to the players, not to a button.
 */
export const keepFocus = (event: { preventDefault: () => void }): void => event.preventDefault();
