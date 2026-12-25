export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = code;
  }
}

export class Unauthorized extends AppError {
  constructor(message = 'Not signed in') {
    super('Unauthorized', 401, message);
  }
}

export class Forbidden extends AppError {
  constructor(message = 'Not allowed') {
    super('Forbidden', 403, message);
  }
}

export class NotFound extends AppError {
  constructor(message = 'Not found') {
    super('NotFound', 404, message);
  }
}

export class Conflict extends AppError {
  constructor(message = 'Conflict') {
    super('Conflict', 409, message);
  }
}

export class RuleBroken extends AppError {
  constructor(message: string) {
    super('RuleBroken', 422, message);
  }
}

export type Issue = { path: string; message: string };

export class ValidationError extends AppError {
  constructor(
    readonly issues: Issue[],
    message = 'Invalid input',
  ) {
    super('ValidationError', 400, message);
  }
}
