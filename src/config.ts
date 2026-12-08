// Public configuration values (no secrets).
// Google Web OAuth Client ID is a public identifier; never put a client secret in frontend code.
export const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ||
  '769484519824-d5nvohs7fvn7o4koeiod9m516spj0j4b.apps.googleusercontent.com';

export const SPREADSHEET_ID =
  import.meta.env.VITE_SPREADSHEET_ID?.trim() ||
  '16z45Ify_kEojiqfZDdxTz-JIPkZT4X6De3e61-Q8uRY';

export const SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`;
