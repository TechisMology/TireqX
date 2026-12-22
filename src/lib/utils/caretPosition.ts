export interface CaretCoordinates {
  top: number;
  left: number;
  lineHeight: number;
}

const MIRROR_STYLE_PROPS: ReadonlyArray<string> = [
  'boxSizing',
  'width',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'tabSize',
  'textIndent',
  'wordWrap',
  'whiteSpace'
];

/**
 * Calculates viewport-relative pixel coordinates of the caret inside a `<textarea>` using an offscreen mirror div.
 * @param {HTMLTextAreaElement} textarea - Target textarea element.
 * @param {number} position - Caret character offset (`selectionStart`).
 * @returns {CaretCoordinates} Viewport `top`, `left`, and `lineHeight` in pixels.
 */
export function getTextareaCaretCoords(
  textarea: HTMLTextAreaElement,
  position: number
): CaretCoordinates {
  const rect = textarea.getBoundingClientRect();
  const computed = window.getComputedStyle(textarea);
  const lineHeight = parseFloat(computed.lineHeight) || parseFloat(computed.fontSize) * 1.5 || 20;

  const mirror = document.createElement('div');
  mirror.style.position = 'fixed';
  mirror.style.visibility = 'hidden';
  mirror.style.pointerEvents = 'none';
  mirror.style.top = '0px';
  mirror.style.left = '-9999px';
  mirror.style.overflow = 'hidden';

  for (const prop of MIRROR_STYLE_PROPS) {
    mirror.style.setProperty(
      prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`),
      computed.getPropertyValue(prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`))
    );
  }

  const textBefore = textarea.value.slice(0, position);
  mirror.textContent = textBefore;

  const marker = document.createElement('span');
  marker.textContent = textarea.value.slice(position, position + 1) || '\u200b';
  mirror.appendChild(marker);

  document.body.appendChild(mirror);
  const offsetTop = marker.offsetTop;
  const offsetLeft = marker.offsetLeft;
  document.body.removeChild(mirror);

  return {
    top: rect.top + offsetTop - textarea.scrollTop,
    left: rect.left + offsetLeft - textarea.scrollLeft,
    lineHeight
  };
}
