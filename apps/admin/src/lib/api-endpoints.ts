export const API_ENDPOINTS = {
    AUTH: {
        LOGIN: '/admin/auth/login',
        LOGOUT: '/admin/auth/logout',
        REFRESH: '/admin/auth/refresh',
    },
    USERS: {
        LIST: '/admin/users',
        BAN: (userId: string) => `/admin/users/${userId}/ban`,
    },
    ADMINS: {
        LIST: '/admin/admins',
        CREATE: '/admin/admins',
        DELETE: (adminId: string) => `/admin/admins/${adminId}`,
        PROMOTE: (adminId: string) => `/admin/admins/${adminId}/promote`,
        DEMOTE: (adminId: string) => `/admin/admins/${adminId}/demote`,
    },
    TEXT_TO_IMAGE: {
        LIST: '/admin/text-to-image',
        DETAIL: (id: string) => `/admin/text-to-image/${id}`,
        DELETE: (id: string) => `/admin/text-to-image/${id}`,
        BATCH_DELETE: '/admin/text-to-image/batch-delete',
        DELETE_GENERATION: (id: string, index: number) => `/admin/text-to-image/${id}/generations/${index}`,
    },
    TRACKS: {
        LIST: '/admin/tracks',
        DETAIL: (id: string) => `/admin/tracks/${id}`,
        UPDATE_CONFIG: (id: string) => `/admin/tracks/${id}/config`,
        TEST: (id: string) => `/admin/tracks/${id}/test`,
        BATCH_UPDATE: '/admin/tracks/batch-update',
    },
} as const;

export type APIEndpoint = typeof API_ENDPOINTS;
