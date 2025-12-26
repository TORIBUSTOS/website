/**
 * Configuration options for ApiClient constructor
 */
export interface ApiClientOptions {
  /**
   * Cache expiration time in milliseconds
   * @default 300000 (5 minutes)
   */
  cacheTimeout?: number;

  /**
   * Default headers to include in all requests
   * @default {}
   */
  headers?: Record<string, string>;

  /**
   * Number of retry attempts for failed requests
   * @default 3
   */
  retryAttempts?: number;

  /**
   * Initial delay between retries in milliseconds (uses exponential backoff)
   * @default 1000
   */
  retryDelay?: number;
}

/**
 * Options for individual HTTP requests
 */
export interface RequestOptions {
  /**
   * HTTP method
   * @default 'GET'
   */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';

  /**
   * Request body (will be JSON.stringify'd if object)
   */
  body?: any;

  /**
   * Additional headers for this specific request
   */
  headers?: Record<string, string>;

  /**
   * Query parameters (used for cache key generation)
   */
  params?: Record<string, any>;
}

/**
 * Cache entry stored in the client's cache Map
 */
interface CacheEntry<T = any> {
  /**
   * The cached data
   */
  data: T;

  /**
   * Timestamp when the data was cached
   */
  timestamp: number;
}

/**
 * Custom error thrown by ApiClient with additional properties
 */
export interface ApiError extends Error {
  /**
   * HTTP status code
   */
  status: number;

  /**
   * The full Response object from fetch
   */
  response: Response;
}

/**
 * A powerful HTTP client with built-in caching, automatic retries, and error handling.
 *
 * @class ApiClient
 *
 * @example
 * ```typescript
 * const client = new ApiClient('https://api.example.com', {
 *   cacheTimeout: 600000,
 *   retryAttempts: 5,
 *   headers: { 'Authorization': 'Bearer token' }
 * });
 *
 * // Type-safe requests
 * interface User {
 *   id: number;
 *   name: string;
 *   email: string;
 * }
 *
 * const user = await client.get<User>('/users/123');
 * console.log(user.name); // TypeScript knows this is a string
 * ```
 */
export default class ApiClient {
  /**
   * The base URL for all API requests
   */
  readonly baseURL: string;

  /**
   * Internal cache Map storing responses
   */
  private cache: Map<string, CacheEntry>;

  /**
   * Cache expiration time in milliseconds
   */
  private cacheTimeout: number;

  /**
   * Default headers for all requests
   */
  public defaultHeaders: Record<string, string>;

  /**
   * Number of retry attempts for failed requests
   */
  private retryAttempts: number;

  /**
   * Initial delay between retries in milliseconds
   */
  private retryDelay: number;

  /**
   * Creates a new ApiClient instance.
   *
   * @param baseURL - The base URL for all API requests
   * @param options - Configuration options for the client
   *
   * @example
   * ```typescript
   * const client = new ApiClient('https://api.example.com', {
   *   cacheTimeout: 600000,
   *   headers: { 'API-Key': 'your-api-key' },
   *   retryAttempts: 5
   * });
   * ```
   */
  constructor(baseURL: string, options?: ApiClientOptions);

  /**
   * Makes an HTTP request to the specified endpoint.
   *
   * @template T - The expected response type
   * @param endpoint - The API endpoint path (will be appended to baseURL)
   * @param options - Request options
   * @returns Promise resolving to the parsed JSON response
   * @throws {ApiError} Throws an error if all retry attempts fail or if response is not ok
   *
   * @example
   * ```typescript
   * interface User { id: number; name: string; }
   * const user = await client.request<User>('/users/123');
   * ```
   */
  request<T = any>(endpoint: string, options?: RequestOptions): Promise<T>;

  /**
   * Performs a GET request to the specified endpoint.
   *
   * GET requests are automatically cached based on the URL and parameters.
   *
   * @template T - The expected response type
   * @param endpoint - The API endpoint path
   * @param options - Request options (headers, params, etc.)
   * @returns Promise resolving to the parsed JSON response
   *
   * @example
   * ```typescript
   * interface User { id: number; name: string; email: string; }
   * const user = await client.get<User>('/users/123');
   *
   * interface UsersResponse { users: User[]; total: number; }
   * const response = await client.get<UsersResponse>('/users', {
   *   params: { page: 1, limit: 10 }
   * });
   * ```
   */
  get<T = any>(endpoint: string, options?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;

  /**
   * Performs a POST request to the specified endpoint.
   *
   * @template T - The expected response type
   * @template B - The request body type
   * @param endpoint - The API endpoint path
   * @param body - The request body
   * @param options - Additional request options
   * @returns Promise resolving to the parsed JSON response
   *
   * @example
   * ```typescript
   * interface User { id: number; name: string; email: string; }
   * interface CreateUserBody { name: string; email: string; }
   *
   * const newUser = await client.post<User, CreateUserBody>('/users', {
   *   name: 'Jane Doe',
   *   email: 'jane@example.com'
   * });
   * ```
   */
  post<T = any, B = any>(
    endpoint: string,
    body: B,
    options?: Omit<RequestOptions, 'method' | 'body'>
  ): Promise<T>;

  /**
   * Performs a PUT request to the specified endpoint.
   *
   * @template T - The expected response type
   * @template B - The request body type
   * @param endpoint - The API endpoint path
   * @param body - The request body
   * @param options - Additional request options
   * @returns Promise resolving to the parsed JSON response
   *
   * @example
   * ```typescript
   * interface User { id: number; name: string; email: string; }
   * interface UpdateUserBody { name?: string; email?: string; }
   *
   * const updatedUser = await client.put<User, UpdateUserBody>('/users/123', {
   *   name: 'Jane Smith'
   * });
   * ```
   */
  put<T = any, B = any>(
    endpoint: string,
    body: B,
    options?: Omit<RequestOptions, 'method' | 'body'>
  ): Promise<T>;

  /**
   * Performs a DELETE request to the specified endpoint.
   *
   * @template T - The expected response type
   * @param endpoint - The API endpoint path
   * @param options - Request options
   * @returns Promise resolving to the parsed JSON response
   *
   * @example
   * ```typescript
   * interface DeleteResponse { success: boolean; }
   * const result = await client.delete<DeleteResponse>('/users/123');
   * ```
   */
  delete<T = any>(endpoint: string, options?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;

  /**
   * Clears all cached responses.
   *
   * @example
   * ```typescript
   * client.clearCache();
   * ```
   */
  clearCache(): void;

  /**
   * Invalidates specific cached entries based on a pattern or exact key.
   *
   * @param pattern - The cache key (string) or pattern (RegExp) to invalidate
   *
   * @example
   * ```typescript
   * // Invalidate a specific endpoint
   * client.invalidate('https://api.example.com/users/123:{}');
   *
   * // Invalidate all user-related endpoints
   * client.invalidate(/\/users\//);
   * ```
   */
  invalidate(pattern: string | RegExp): void;

  /**
   * Generates a unique cache key for a request.
   * @private
   */
  private _getCacheKey(url: string, options: RequestOptions): string;

  /**
   * Retrieves data from cache if available and not expired.
   * @private
   */
  private _getFromCache<T = any>(key: string): T | null;

  /**
   * Stores data in cache with current timestamp.
   * @private
   */
  private _setCache<T = any>(key: string, data: T): void;

  /**
   * Delays execution for the specified duration.
   * @private
   */
  private _sleep(ms: number): Promise<void>;
}

/**
 * Type guard to check if an error is an ApiError
 *
 * @param error - The error to check
 * @returns True if the error is an ApiError
 *
 * @example
 * ```typescript
 * try {
 *   await client.get('/users/123');
 * } catch (error) {
 *   if (isApiError(error)) {
 *     console.log('Status:', error.status);
 *     console.log('Response:', error.response);
 *   }
 * }
 * ```
 */
export function isApiError(error: any): error is ApiError;
