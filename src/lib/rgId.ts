/** RG ID = three letters of the first name + playerzone player number, e.g. SAR221. */
const RG_ID = /^[A-Z]{3}[0-9]+$/;

/** How a typed RG ID is stored: without spaces around it, in upper case. */
export const normalizeRgId = (typed: string) => typed.trim().toUpperCase();

/** For a normalized RG ID; an empty one is fine, because it is optional. */
export const isValidRgId = (rgId: string) => rgId === '' || RG_ID.test(rgId);
