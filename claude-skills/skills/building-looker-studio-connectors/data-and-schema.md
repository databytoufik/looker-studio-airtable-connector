# Data & Schema Patterns

How to define schemas, map field types, fetch data, handle pagination, and cache results in Looker Studio community connectors.

## Schema (getSchema / getFields)

### Field Builder

```javascript
function getFields(configParams) {
  var fields = cc.getFields();
  var types = cc.FieldType;
  var aggregations = cc.AggregationType;

  // Dimensions (categorical, text, dates)
  fields.newDimension()
    .setId('record_id')
    .setName('Record ID')
    .setType(types.TEXT);

  fields.newDimension()
    .setId('created_date')
    .setName('Created Date')
    .setType(types.YEAR_MONTH_DAY);

  // Metrics (numeric, aggregatable)
  fields.newMetric()
    .setId('revenue')
    .setName('Revenue')
    .setType(types.CURRENCY_USD)
    .setAggregation(aggregations.SUM);

  // Set defaults (shown when user first adds the data source)
  fields.setDefaultDimension('created_date');
  fields.setDefaultMetric('revenue');

  return fields;
}

function getSchema(request) {
  return { schema: getFields(request.configParams).build() };
}
```

### Dynamic Schema (from API Metadata)

When your API provides field metadata, build the schema dynamically:

```javascript
function getFields(configParams) {
  var fields = cc.getFields();
  var types = cc.FieldType;
  var aggregations = cc.AggregationType;

  // Fetch field definitions from API
  var fieldMeta = fetchFieldMetadata(configParams);

  // Map each API field to a Looker Studio field
  var fieldIds = Object.keys(fieldMeta);
  for (var i = 0; i < fieldIds.length; i++) {
    var id = fieldIds[i];
    var meta = fieldMeta[id];
    var lookerType = mapFieldType(meta.type, meta.options);

    if (lookerType === null) continue; // Skip unmappable fields

    if (isNumericType(meta.type)) {
      fields.newMetric()
        .setId(id)
        .setName(meta.name)
        .setType(lookerType)
        .setAggregation(aggregations.SUM);
    } else {
      fields.newDimension()
        .setId(id)
        .setName(meta.name)
        .setType(lookerType);
    }
  }

  return fields;
}
```

### Field ID Rules

- **No spaces allowed**: Field IDs with spaces cause "Invalid field name" errors in Looker Studio
- **Use API-native IDs**: If your API has unique field IDs (e.g., `fld_abc123`), use those
- **Use snake_case**: If you need to create IDs from display names, convert to snake_case
- **Field names can have spaces**: `.setName('My Field Name')` supports any characters

```javascript
// GOOD: API ID as field ID, display name as field name
fields.newDimension()
  .setId('fld_abc123')       // No spaces, unique
  .setName('Due Date');       // Human-readable display name

// GOOD: snake_case ID
fields.newDimension()
  .setId('due_date')
  .setName('Due Date');

// BAD: Space in field ID
fields.newDimension()
  .setId('Due Date')          // Will cause errors!
  .setName('Due Date');
```

### Field Methods

| Method                              | Description                                      |
|-------------------------------------|--------------------------------------------------|
| `.setId(string)`                    | Unique ID (used in getData request/response)     |
| `.setName(string)`                  | Display name shown to user                       |
| `.setDescription(string)`           | Field description (tooltip)                      |
| `.setType(FieldType)`               | Semantic/field type                              |
| `.setAggregation(AggregationType)`  | Default aggregation (metrics only)               |
| `.setGroup(string)`                 | Group label for organizing fields                |
| `.setIsHidden(bool)`               | Hide from user but available for formulas        |
| `.setFormula(string)`               | Calculated field formula                         |

### Fields Collection Methods

| Method                          | Returns    | Description                              |
|---------------------------------|------------|------------------------------------------|
| `.build()`                      | `Object[]` | Returns array of built field objects      |
| `.asArray()`                    | `Field[]`  | Returns array of Field objects            |
| `.forIds(string[])`             | `Fields`   | Returns subset matching given IDs         |
| `.getFieldById(string)`         | `Field`    | Returns single field by ID               |
| `.setDefaultDimension(string)`  | `void`     | Set default dimension by ID              |
| `.setDefaultMetric(string)`     | `void`     | Set default metric by ID                 |

## Field Types

### Complete Field Type Reference

#### Date/Time Types

| FieldType                    | Format Example       | Use For                        |
|------------------------------|----------------------|--------------------------------|
| `YEAR_MONTH_DAY`             | `"20240115"`         | Dates (no time)                |
| `YEAR_MONTH_DAY_HOUR`        | `"2024011514"`       | Dates with hour               |
| `YEAR_MONTH_DAY_SECOND`      | `"20240115143025"`   | Full datetime                  |
| `YEAR`                       | `"2024"`             | Year only                      |
| `YEAR_MONTH`                 | `"202401"`           | Year + month                   |
| `YEAR_QUARTER`               | `"2024Q1"`           | Year + quarter                 |

**Date formatting helper:**
```javascript
// ISO date "2024-01-15" → "20240115"
function formatDate(dateStr) {
  if (!dateStr) return '';
  return dateStr.substring(0, 10).replace(/-/g, '');
}

// ISO datetime "2024-01-15T14:30:25Z" → "20240115143025"
function formatDatetime(datetimeStr) {
  if (!datetimeStr) return '';
  try {
    var d = new Date(datetimeStr);
    if (isNaN(d.getTime())) return '';
    var year = d.getUTCFullYear();
    var month = padZero(d.getUTCMonth() + 1);
    var day = padZero(d.getUTCDate());
    var hours = padZero(d.getUTCHours());
    var minutes = padZero(d.getUTCMinutes());
    var seconds = padZero(d.getUTCSeconds());
    return '' + year + month + day + hours + minutes + seconds;
  } catch (e) {
    return '';
  }
}

function padZero(n) {
  return n < 10 ? '0' + n : '' + n;
}
```

#### General Types

| FieldType    | Data Type | Use For                                |
|--------------|-----------|----------------------------------------|
| `TEXT`       | String    | Names, descriptions, categories        |
| `NUMBER`     | Number    | Counts, quantities, generic numbers    |
| `BOOLEAN`    | Boolean   | True/false flags                       |
| `PERCENT`    | Number    | Percentages (0.0 to 1.0 in data)      |
| `URL`        | String    | Links                                  |
| `IMAGE`      | String    | Image URLs                             |

#### Currency Types

| FieldType        | Currency           |
|------------------|--------------------|
| `CURRENCY_USD`   | US Dollar          |
| `CURRENCY_EUR`   | Euro               |
| `CURRENCY_GBP`   | British Pound      |
| `CURRENCY_JPY`   | Japanese Yen       |
| `CURRENCY_CAD`   | Canadian Dollar    |
| `CURRENCY_AUD`   | Australian Dollar  |
| `CURRENCY_CHF`   | Swiss Franc        |
| `CURRENCY_INR`   | Indian Rupee       |
| `CURRENCY_BRL`   | Brazilian Real     |
| `CURRENCY_KRW`   | Korean Won         |
| ...              | (62 total)         |

#### Geographic Types

| FieldType              | Use For              |
|------------------------|----------------------|
| `COUNTRY`              | Country names        |
| `COUNTRY_CODE`         | ISO country codes    |
| `REGION`               | State/province names |
| `CITY`                 | City names           |
| `LATITUDE_LONGITUDE`   | `"lat,lng"` pairs    |

### Aggregation Types

| AggregationType  | Description                       |
|------------------|-----------------------------------|
| `SUM`            | Sum values                        |
| `AVG`            | Average values                    |
| `COUNT`          | Count rows                        |
| `COUNT_DISTINCT` | Count unique values               |
| `MAX`            | Maximum value                     |
| `MIN`            | Minimum value                     |
| `NO_AGGREGATION` | No aggregation                    |
| `AUTO`           | Looker Studio decides             |

### Dimension vs Metric

- **Dimensions**: Categories, labels, dates, IDs. Used for grouping and filtering. Created with `fields.newDimension()`
- **Metrics**: Numbers that can be aggregated (summed, averaged, etc.). Created with `fields.newMetric()`

```javascript
// Dimension examples
fields.newDimension().setId('name').setName('Name').setType(types.TEXT);
fields.newDimension().setId('date').setName('Date').setType(types.YEAR_MONTH_DAY);
fields.newDimension().setId('country').setName('Country').setType(types.COUNTRY);
fields.newDimension().setId('is_active').setName('Active').setType(types.BOOLEAN);

// Metric examples
fields.newMetric().setId('revenue').setName('Revenue').setType(types.CURRENCY_USD).setAggregation(aggregations.SUM);
fields.newMetric().setId('sessions').setName('Sessions').setType(types.NUMBER).setAggregation(aggregations.SUM);
fields.newMetric().setId('conversion_rate').setName('Conversion Rate').setType(types.PERCENT).setAggregation(aggregations.AVG);
```

## getData Pattern

### Basic Structure

```javascript
function getData(request) {
  var configParams = request.configParams;

  // 1. Get requested fields
  var requestedFieldIds = request.fields.map(function(f) { return f.name; });
  var requestedFields = getFields(configParams).forIds(requestedFieldIds);

  // 2. Fetch data from API
  var records = fetchAllRecords(configParams);

  // 3. Build rows (values must match requested field order)
  var rows = records.map(function(record) {
    var values = [];
    requestedFields.asArray().forEach(function(field) {
      values.push(convertValue(record, field));
    });
    return { values: values };
  });

  // 4. Return response
  return {
    schema: requestedFields.build(),
    rows: rows,
    filtersApplied: false
  };
}
```

### Value Conversion

Map API values to Looker Studio-compatible formats:

```javascript
function convertValue(record, field) {
  var id = field.getId();
  var rawValue = record[id];

  // Handle null/undefined based on field type
  if (rawValue === null || rawValue === undefined) {
    switch (field.getType()) {
      case cc.FieldType.NUMBER:
      case cc.FieldType.PERCENT:
      case cc.FieldType.CURRENCY_USD:
        return 0;
      case cc.FieldType.BOOLEAN:
        return false;
      default:
        return '';
    }
  }

  // Type-specific conversions
  switch (field.getType()) {
    case cc.FieldType.YEAR_MONTH_DAY:
      return formatDate(rawValue);
    case cc.FieldType.YEAR_MONTH_DAY_SECOND:
      return formatDatetime(rawValue);
    case cc.FieldType.BOOLEAN:
      return rawValue === true;
    case cc.FieldType.NUMBER:
    case cc.FieldType.PERCENT:
      return typeof rawValue === 'number' ? rawValue : 0;
    default:
      return String(rawValue);
  }
}
```

### Null Value Rules

Looker Studio displays raw `null` if you don't handle it. Always return typed defaults:

| Looker Type    | Null → Return | Why                                    |
|----------------|---------------|----------------------------------------|
| TEXT           | `''`          | Empty string displays as blank         |
| NUMBER         | `0`           | Avoids "null" text in numeric fields   |
| BOOLEAN        | `false`       | Avoids "null" text in boolean fields   |
| PERCENT        | `0`           | Same as number                         |
| CURRENCY_*     | `0`           | Same as number                         |
| DATE types     | `''`          | Empty string displays as blank         |

**Special case - Checkboxes/Booleans:**
Some APIs (like Airtable) return `null` for unchecked checkboxes instead of `false`. Handle this before generic null handling:

```javascript
// Check for boolean null BEFORE generic null handler
if (fieldType === 'checkbox' && (rawValue === null || rawValue === undefined)) {
  return false;
}

// Generic null handler
if (rawValue === null || rawValue === undefined) {
  return '';
}
```

### Array/Multi-Value Fields

When API returns arrays (multi-select, tags, linked records), join them:

```javascript
if (Array.isArray(rawValue)) {
  return rawValue.join(', ');
}
```

### Nested Object Fields

When API returns objects (user objects, addresses):

```javascript
// User object: { name: "John", email: "john@example.com" }
if (typeof rawValue === 'object' && rawValue !== null) {
  return rawValue.name || rawValue.email || JSON.stringify(rawValue);
}
```

## Pagination

### Offset-Based Pagination

```javascript
function fetchAllRecords(configParams) {
  var allRecords = [];
  var offset = null;
  var baseUrl = 'https://api.example.com/v1/records';

  do {
    var url = baseUrl + '?limit=100';
    if (offset) {
      url += '&offset=' + encodeURIComponent(offset);
    }

    var result = apiFetch_(url);
    allRecords = allRecords.concat(result.records || []);
    offset = result.offset || null;

  } while (offset);

  return allRecords;
}
```

### Page-Based Pagination

```javascript
function fetchAllRecords(configParams) {
  var allRecords = [];
  var page = 1;
  var hasMore = true;

  while (hasMore) {
    var url = 'https://api.example.com/v1/records?page=' + page + '&per_page=100';
    var result = apiFetch_(url);

    allRecords = allRecords.concat(result.data || []);
    hasMore = result.has_more === true;
    page++;

    // Rate limit protection
    if (hasMore) Utilities.sleep(100);
  }

  return allRecords;
}
```

### Cursor-Based Pagination

```javascript
function fetchAllRecords(configParams) {
  var allRecords = [];
  var cursor = null;

  do {
    var url = 'https://api.example.com/v1/records?limit=100';
    if (cursor) {
      url += '&cursor=' + encodeURIComponent(cursor);
    }

    var result = apiFetch_(url);
    allRecords = allRecords.concat(result.data || []);
    cursor = result.next_cursor || null;

    if (cursor) Utilities.sleep(100);
  } while (cursor);

  return allRecords;
}
```

## Rate Limiting & Retry

### Exponential Backoff

```javascript
function apiFetch_(url) {
  var token = getToken_();
  var maxRetries = 3;

  for (var attempt = 0; attempt <= maxRetries; attempt++) {
    var response = UrlFetchApp.fetch(url, {
      headers: { 'Authorization': 'Bearer ' + token },
      muteHttpExceptions: true
    });

    var code = response.getResponseCode();

    if (code === 200) {
      return JSON.parse(response.getContentText());
    }

    // Rate limited - wait and retry
    if (code === 429 && attempt < maxRetries) {
      var waitMs = Math.pow(2, attempt + 1) * 1000; // 2s, 4s, 8s
      Utilities.sleep(waitMs);
      continue;
    }

    // Auth errors
    if (code === 401) {
      cc.newUserError()
        .setText('Invalid or expired token. Please reconnect.')
        .setDebugText('HTTP 401: ' + response.getContentText())
        .throwException();
    }

    if (code === 403) {
      cc.newUserError()
        .setText('Access denied. Check your token permissions.')
        .setDebugText('HTTP 403: ' + response.getContentText())
        .throwException();
    }

    // Other errors
    cc.newUserError()
      .setText('API error (HTTP ' + code + '). Please try again.')
      .setDebugText('URL: ' + url + ' | Response: ' + response.getContentText())
      .throwException();
  }
}
```

## Caching

### Basic Cache Pattern

```javascript
function getFieldMetadata(configParams) {
  var cacheKey = 'fields_' + configParams.projectId;
  var cache = CacheService.getUserCache();
  var cached = cache.get(cacheKey);

  if (cached) {
    return JSON.parse(cached);
  }

  // Fetch from API
  var metadata = fetchFieldsFromAPI(configParams);

  // Cache for 10 minutes
  var jsonString = JSON.stringify(metadata);
  if (jsonString.length < 100000) {  // 100KB limit
    cache.put(cacheKey, jsonString, 600);
  }

  return metadata;
}
```

### Cache Key Versioning

When you change the format of cached data, version the key to force cache miss:

```javascript
// v1: cached by field name
var cacheKey = 'fields_' + configParams.tableId;

// v2: cached by field ID (after changing the data structure)
var cacheKey = 'fv2_' + configParams.tableId;
```

### Cache Limits

| Constraint           | Limit                                      |
|----------------------|--------------------------------------------|
| Max key length       | 250 characters                             |
| Max value per key    | 100 KB                                     |
| Max expiration       | 21,600 seconds (6 hours)                   |
| Default expiration   | 600 seconds (10 minutes)                   |
| Max items            | 1,000                                      |

### Chunked Caching (Large Data)

When data exceeds 100KB, split across multiple keys:

```javascript
function putLargeData(cache, baseKey, data, expiration) {
  var jsonString = JSON.stringify(data);
  var chunkSize = 90000;
  var numChunks = Math.ceil(jsonString.length / chunkSize);

  cache.put(baseKey + '_chunks', String(numChunks), expiration);
  for (var i = 0; i < numChunks; i++) {
    var chunk = jsonString.substring(i * chunkSize, (i + 1) * chunkSize);
    cache.put(baseKey + '_' + i, chunk, expiration);
  }
}

function getLargeData(cache, baseKey) {
  var numChunks = cache.get(baseKey + '_chunks');
  if (numChunks === null) return null;

  numChunks = parseInt(numChunks, 10);
  var keys = [];
  for (var i = 0; i < numChunks; i++) {
    keys.push(baseKey + '_' + i);
  }

  var chunks = cache.getAll(keys);
  var jsonString = '';
  for (var i = 0; i < numChunks; i++) {
    if (!chunks[baseKey + '_' + i]) return null; // Partial cache miss
    jsonString += chunks[baseKey + '_' + i];
  }

  return JSON.parse(jsonString);
}
```

## Date Range Support

When `config.setDateRangeRequired(true)` is set:

```javascript
function getData(request) {
  if (request.dateRange) {
    var startDate = request.dateRange.startDate; // "2024-01-01"
    var endDate = request.dateRange.endDate;     // "2024-01-31"

    // Pass to API
    var url = apiBase + '?start=' + startDate + '&end=' + endDate;
  }
  // ...
}
```

## Batch Requests

Use `UrlFetchApp.fetchAll()` for parallel API calls:

```javascript
var requests = endpoints.map(function(endpoint) {
  return {
    url: baseUrl + endpoint,
    method: 'get',
    headers: { 'Authorization': 'Bearer ' + token },
    muteHttpExceptions: true
  };
});

var responses = UrlFetchApp.fetchAll(requests);
responses.forEach(function(response, index) {
  if (response.getResponseCode() === 200) {
    var data = JSON.parse(response.getContentText());
    // Process data...
  }
});
```

## Sample Data Extraction

Looker Studio sometimes requests sample data for schema exploration:

```javascript
function getData(request) {
  var isSample = request.scriptParams && request.scriptParams.sampleExtraction;

  if (isSample) {
    // Return a small subset (e.g., first 10 records)
    var records = fetchRecords(configParams, { limit: 10 });
  } else {
    // Return all records
    var records = fetchAllRecords(configParams);
  }
  // ...
}
```

## Error Handling in getData

```javascript
function getData(request) {
  try {
    // ... fetch and process data ...
  } catch (e) {
    // Re-throw UserErrors as-is
    if (e.message && e.message.indexOf('User error') > -1) {
      throw e;
    }
    // Wrap unexpected errors
    cc.newUserError()
      .setText('An error occurred while fetching data. Please try again.')
      .setDebugText('Exception: ' + e.toString() + '\nStack: ' + (e.stack || ''))
      .throwException();
  }
}
```

## Apps Script Limits

| Limit                          | Consumer (Gmail) | Google Workspace |
|--------------------------------|-------------------|-----------------|
| Execution time per call        | 6 minutes         | 6 minutes       |
| URL Fetch calls per day        | 20,000            | 100,000         |
| URL Fetch response size        | 50 MB             | 50 MB           |
| Properties value size          | 9 KB              | 9 KB            |
| Max rows per getData response  | 1,000,000         | 1,000,000       |
