export interface ErrorInfo {
  message: string;
  code?: string;
  details?: unknown;
}

export class AppError extends Error {
  code: string;
  details?: unknown;

  constructor(message: string, code: string = 'UNKNOWN_ERROR', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

export const handleError = (error: unknown): ErrorInfo => {
  if (error instanceof AppError) {
    return {
      message: error.message,
      code: error.code,
      details: error.details,
    };
  }

  if (error instanceof Error) {
    return {
      message: error.message,
      code: 'ERROR',
    };
  }

  if (typeof error === 'string') {
    return {
      message: error,
      code: 'STRING_ERROR',
    };
  }

  return {
    message: '发生未知错误',
    code: 'UNKNOWN_ERROR',
    details: error,
  };
};

export const safeExecute = async <T>(
  fn: () => Promise<T>,
  errorMessage: string = '操作失败'
): Promise<{ success: true; data: T } | { success: false; error: ErrorInfo }> => {
  try {
    const data = await fn();
    return { success: true, data };
  } catch (error) {
    const errorInfo = handleError(error);
    console.error(errorMessage, errorInfo);
    return { success: false, error: errorInfo };
  }
};

export const safeLocalStorage = {
  getItem: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },

  setItem: (key: string, value: string): boolean => {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },

  removeItem: (key: string): boolean => {
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },

  getJSON: <T>(key: string, defaultValue: T): T => {
    try {
      const item = localStorage.getItem(key);
      return item ? (JSON.parse(item) as T) : defaultValue;
    } catch {
      return defaultValue;
    }
  },

  setJSON: (key: string, value: unknown): boolean => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
};
