/** The seed messages' database. Both values are meant to be public: the database rules only allow
 *  adding a message and reading the visible ones (see supabase/setup.sql). Never put a secret key here. */
export const SUPABASE_URL = "https://qhammitryvbdmwngshky.supabase.co"
export const SUPABASE_KEY = "sb_publishable_SedjXs1wmpBAkm2ISntCWQ_nJhfw1ao"

/** Address of a file in public/, also when the site lives in a sub-folder (user.github.io/project). */
export const asset = (path: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`
