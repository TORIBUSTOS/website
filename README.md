# API Client Documentation

A powerful, production-ready HTTP client for JavaScript/TypeScript applications with built-in caching, automatic retries, and comprehensive error handling.

## Table of Contents

- [Features](#features)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Usage Examples](#usage-examples)
- [API Reference](#api-reference)
- [Cache Management](#cache-management)
- [Error Handling](#error-handling)
- [Best Practices](#best-practices)
- [Advanced Usage](#advanced-usage)

## Features

✨ **Automatic Caching** - GET requests are cached by default with configurable TTL
🔄 **Retry Logic** - Exponential backoff retry mechanism for failed requests
📝 **Type-Safe** - Full TypeScript support with detailed type definitions
🎯 **Simple API** - Clean, Promise-based interface for all HTTP methods
⚡ **Performance** - Efficient caching reduces unnecessary network requests
🛡️ **Error Handling** - Comprehensive error handling with detailed error objects

## Installation

```bash
npm install
```

## Quick Start

```javascript
import ApiClient from './src/utils/apiClient.js';

// Create a client instance
const client = new ApiClient('https://api.example.com');

// Make a GET request
const user = await client.get('/users/123');
console.log(user);

// Make a POST request
const newUser = await client.post('/users', {
  name: 'John Doe',
  email: 'john@example.com'
});
```

## Configuration

### Constructor Options

```javascript
const client = new ApiClient(baseURL, options);
```

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `baseURL` | `string` | *required* | Base URL for all API requests |
| `options.cacheTimeout` | `number` | `300000` | Cache expiration time in milliseconds (5 minutes) |
| `options.headers` | `Object` | `{}` | Default headers for all requests |
| `options.retryAttempts` | `number` | `3` | Number of retry attempts for failed requests |
| `options.retryDelay` | `number` | `1000` | Initial delay between retries in ms (uses exponential backoff) |

### Example Configuration

```javascript
const client = new ApiClient('https://api.example.com', {
  cacheTimeout: 600000,      // 10 minutes
  retryAttempts: 5,          // Retry up to 5 times
  retryDelay: 2000,          // Start with 2 second delay
  headers: {
    'Authorization': 'Bearer your-token-here',
    'X-API-Version': 'v1'
  }
});
```

## Usage Examples

### Basic HTTP Methods

#### GET Request

```javascript
// Simple GET
const users = await client.get('/users');

// GET with custom headers
const user = await client.get('/users/123', {
  headers: { 'X-Request-ID': 'unique-id' }
});

// GET is automatically cached
const cachedUser = await client.get('/users/123'); // Returns from cache
```

#### POST Request

```javascript
// Create a new resource
const newUser = await client.post('/users', {
  name: 'Jane Doe',
  email: 'jane@example.com',
  role: 'admin'
});

// POST with custom headers
const result = await client.post('/data',
  { value: 123 },
  { headers: { 'X-Idempotency-Key': 'unique-key' } }
);
```

#### PUT Request

```javascript
// Update an existing resource
const updatedUser = await client.put('/users/123', {
  name: 'Jane Smith',
  email: 'jane.smith@example.com'
});
```

#### DELETE Request

```javascript
// Delete a resource
await client.delete('/users/123');

// DELETE with confirmation header
await client.delete('/users/123', {
  headers: { 'X-Confirm': 'true' }
});
```

### Advanced Request Options

#### Using the Generic Request Method

```javascript
// Custom HTTP method
const response = await client.request('/custom-endpoint', {
  method: 'PATCH',
  body: { status: 'active' },
  headers: { 'X-Custom-Header': 'value' }
});
```

## API Reference

### Methods

#### `constructor(baseURL, options)`

Creates a new ApiClient instance.

```javascript
const client = new ApiClient('https://api.example.com', {
  cacheTimeout: 600000,
  retryAttempts: 3,
  retryDelay: 1000,
  headers: { 'Authorization': 'Bearer token' }
});
```

#### `get(endpoint, options)`

Performs a GET request with automatic caching.

```javascript
const data = await client.get('/endpoint', {
  headers: { /* custom headers */ },
  params: { /* query params for cache key */ }
});
```

#### `post(endpoint, body, options)`

Performs a POST request.

```javascript
const result = await client.post('/endpoint',
  { key: 'value' },
  { headers: { /* custom headers */ } }
);
```

#### `put(endpoint, body, options)`

Performs a PUT request.

```javascript
const result = await client.put('/endpoint', { key: 'value' });
```

#### `delete(endpoint, options)`

Performs a DELETE request.

```javascript
await client.delete('/endpoint');
```

#### `clearCache()`

Clears all cached responses.

```javascript
client.clearCache();
```

#### `invalidate(pattern)`

Invalidates specific cache entries.

```javascript
// Invalidate specific endpoint
client.invalidate('https://api.example.com/users/123:{}');

// Invalidate by pattern
client.invalidate(/\/users\//);
```

## Cache Management

### How Caching Works

- **Only GET requests are cached** - POST, PUT, DELETE are never cached
- **Cache key** - Generated from URL + query parameters
- **TTL** - Configurable via `cacheTimeout` option (default: 5 minutes)
- **Automatic expiration** - Expired entries are automatically removed

### Cache Examples

```javascript
// First request - hits the API
const user1 = await client.get('/users/123');

// Second request - returns from cache (within TTL)
const user2 = await client.get('/users/123');

// Clear all cache
client.clearCache();

// Now this hits the API again
const user3 = await client.get('/users/123');

// Selective invalidation
client.invalidate(/\/users\//); // Clear all user-related cache
```

### When to Clear Cache

```javascript
// After user logout
function logout() {
  client.clearCache();
  // ... logout logic
}

// After data mutation
async function updateUser(id, data) {
  await client.put(`/users/${id}`, data);
  client.invalidate(new RegExp(`/users/${id}`));
}

// Before critical operations
async function getCriticalData() {
  client.clearCache();
  return await client.get('/critical-data');
}
```

## Error Handling

### Error Object Structure

```javascript
try {
  await client.get('/endpoint');
} catch (error) {
  console.error(error.message);  // "HTTP 404: Not Found"
  console.error(error.status);   // 404
  console.error(error.response); // Full Response object
}
```

### Handling Different Error Scenarios

```javascript
try {
  const data = await client.get('/users/123');
} catch (error) {
  if (error.status === 404) {
    console.error('User not found');
  } else if (error.status === 401) {
    console.error('Unauthorized - please login');
  } else if (error.status >= 500) {
    console.error('Server error - retries exhausted');
  } else {
    console.error('Request failed:', error.message);
  }
}
```

### Retry Behavior

The client automatically retries failed requests with exponential backoff:

- **Attempt 1**: Immediate
- **Attempt 2**: Wait `retryDelay` ms (default: 1000ms)
- **Attempt 3**: Wait `retryDelay * 2` ms (default: 2000ms)
- **Attempt 4**: Wait `retryDelay * 4` ms (default: 4000ms)

```javascript
// Configure retry behavior
const client = new ApiClient('https://api.example.com', {
  retryAttempts: 5,    // Retry up to 5 times
  retryDelay: 2000     // Start with 2 second delay
});
```

## Best Practices

### 1. Create a Singleton Instance

```javascript
// apiService.js
import ApiClient from './utils/apiClient.js';

const apiClient = new ApiClient(process.env.API_BASE_URL, {
  cacheTimeout: 600000,
  headers: {
    'Authorization': `Bearer ${getAuthToken()}`
  }
});

export default apiClient;
```

### 2. Handle Authentication

```javascript
// Update headers when auth token changes
function setAuthToken(token) {
  client.defaultHeaders['Authorization'] = `Bearer ${token}`;
  client.clearCache(); // Clear cache when auth changes
}
```

### 3. Use Cache Invalidation After Mutations

```javascript
async function updateUser(userId, data) {
  const result = await client.put(`/users/${userId}`, data);

  // Invalidate related cache entries
  client.invalidate(new RegExp(`/users/${userId}`));
  client.invalidate(/\/users$/); // Also clear user list cache

  return result;
}
```

### 4. Implement Request Interceptors Pattern

```javascript
class AuthenticatedApiClient extends ApiClient {
  async request(endpoint, options = {}) {
    // Add auth token before each request
    const token = getAuthToken();
    if (token) {
      options.headers = {
        ...options.headers,
        'Authorization': `Bearer ${token}`
      };
    }

    try {
      return await super.request(endpoint, options);
    } catch (error) {
      if (error.status === 401) {
        // Handle token expiration
        await refreshToken();
        return await super.request(endpoint, options);
      }
      throw error;
    }
  }
}
```

### 5. Type-Safe API Layer

```javascript
// userApi.js
import apiClient from './apiService.js';

export const userApi = {
  getUser: (id) => apiClient.get(`/users/${id}`),

  listUsers: (page = 1, limit = 10) =>
    apiClient.get('/users', { params: { page, limit } }),

  createUser: (userData) => apiClient.post('/users', userData),

  updateUser: (id, userData) => apiClient.put(`/users/${id}`, userData),

  deleteUser: (id) => apiClient.delete(`/users/${id}`)
};

// Usage
const user = await userApi.getUser(123);
```

## Advanced Usage

### Custom Cache Key Strategy

```javascript
// Extend the class to customize cache key generation
class CustomApiClient extends ApiClient {
  _getCacheKey(url, options) {
    // Include custom headers in cache key
    const headerKey = options.headers?.['X-Custom-Header'] || '';
    return `${url}:${headerKey}:${JSON.stringify(options.params || {})}`;
  }
}
```

### Monitoring Cache Performance

```javascript
class MonitoredApiClient extends ApiClient {
  _getFromCache(key) {
    const result = super._getFromCache(key);
    if (result) {
      console.log('Cache hit:', key);
    } else {
      console.log('Cache miss:', key);
    }
    return result;
  }
}
```

### Request/Response Logging

```javascript
class LoggingApiClient extends ApiClient {
  async request(endpoint, options = {}) {
    console.log(`[API] ${options.method || 'GET'} ${endpoint}`);
    const startTime = Date.now();

    try {
      const result = await super.request(endpoint, options);
      console.log(`[API] Success in ${Date.now() - startTime}ms`);
      return result;
    } catch (error) {
      console.error(`[API] Error in ${Date.now() - startTime}ms:`, error.message);
      throw error;
    }
  }
}
```

## TypeScript Usage

See `src/utils/apiClient.d.ts` for full type definitions.

```typescript
import ApiClient from './utils/apiClient';

interface User {
  id: number;
  name: string;
  email: string;
}

const client = new ApiClient('https://api.example.com');

// Type-safe requests
const user = await client.get<User>('/users/123');
console.log(user.name); // TypeScript knows this is a string
```

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
