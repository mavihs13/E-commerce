// Makes text safe to put in a regular expression, so a search for "a+b" finds "a+b"
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
