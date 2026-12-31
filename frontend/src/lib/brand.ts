/**
 * The product's name and every address it points people at, in one place.
 *
 * Changing what the console calls itself, or where its documentation, source
 * and releases live, is an edit to this file and to the names in `messages/`.
 * `backend/app/core/config.py` holds the API's half; `test_deployment_settings.py`
 * keeps the two names equal.
 *
 * Identifiers nobody reads - storage keys, headers, environment variables, the
 * `agenticos` CLI and agent handle - deliberately keep their upstream spelling,
 * so a merge from upstream stays cheap.
 */

/** What the product is called until a deployment renames itself. */
export const APP_NAME = "Inerwork";

/** The `owner/name` the source, the releases and the update check are read from. */
export const SOURCE_REPOSITORY = "Forks-inc/agenticos";

/** This deployment's source, which its licences entitle every user to. */
export const SOURCE_URL = `https://github.com/${SOURCE_REPOSITORY}`;

/** Where the desktop and phone apps are downloaded from. */
export const RELEASES_URL = `${SOURCE_URL}/releases/latest`;

/**
 * The published documentation. A self-hosted deployment can serve its own copy
 * with `make docs`, but a panel cannot know whether one is running - so the
 * links point at the canonical site.
 */
export const DOCS_URL = "https://inerwork-docs.vercel.app";

/** The scheme the desktop and phone apps register, without `://`. */
export const DEEP_LINK_SCHEME = "inerwork";

/** The name an MCP client files this deployment's own server under. */
export const MCP_SERVER_NAME = "inerwork";

/**
 * Who hands out access codes for the shared OAuth bridge, or null while this
 * product runs none: the console then offers only an organization's own app.
 */
export const OAUTH_BRIDGE_CONTACT: string | null = null;
