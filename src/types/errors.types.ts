export type Issue = { path: string; message: string };

// One line in the daily errors file. code and meta come from Prisma and our own errors.
export interface ErrorLogEntry {
  requestId: string;
  method: string;
  url: string;
  status: number;
  userId?: string;
  body?: unknown;
  error: {
    name: string;
    message: string;
    code?: unknown;
    meta?: unknown;
    issues?: Issue[];
    stack?: string;
  };
}
