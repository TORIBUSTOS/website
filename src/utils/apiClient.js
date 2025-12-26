/**
 * A powerful HTTP client with built-in caching, automatic retries, and error handling.
 *
 * @class ApiClient
 * @description
 * ApiClient provides a robust interface for making HTTP requests with the following features:
 * - Automatic response caching for GET requests
 * - Exponential backoff retry mechanism
 * - Configurable timeout and headers
 * - Cache invalidation support
 * - Promise-based API
 *
 * @example
 * // Basic usage
 * const client = new ApiClient('https://api.example.com');
 * const data = await client.get('/users/123');
 *
 * @example
 * // Advanced configuration
 * const client = new ApiClient('https://api.example.com', {
 *   cacheTimeout: 600000,      // 10 minutes
 *   retryAttempts: 5,
 *   retryDelay: 2000,
 *   headers: {
 *     'Authorization': 'Bearer token123'
 *   }
 * });
 */
class ApiClient {
  /**
   * Creates a new ApiClient instance.
   *
   * @constructor
   * @param {string} baseURL - The base URL for all API requests (e.g., 'https://api.example.com')
   * @param {Object} [options={}] - Configuration options for the client
   * @param {number} [options.cacheTimeout=300000] - Cache expiration time in milliseconds (default: 5 minutes)
   * @param {Object} [options.headers={}] - Default headers to include in all requests
   * @param {number} [options.retryAttempts=3] - Number of retry attempts for failed requests
   * @param {number} [options.retryDelay=1000] - Initial delay between retries in milliseconds (uses exponential backoff)
   *
   * @example
   * const client = new ApiClient('https://api.example.com', {
   *   cacheTimeout: 600000,
   *   headers: { 'API-Key': 'your-api-key' },
   *   retryAttempts: 5
   * });
   */
  constructor(baseURL, options = {}) {
    this.baseURL = baseURL;
    this.cache = new Map();
    this.cacheTimeout = options.cacheTimeout || 300000;
    this.defaultHeaders = options.headers || {};
    this.retryAttempts = options.retryAttempts || 3;
    this.retryDelay = options.retryDelay || 1000;
  }

  /**
   * Makes an HTTP request to the specified endpoint.
   *
   * This is the core method that handles all HTTP requests. It includes automatic
   * caching for GET requests, retry logic with exponential backoff, and comprehensive
   * error handling.
   *
   * @async
   * @param {string} endpoint - The API endpoint path (will be appended to baseURL)
   * @param {Object} [options={}] - Request options
   * @param {string} [options.method='GET'] - HTTP method (GET, POST, PUT, DELETE, etc.)
   * @param {Object|string} [options.body] - Request body (will be JSON.stringify'd if object)
   * @param {Object} [options.headers={}] - Additional headers for this request
   * @param {Object} [options.params={}] - Query parameters (used for cache key generation)
   * @returns {Promise<Object>} The parsed JSON response data
   * @throws {Error} Throws an error if all retry attempts fail or if response is not ok
   *
   * @example
   * // GET request
   * const users = await client.request('/users');
   *
   * @example
   * // POST request with body
   * const newUser = await client.request('/users', {
   *   method: 'POST',
   *   body: { name: 'John Doe', email: 'john@example.com' }
   * });
   *
   * @example
   * // With custom headers
   * const data = await client.request('/protected', {
   *   headers: { 'X-Custom-Header': 'value' }
   * });
   */
  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const cacheKey = this._getCacheKey(url, options);

    if (options.method === 'GET' || !options.method) {
      const cached = this._getFromCache(cacheKey);
      if (cached) return cached;
    }

    const config = {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...this.defaultHeaders,
        ...options.headers,
      },
    };

    if (options.body && typeof options.body === 'object') {
      config.body = JSON.stringify(options.body);
    }

    let lastError;
    for (let attempt = 0; attempt < this.retryAttempts; attempt++) {
      try {
        const response = await fetch(url, config);

        if (!response.ok) {
          const error = new Error(`HTTP ${response.status}: ${response.statusText}`);
          error.status = response.status;
          error.response = response;
          throw error;
        }

        const data = await response.json();

        if (options.method === 'GET' || !options.method) {
          this._setCache(cacheKey, data);
        }

        return data;
      } catch (error) {
        lastError = error;
        if (attempt < this.retryAttempts - 1) {
          await this._sleep(this.retryDelay * Math.pow(2, attempt));
        }
      }
    }

    throw lastError;
  }

  /**
   * Performs a GET request to the specified endpoint.
   *
   * GET requests are automatically cached based on the URL and parameters.
   * Subsequent requests to the same endpoint will return cached data if available
   * and not expired.
   *
   * @async
   * @param {string} endpoint - The API endpoint path
   * @param {Object} [options={}] - Request options (headers, params, etc.)
   * @returns {Promise<Object>} The parsed JSON response data
   *
   * @example
   * const user = await client.get('/users/123');
   *
   * @example
   * // With query parameters (affects cache key)
   * const users = await client.get('/users', {
   *   params: { page: 1, limit: 10 }
   * });
   */
  async get(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'GET' });
  }

  /**
   * Performs a POST request to the specified endpoint.
   *
   * POST requests are not cached. The body will be automatically serialized
   * to JSON if it's an object.
   *
   * @async
   * @param {string} endpoint - The API endpoint path
   * @param {Object|string} body - The request body
   * @param {Object} [options={}] - Additional request options
   * @returns {Promise<Object>} The parsed JSON response data
   *
   * @example
   * const newUser = await client.post('/users', {
   *   name: 'Jane Doe',
   *   email: 'jane@example.com',
   *   role: 'admin'
   * });
   *
   * @example
   * // With custom headers
   * const result = await client.post('/data', { value: 123 }, {
   *   headers: { 'X-Request-ID': 'unique-id' }
   * });
   */
  async post(endpoint, body, options = {}) {
    return this.request(endpoint, { ...options, method: 'POST', body });
  }

  /**
   * Performs a PUT request to the specified endpoint.
   *
   * Typically used for updating existing resources. The body will be
   * automatically serialized to JSON if it's an object.
   *
   * @async
   * @param {string} endpoint - The API endpoint path
   * @param {Object|string} body - The request body
   * @param {Object} [options={}] - Additional request options
   * @returns {Promise<Object>} The parsed JSON response data
   *
   * @example
   * const updatedUser = await client.put('/users/123', {
   *   name: 'Jane Smith',
   *   email: 'jane.smith@example.com'
   * });
   */
  async put(endpoint, body, options = {}) {
    return this.request(endpoint, { ...options, method: 'PUT', body });
  }

  /**
   * Performs a DELETE request to the specified endpoint.
   *
   * @async
   * @param {string} endpoint - The API endpoint path
   * @param {Object} [options={}] - Request options
   * @returns {Promise<Object>} The parsed JSON response data
   *
   * @example
   * await client.delete('/users/123');
   *
   * @example
   * // With confirmation header
   * await client.delete('/users/123', {
   *   headers: { 'X-Confirm': 'true' }
   * });
   */
  async delete(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  }

  /**
   * Clears all cached responses.
   *
   * Use this method when you need to force fresh data for all subsequent requests,
   * such as after a user logs out or when you know the backend data has changed.
   *
   * @returns {void}
   *
   * @example
   * // Clear cache after user logout
   * client.clearCache();
   *
   * @example
   * // Clear cache before fetching critical updated data
   * client.clearCache();
   * const freshData = await client.get('/critical-data');
   */
  clearCache() {
    this.cache.clear();
  }

  /**
   * Invalidates specific cached entries based on a pattern or exact key.
   *
   * This method allows selective cache invalidation without clearing the entire cache.
   * You can provide either a string (for exact match) or a RegExp (for pattern matching).
   *
   * @param {string|RegExp} pattern - The cache key or pattern to invalidate
   * @returns {void}
   *
   * @example
   * // Invalidate a specific endpoint
   * client.invalidate('https://api.example.com/users/123:{}');
   *
   * @example
   * // Invalidate all user-related endpoints using RegExp
   * client.invalidate(/\/users\//);
   *
   * @example
   * // Invalidate all cached GET requests to /posts
   * client.invalidate(/\/posts/);
   */
  invalidate(pattern) {
    if (pattern instanceof RegExp) {
      for (const key of this.cache.keys()) {
        if (pattern.test(key)) {
          this.cache.delete(key);
        }
      }
    } else {
      this.cache.delete(pattern);
    }
  }

  /**
   * Generates a unique cache key for a request.
   *
   * @private
   * @param {string} url - The full request URL
   * @param {Object} options - Request options containing params
   * @returns {string} A unique cache key combining URL and parameters
   */
  _getCacheKey(url, options) {
    return `${url}:${JSON.stringify(options.params || {})}`;
  }

  /**
   * Retrieves data from cache if available and not expired.
   *
   * @private
   * @param {string} key - The cache key
   * @returns {Object|null} The cached data or null if not found/expired
   */
  _getFromCache(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() - entry.timestamp > this.cacheTimeout) {
      this.cache.delete(key);
      return null;
    }

    return entry.data;
  }

  /**
   * Stores data in cache with current timestamp.
   *
   * @private
   * @param {string} key - The cache key
   * @param {Object} data - The data to cache
   * @returns {void}
   */
  _setCache(key, data) {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
    });
  }

  /**
   * Delays execution for the specified duration.
   *
   * Used for implementing exponential backoff in retry logic.
   *
   * @private
   * @param {number} ms - Milliseconds to sleep
   * @returns {Promise<void>} A promise that resolves after the delay
   */
  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export default ApiClient;
