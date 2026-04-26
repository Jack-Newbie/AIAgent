export interface PaginationParams {
    page: number;
    pageSize: number;
    skip: number;
}

export interface PaginationResult {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
}

export function parsePagination(
    rawPage: string | undefined,
    rawPageSize: string | undefined,
    defaults: { page?: number; pageSize?: number; maxPageSize?: number } = {}
): PaginationParams {
    const defaultPage = defaults.page ?? 1;
    const defaultPageSize = defaults.pageSize ?? 20;
    const maxPageSize = defaults.maxPageSize ?? 100;

    let page = parseInt(rawPage || String(defaultPage), 10);
    let pageSize = parseInt(rawPageSize || String(defaultPageSize), 10);

    if (isNaN(page) || page < 1) page = defaultPage;
    if (isNaN(pageSize) || pageSize < 1) pageSize = defaultPageSize;
    if (pageSize > maxPageSize) pageSize = maxPageSize;

    return {
        page,
        pageSize,
        skip: (page - 1) * pageSize,
    };
}

export function createPaginationResult(
    page: number,
    pageSize: number,
    total: number
): PaginationResult {
    return {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
    };
}
