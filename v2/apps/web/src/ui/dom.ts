import type { Block } from "../state/types";

export function $<ElementType extends Element = HTMLElement>(
  selector: string,
): ElementType {
  const element = document.querySelector<ElementType>(selector);
  if (!element)
    throw new Error(`Missing required navigator element ${selector}`);
  return element;
}
export function $$<ElementType extends Element = HTMLElement>(
  selector: string,
): ElementType[] {
  return [...document.querySelectorAll<ElementType>(selector)];
}
const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
export const esc = (
  value: string | number | boolean | null | undefined,
): string => String(value ?? "").replace(/[&<>"']/g, (char) => entities[char]);
export const isPhone = (): boolean => matchMedia("(max-width: 899px)").matches;
export const ico = (name: string, css?: string): string =>
  `<svg class="ico${css ? " " + css : ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const col = (block: Block): string => `var(--b${block})`;
