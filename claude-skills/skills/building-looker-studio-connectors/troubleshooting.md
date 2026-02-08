# Troubleshooting Guide

Common issues encountered when building Looker Studio community connectors and their solutions.

## "Invalid field name" Error

**Symptom:** Adding a field to a chart shows "Invalid field name" error.

**Cause:** Field IDs contain spaces or special characters.

**Fix:** Use IDs without spaces. Use API-native IDs or snake_case:

```javascript
// Bad - spaces in ID
fields.newDimension().setId('Due Date').setName('Due Date');

// Good - API ID
fields.newDimension().setId('fld_abc123').setName('Due Date');

// Good - snake_case
fields.newDimension().setId('due_date').setName('Due Date');
```

## All Data Shows "null"

**Symptom:** Every cell displays "null" instead of actual values.

### Check 1: Field ID Mismatch

Ensure the field ID used in `getData` matches what was defined in `getSchema`:

```javascript
// In getFields:
fields.newDimension().setId('customer_name').setName('Customer');

// In getData — must use same ID:
case 'customer_name':
  values.push(record.name);
  break;
```

### Check 2: Wrong Record Key

If you changed from field names to field IDs, you need to map back to the correct record key:

```javascript
// Field ID is 'fld_abc123', but API returns data keyed by name 'Customer Name'
var fieldName = fieldMeta[fieldId].name;  // Map ID → name
var rawValue = record.fields[fieldName];  // Use name to access data
```

### Check 3: Stale Cache

If you changed the format of cached metadata, old cached data may cause lookups to fail:

```javascript
// Change cache key prefix to force cache miss
var cacheKey = 'fv2_' + configParams.tableId; // was 'fields_'
```

### Check 4: Null Handling

Return typed defaults instead of `null`:

```javascript
// Bad - Looker Studio displays "null"
values.push(record.value);

// Good - return typed default
values.push(record.value !== null ? record.value : '');
```

## Boolean Fields Show "null" Instead of "false"

**Symptom:** Checkbox/boolean fields show "null" for unchecked/false values.

**Cause:** Many APIs return `null` (not `false`) for unchecked booleans. The generic null handler returns `''`, which Looker Studio displays as "null" in boolean context.

**Fix:** Handle boolean nulls before the generic null handler:

```javascript
// Handle boolean null FIRST
if (fieldType === 'checkbox' && (rawValue === null || rawValue === undefined)) {
  return false;
}

// Generic null handler (for all other types)
if (rawValue === null || rawValue === undefined) {
  return '';
}
```

## Date Fields Not Working

**Symptom:** Date fields show as text, can't be used for date filtering or time series.

**Cause:** Wrong date format. Looker Studio expects compact date strings.

**Fix:** Format dates correctly:

```javascript
// YEAR_MONTH_DAY expects "20240115" (no dashes)
// Bad: "2024-01-15"
// Good: "20240115"
return dateStr.substring(0, 10).replace(/-/g, '');

// YEAR_MONTH_DAY_SECOND expects "20240115143025"
// Bad: "2024-01-15T14:30:25Z"
// Good: "20240115143025"
```

## Authentication Errors

### "Please reconnect" After Deploying

**Cause:** Auth credentials are stored in `PropertiesService.getUserProperties()`, which is scoped to the user AND the script. If you create a new deployment, the property store may be different.

**Fix:** Users need to re-enter their credentials after connecting to a new deployment.

### isAuthValid() Always Returns false

**Check 1:** Make sure you're using `muteHttpExceptions: true` in the validation call:

```javascript
function isAuthValid() {
  var key = PropertiesService.getUserProperties().getProperty('dscc.key');
  if (!key) return false;

  try {
    var response = UrlFetchApp.fetch(validationUrl, {
      headers: { 'Authorization': 'Bearer ' + key },
      muteHttpExceptions: true  // Without this, 4xx throws and returns false
    });
    return response.getResponseCode() === 200;
  } catch (e) {
    return false;
  }
}
```

**Check 2:** Make sure the property key matches between `setCredentials` and `isAuthValid`:

```javascript
// Must use the same key in both functions
var TOKEN_PROPERTY = 'dscc.key';

function setCredentials(request) {
  PropertiesService.getUserProperties().setProperty(TOKEN_PROPERTY, request.key);
  return { errorCode: 'NONE' };
}

function isAuthValid() {
  var key = PropertiesService.getUserProperties().getProperty(TOKEN_PROPERTY);
  // ...
}
```

## Stepped Config Not Working

### Downstream Fields Not Clearing

**Cause:** Missing `.setIsDynamic(true)` on the upstream field.

**Fix:** Mark fields that drive downstream options:

```javascript
config.newSelectSingle()
  .setId('accountId')
  .setName('Account')
  .setIsDynamic(true);  // When this changes, downstream fields reset
```

### Config Form Stuck / Not Advancing

**Cause:** `setIsSteppedConfig(true)` is always set, even when all steps are complete.

**Fix:** Set `false` when all steps are filled:

```javascript
if (configParams.accountId && configParams.projectId) {
  config.setIsSteppedConfig(false); // All steps done
} else {
  config.setIsSteppedConfig(true);  // More steps needed
}
```

### Dropdown is Empty

**Cause:** API call in `getConfig` failed silently. Check:

1. Is `isAuthValid()` returning true? Config runs after auth
2. Is the API call inside a try/catch that swallows errors?
3. Are you passing the right `configParams` values to the API?

```javascript
// Debug: Log what you're receiving
console.log('configParams:', JSON.stringify(configParams));

try {
  var items = fetchItems(configParams.parentId);
  console.log('Fetched items:', items.length);
  // ...
} catch (e) {
  console.error('Failed to fetch items:', e);
}
```

## Execution Timeout (6 Minutes)

**Symptom:** "Exceeded maximum execution time" error.

**Cause:** Fetching too many records, slow API, or no rate limit handling.

**Fixes:**

1. **Add rate limit delays:** Small delays prevent 429 retries that waste time:
   ```javascript
   if (hasMore) Utilities.sleep(200); // 200ms between pages
   ```

2. **Limit page size:** Use the largest page size the API supports

3. **Use sample extraction:** Return less data during schema exploration:
   ```javascript
   if (request.scriptParams && request.scriptParams.sampleExtraction) {
     return fetchRecords({ limit: 10 });
   }
   ```

4. **Cache aggressively:** Cache metadata, field definitions, and small datasets

5. **Document the limit:** If your connector can't handle very large tables, note the limit in your README

## Manifest Errors

### "Invalid manifest" on Deployment

**Check 1:** Do NOT include `feeType: "FREE"`. Apps Script rejects this field:

```json
// Bad
"dataStudio": {
  "name": "My Connector",
  "feeType": "FREE"
}

// Good - just omit feeType
"dataStudio": {
  "name": "My Connector"
}
```

**Check 2:** `name` must be 28 characters or fewer.

**Check 3:** All URLs must be HTTPS.

**Check 4:** `urlFetchWhitelist` must include all API domains:

```json
"urlFetchWhitelist": [
  "https://api.example.com/"
]
```

### "Permission denied" on API Calls

**Cause:** Missing OAuth scope or URL not whitelisted.

**Fix:** Add required scope and whitelist:

```json
{
  "oauthScopes": [
    "https://www.googleapis.com/auth/script.external_request"
  ],
  "urlFetchWhitelist": [
    "https://api.example.com/",
    "https://auth.example.com/"
  ]
}
```

## Data Freshness / Stale Data

**Symptom:** Looker Studio shows old data even after updating the source.

**Cause:** Looker Studio has its own data caching on top of your connector's cache.

**Important limits:**
- Looker Studio refreshes data every **12 hours** (free accounts)
- Google Workspace / Pro accounts can set shorter intervals
- This is a **Looker Studio platform limit** — your connector cannot control it
- Users can manually refresh via the "Refresh Data" button in the toolbar

**What you can control:**
- Your CacheService expiration (for metadata, schemas)
- Whether you cache record data at all (most connectors don't cache records)

## clasp Deployment Issues

### "Push failed"

**Check 1:** `.claspignore` is excluding the right files:

```
node_modules/**
.git/**
README.md
LICENSE
```

**Check 2:** Your `.clasp.json` has the correct script ID:

```json
{
  "scriptId": "your-apps-script-project-id",
  "rootDir": "./src"
}
```

### Changes Not Reflecting in Looker Studio

After pushing code changes:
1. The **Head deployment** updates automatically
2. For **test deployments**, changes reflect immediately
3. For **versioned deployments**, you need to create a new deployment
4. In Looker Studio, disconnect and reconnect the data source to pick up schema changes

## Debugging Tips

### Console Logging

Use `console.log()` for debugging — logs appear in Apps Script Executions tab:

```javascript
function getData(request) {
  console.log('Request fields:', JSON.stringify(request.fields));
  console.log('Config params:', JSON.stringify(request.configParams));
  // ...
}
```

### View Logs

1. Open Apps Script editor
2. Click **Executions** in the left sidebar
3. Click on a specific execution to see logs and errors

### Test Functions Directly

Run functions directly in the Apps Script editor with mock data:

```javascript
function testGetData() {
  var mockRequest = {
    configParams: {
      projectId: 'test123'
    },
    fields: [
      { name: 'date' },
      { name: 'revenue' }
    ]
  };

  var result = getData(mockRequest);
  console.log('Schema:', JSON.stringify(result.schema));
  console.log('Row count:', result.rows.length);
  console.log('First row:', JSON.stringify(result.rows[0]));
}
```

### isAdminUser for Debug Info

Set `isAdminUser()` to `true` during development to see debug error messages:

```javascript
function isAdminUser() {
  // Set to true during development to see setDebugText messages
  // Set to false before publishing
  return true;
}
```
