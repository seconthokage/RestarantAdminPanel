import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// The type-scale utilities in index.css (text-display, text-title, ...) set font-size: without this
// twMerge would treat them as colours and drop them next to a real text colour class.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: ["display", "title", "label", "caption", "figure", "figure-lg"] }] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
