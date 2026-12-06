/** A failure the user should read about (exit 1). */
export class CliError extends Error {
  constructor(
    message: string,
    readonly exit = 1,
  ) {
    super(message)
  }
}

/** Wrong flags or arguments (exit 2). */
export class UsageError extends CliError {
  constructor(message: string) {
    super(message, 2)
  }
}
