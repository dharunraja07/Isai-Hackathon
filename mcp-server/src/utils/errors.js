export class McpAppError extends Error {
  constructor(message, { code = 'INTERNAL_ERROR', statusCode = 500, details = null } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class AuthenticationError extends McpAppError {
  constructor(message = 'Authentication required.', details = null) {
    super(message, { code: 'UNAUTHORIZED', statusCode: 401, details });
  }
}

export class AuthorizationError extends McpAppError {
  constructor(message = 'Access denied for your role or scope.', details = null) {
    super(message, { code: 'FORBIDDEN', statusCode: 403, details });
  }
}

export class ValidationError extends McpAppError {
  constructor(message = 'Invalid input parameters.', details = null) {
    super(message, { code: 'VALIDATION_ERROR', statusCode: 400, details });
  }
}

export class NotFoundError extends McpAppError {
  constructor(message = 'Requested resource was not found.', details = null) {
    super(message, { code: 'NOT_FOUND', statusCode: 404, details });
  }
}

export class ConflictError extends McpAppError {
  constructor(message = 'Operation conflicts with existing state.', details = null) {
    super(message, { code: 'CONFLICT', statusCode: 409, details });
  }
}

export class ApprovalRequiredError extends McpAppError {
  constructor(message = 'Trusted human approval is required before executing this action.', details = null) {
    super(message, { code: 'APPROVAL_REQUIRED', statusCode: 409, details });
  }
}

export class BackendApiError extends McpAppError {
  constructor(message = 'Upstream ERP backend request failed.', statusCode = 502, details = null) {
    super(message, { code: 'BACKEND_ERROR', statusCode, details });
  }
}

export function formatSafeError(err) {
  if (err instanceof McpAppError) {
    return {
      code: err.code,
      statusCode: err.statusCode,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    };
  }
  return {
    code: 'INTERNAL_ERROR',
    statusCode: 500,
    message: 'An unexpected error occurred while processing the MCP request.',
  };
}
