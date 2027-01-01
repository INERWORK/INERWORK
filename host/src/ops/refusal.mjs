/** A refusal the server turns into the error a tool expects (`kind`), with a readable sentence. */
export class Refusal extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

/** The kind of an operating-system error, as the device protocol names it. */
export function fromSystemError(error, asked) {
  if (error instanceof Refusal) return error;
  switch (error?.code) {
    case "ENOENT":
    case "ENOTDIR":
      return new Refusal("not_found", `${asked} does not exist`);
    case "EISDIR":
      return new Refusal("is_dir", `${asked} is a folder`);
    case "EACCES":
    case "EPERM":
    case "ELOOP":
      return new Refusal("denied", `${asked} cannot be reached from here`);
    default:
      return new Refusal("io", `${asked}: ${error?.message ?? "failed"}`);
  }
}
