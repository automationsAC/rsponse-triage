import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Capitalizes names properly, handling hyphens, spaces, and apostrophes
 * Examples: 
 * - "gustavo garcia-galceran" -> "Gustavo Garcia-Galceran"
 * - "john o'brien" -> "John O'Brien"
 * - "jean-paul sartre" -> "Jean-Paul Sartre"
 */
export function capitalizeName(name: string | null | undefined): string {
  if (!name) return "";
  
  return name
    .toLowerCase()
    .split(/(\s+|-|')/) // Split on spaces, hyphens, and apostrophes but keep delimiters
    .map((part, index, array) => {
      // Don't capitalize delimiters (spaces, hyphens, apostrophes)
      if (part.match(/^(\s+|-|')$/)) {
        return part;
      }
      
      // Capitalize the first letter of each word part
      if (part.length > 0) {
        return part.charAt(0).toUpperCase() + part.slice(1);
      }
      
      return part;
    })
    .join('');
}
