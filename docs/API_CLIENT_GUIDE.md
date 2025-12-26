# API Client - Comprehensive Guide

This guide provides detailed information about the ApiClient utility, including advanced usage patterns, caching strategies, and migration tips.

## Architecture Overview

The ApiClient is built on top of the native `fetch` API and provides three main capabilities:

1. **Smart Caching**: Automatic caching of GET requests with configurable TTL
2. **Retry Logic**: Exponential backoff for failed requests
3. **Error Handling**: Structured error objects with HTTP status codes

## Caching Strategy

### How It Works

The caching mechanism is designed to reduce unnecessary network requests while ensuring data freshness:

```
┌─────────────┐
│   Request   │
└──────┬──────┘
       │
       ▼
   Is GET?  ──No──→  Skip cache
       │
      Yes
       │
       ▼
  Cache Key = URL + params
       │
       ▼
   In cache? ──No──→  Fetch from API ──→ Store in cache
       │
      Yes
       │
       ▼
   Expired?  ──Yes──→ Fetch from API ──→ Update cache
       │
       No
       │
       ▼
  Return cached data
```

### Cache Key Generation

Cache keys are generated using:
- Full URL (baseURL + endpoint)
- Query parameters (from `options.params`)

```javascript
// These will have DIFFERENT cache keys:
client.get('/users', { params: { page: 1 } });
client.get('/users', { params: { page: 2 } });

// These will have the SAME cache key:
client.get('/users/123');
client.get('/users/123');
```

### Cache TTL and Expiration

```javascript
const client = new ApiClient('https://api.example.com', {
  cacheTimeout: 600000  // 10 minutes
});

// Request at T=0: Fetches from API, stores in cache
const data1 = await client.get('/users');

// Request at T=5min: Returns from cache
const data2 = await client.get('/users');

// Request at T=11min: Cache expired, fetches from API
const data3 = await client.get('/users');
```

## Retry Mechanism

### Exponential Backoff

The client uses exponential backoff to avoid overwhelming servers:

```
Attempt 1: Immediate
           ↓ (fails)
Attempt 2: Wait retryDelay ms
           ↓ (fails)
Attempt 3: Wait retryDelay * 2 ms
           ↓ (fails)
Attempt 4: Wait retryDelay * 4 ms
```

### Example

```javascript
const client = new ApiClient('https://api.example.com', {
  retryAttempts: 4,
  retryDelay: 1000
});

// Timeline for a failing request:
// T=0ms: Attempt 1 (immediate)
// T=1000ms: Attempt 2 (wait 1s)
// T=3000ms: Attempt 3 (wait 2s)
// T=7000ms: Attempt 4 (wait 4s)
// T=7000ms+: Throw error
```

### What Gets Retried

The retry mechanism applies to:
- Network failures (connection refused, timeout)
- 5xx server errors
- Any error thrown during the request

The retry mechanism does NOT apply to:
- 4xx client errors (bad request, unauthorized, etc.)
  - These are immediately thrown without retry

## Error Handling Patterns

### Error Object Structure

```typescript
interface ApiError extends Error {
  message: string;  // "HTTP 404: Not Found"
  status: number;   // 404
  response: Response;  // Full fetch Response object
}
```

### Handling Specific Errors

```javascript
async function fetchUser(id) {
  try {
    return await client.get(`/users/${id}`);
  } catch (error) {
    // Handle specific HTTP status codes
    switch (error.status) {
      case 400:
        throw new Error('Invalid user ID provided');
      case 401:
        // Redirect to login
        window.location.href = '/login';
        break;
      case 404:
        return null; // User not found
      case 429:
        // Rate limited - wait and retry manually
        await sleep(60000);
        return fetchUser(id);
      case 500:
      case 502:
      case 503:
        // Server error - already retried
        throw new Error('Server is temporarily unavailable');
      default:
        throw error;
    }
  }
}
```

### Global Error Handler

```javascript
class ErrorHandlingClient extends ApiClient {
  async request(endpoint, options = {}) {
    try {
      return await super.request(endpoint, options);
    } catch (error) {
      // Log all errors
      console.error('[API Error]', {
        endpoint,
        status: error.status,
        message: error.message,
        timestamp: new Date().toISOString()
      });

      // Handle authentication errors globally
      if (error.status === 401) {
        this.clearCache();
        await this.refreshAuthToken();
        return super.request(endpoint, options);
      }

      // Re-throw for caller to handle
      throw error;
    }
  }
}
```

## Advanced Patterns

### Pattern 1: Request Deduplication

Prevent multiple identical requests from running simultaneously:

```javascript
class DeduplicatedClient extends ApiClient {
  constructor(baseURL, options) {
    super(baseURL, options);
    this.pendingRequests = new Map();
  }

  async request(endpoint, options = {}) {
    const key = `${endpoint}:${JSON.stringify(options)}`;

    // Return existing promise if request is in flight
    if (this.pendingRequests.has(key)) {
      return this.pendingRequests.get(key);
    }

    // Create new promise and store it
    const promise = super.request(endpoint, options)
      .finally(() => this.pendingRequests.delete(key));

    this.pendingRequests.set(key, promise);
    return promise;
  }
}

// Usage:
const client = new DeduplicatedClient('https://api.example.com');

// Both requests will use the same underlying fetch
const [user1, user2] = await Promise.all([
  client.get('/users/123'),
  client.get('/users/123')
]);
```

### Pattern 2: Request Queue

Rate-limit requests to avoid overwhelming the API:

```javascript
class QueuedClient extends ApiClient {
  constructor(baseURL, options) {
    super(baseURL, options);
    this.queue = [];
    this.activeRequests = 0;
    this.maxConcurrent = options.maxConcurrent || 5;
  }

  async request(endpoint, options = {}) {
    // Wait for available slot
    while (this.activeRequests >= this.maxConcurrent) {
      await new Promise(resolve => {
        this.queue.push(resolve);
      });
    }

    this.activeRequests++;

    try {
      return await super.request(endpoint, options);
    } finally {
      this.activeRequests--;

      // Process next in queue
      if (this.queue.length > 0) {
        const next = this.queue.shift();
        next();
      }
    }
  }
}
```

### Pattern 3: Response Transformation

Automatically transform API responses:

```javascript
class TransformingClient extends ApiClient {
  constructor(baseURL, options) {
    super(baseURL, options);
    this.transformers = options.transformers || {};
  }

  async request(endpoint, options = {}) {
    const data = await super.request(endpoint, options);

    // Apply transformer if available
    const transformer = this.transformers[endpoint];
    return transformer ? transformer(data) : data;
  }
}

// Usage:
const client = new TransformingClient('https://api.example.com', {
  transformers: {
    '/users': (data) => data.map(user => ({
      ...user,
      fullName: `${user.firstName} ${user.lastName}`,
      createdAt: new Date(user.createdAt)
    }))
  }
});
```

### Pattern 4: Optimistic Updates

Update UI immediately, rollback on failure:

```javascript
async function optimisticUpdate(itemId, newData, updateUI, rollbackUI) {
  // Update UI immediately
  updateUI(newData);

  try {
    // Send request to server
    const result = await client.put(`/items/${itemId}`, newData);
    return result;
  } catch (error) {
    // Rollback UI on failure
    rollbackUI();
    throw error;
  }
}

// Usage in React:
function TodoItem({ todo }) {
  const [item, setItem] = useState(todo);

  const toggleComplete = async () => {
    const newState = { ...item, completed: !item.completed };

    await optimisticUpdate(
      item.id,
      newState,
      setItem,          // Update UI
      () => setItem(item)  // Rollback on error
    );
  };
}
```

## Performance Optimization

### 1. Selective Caching

```javascript
// Don't cache frequently changing data
const liveData = await client.request('/live-feed', {
  method: 'GET'
  // Could add cache: false option if extended
});

// Do cache relatively static data
const config = await client.get('/config');
```

### 2. Cache Warming

```javascript
// Preload critical data on app start
async function warmCache() {
  const client = new ApiClient('https://api.example.com');

  await Promise.all([
    client.get('/config'),
    client.get('/user/profile'),
    client.get('/app/metadata')
  ]);

  return client;
}

// Use warmed client throughout app
const client = await warmCache();
```

### 3. Cache Partitioning

```javascript
// Use multiple clients for different cache strategies
const shortCacheClient = new ApiClient('https://api.example.com', {
  cacheTimeout: 60000  // 1 minute
});

const longCacheClient = new ApiClient('https://api.example.com', {
  cacheTimeout: 3600000  // 1 hour
});

// Frequently changing data
const timeline = await shortCacheClient.get('/timeline');

// Rarely changing data
const staticData = await longCacheClient.get('/static-data');
```

## Testing

### Mocking the ApiClient

```javascript
// __mocks__/apiClient.js
export default class MockApiClient {
  constructor(baseURL, options = {}) {
    this.baseURL = baseURL;
    this.mockData = new Map();
  }

  setMockData(endpoint, data) {
    this.mockData.set(endpoint, data);
  }

  async get(endpoint) {
    if (this.mockData.has(endpoint)) {
      return this.mockData.get(endpoint);
    }
    throw new Error(`No mock data for ${endpoint}`);
  }

  async post(endpoint, body) {
    return { success: true, ...body };
  }
}

// test.js
import ApiClient from '../apiClient';

jest.mock('../apiClient');

test('fetches user data', async () => {
  const client = new ApiClient('https://api.example.com');
  client.setMockData('/users/123', { id: 123, name: 'John' });

  const user = await client.get('/users/123');
  expect(user.name).toBe('John');
});
```

## Migration Guide

### From fetch

```javascript
// Before: Using fetch directly
const response = await fetch('https://api.example.com/users');
const users = await response.json();

// After: Using ApiClient
const client = new ApiClient('https://api.example.com');
const users = await client.get('/users');
```

### From axios

```javascript
// Before: Using axios
import axios from 'axios';

const axiosInstance = axios.create({
  baseURL: 'https://api.example.com',
  headers: { 'Authorization': 'Bearer token' }
});

const response = await axiosInstance.get('/users');
const users = response.data;

// After: Using ApiClient
import ApiClient from './utils/apiClient';

const client = new ApiClient('https://api.example.com', {
  headers: { 'Authorization': 'Bearer token' }
});

const users = await client.get('/users');
```

## Troubleshooting

### Issue: Cache not working

**Problem**: Data seems to always fetch from API

**Solutions**:
1. Ensure you're using GET requests (only GET is cached)
2. Check if cache timeout is too short
3. Verify cache keys are consistent (params order matters)

```javascript
// Won't use cache (different params order creates different keys)
await client.get('/users', { params: { page: 1, limit: 10 } });
await client.get('/users', { params: { limit: 10, page: 1 } });

// Solution: Normalize params
function normalizeParams(params) {
  const sorted = {};
  Object.keys(params).sort().forEach(key => {
    sorted[key] = params[key];
  });
  return sorted;
}
```

### Issue: Requests not retrying

**Problem**: Requests fail immediately without retries

**Check**:
1. Verify `retryAttempts > 0`
2. Check if errors are 4xx (not retried by design)
3. Look for errors in retry logic

```javascript
// Debug retry behavior
class DebugClient extends ApiClient {
  async _sleep(ms) {
    console.log(`Retrying after ${ms}ms`);
    return super._sleep(ms);
  }
}
```

## Best Practices Summary

✅ **Do**:
- Use a single client instance per API (singleton pattern)
- Clear cache after authentication changes
- Invalidate specific cache entries after mutations
- Use TypeScript for type safety
- Handle errors appropriately for your use case

❌ **Don't**:
- Create new client instances for every request
- Cache POST/PUT/DELETE requests
- Ignore error handling
- Set cache timeout too high for dynamic data
- Expose API keys in client-side code

## Further Reading

- [Fetch API Documentation](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)
- [HTTP Status Codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status)
- [REST API Best Practices](https://restfulapi.net/)
- [Exponential Backoff](https://en.wikipedia.org/wiki/Exponential_backoff)
