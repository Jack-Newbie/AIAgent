import { Context } from 'hono';

declare module 'hono' {
    interface ContextVariableMap {
        userId: string;
        email: string;
    }

    interface Context {
        write(data: string): void;
        end(data?: string): void;
    }
}
