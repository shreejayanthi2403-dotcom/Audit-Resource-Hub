export const normName = (s) => String(s || '').replace(/\s+/g, ' ').trim();
export const nameKey = (s) => normName(s).toLowerCase();
