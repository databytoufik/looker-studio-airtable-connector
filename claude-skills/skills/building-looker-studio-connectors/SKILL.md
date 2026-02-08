---
name: building-looker-studio-connectors
description: Build custom Looker Studio community connectors using Google Apps Script. Use when creating data connectors that pull from external APIs, configuring authentication (KEY, OAuth2, User/Pass), implementing stepped configuration, mapping field types, handling pagination, caching, and deploying to Apps Script.
---

# Building Looker Studio Community Connectors

Build custom community connectors for Google Looker Studio using Google Apps Script. Connectors pull data from external APIs and make it available as data sources in Looker Studio reports.

## Quick Start

1. Set up project structure with `appsscript.json` and `.gs` source files
2. Implement the 4 required functions: `getAuthType`, `getConfig`, `getSchema`, `getData`
3. Add authentication (KEY, OAuth2, or User/Pass)
4. Map your API's data types to Looker Studio field types
5. Deploy via Apps Script editor or `clasp`

## Project Structure

```
connector-name/
├── src/
│   ├── main.gs           # getAuthType, getConfig, getSchema, getData
│   ├── auth.gs           # Authentication functions (isAuthValid, setCredentials, resetAuth)
│   ├── api-client.gs     # API client (fetch, paginate, retry, cache)
│   ├── schema.gs         # Field type mapping logic
│   └── values.gs         # Value conversion for field types
├── appsscript.json        # Apps Script manifest with dataStudio config
├── README.md              # Setup guide, deployment steps
├── LICENSE                # MIT or your preferred license
└── .clasp.json            # For clasp deployment (optional)
```

## Core Patterns

### Initialize Connector

```javascript
var cc = DataStudioApp.createCommunityConnector();

function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.KEY)
    .setHelpUrl('https://example.com/get-api-key')
    .build();
}

function isAdminUser() {
  return false;
}
```

### Configuration (Simple)

```javascript
function getConfig(request) {
  var config = cc.getConfig();

  config.newInfo()
    .setId('instructions')
    .setText('Enter your API configuration below.');

  config.newTextInput()
    .setId('endpoint')
    .setName('API Endpoint')
    .setHelpText('The API endpoint path to fetch data from')
    .setPlaceholder('/v1/data');

  config.setDateRangeRequired(true);

  return config.build();
}
```

### Schema Definition

```javascript
function getFields(configParams) {
  var fields = cc.getFields();
  var types = cc.FieldType;
  var aggregations = cc.AggregationType;

  fields.newDimension()
    .setId('date')
    .setName('Date')
    .setType(types.YEAR_MONTH_DAY);

  fields.newDimension()
    .setId('name')
    .setName('Name')
    .setType(types.TEXT);

  fields.newMetric()
    .setId('revenue')
    .setName('Revenue')
    .setType(types.CURRENCY_USD)
    .setAggregation(aggregations.SUM);

  fields.setDefaultDimension('date');
  fields.setDefaultMetric('revenue');

  return fields;
}

function getSchema(request) {
  return { schema: getFields(request.configParams).build() };
}
```

### Data Fetching

```javascript
function getData(request) {
  var configParams = request.configParams;
  var requestedFieldIds = request.fields.map(function(f) { return f.name; });
  var requestedFields = getFields(configParams).forIds(requestedFieldIds);

  // Fetch data from your API
  var records = fetchAllRecords(configParams);

  // Build rows matching the requested field order
  var rows = records.map(function(record) {
    var values = [];
    requestedFields.asArray().forEach(function(field) {
      switch (field.getId()) {
        case 'date':
          values.push(record.date.replace(/-/g, ''));  // YYYYMMDD
          break;
        case 'name':
          values.push(record.name || '');
          break;
        case 'revenue':
          values.push(record.revenue || 0);
          break;
        default:
          values.push('');
      }
    });
    return { values: values };
  });

  return {
    schema: requestedFields.build(),
    rows: rows,
    filtersApplied: false
  };
}
```

## Detailed Guides

- [Config Reference](config-reference.md) - Configuration form elements, stepped config, dynamic dropdowns
- [Auth Reference](auth-reference.md) - All authentication types with complete implementations
- [Data & Schema Patterns](data-and-schema.md) - Field types, value conversion, pagination, caching
- [Troubleshooting](troubleshooting.md) - Common issues and solutions

## Deployment

### Option 1: clasp (Recommended)

```bash
# Install clasp globally
npm install -g @google/clasp

# Login to Google
clasp login

# Create a new Apps Script project
clasp create --type standalone --title "My Connector"

# Push source files
clasp push

# Open in browser to test
clasp open
```

### Option 2: Apps Script Editor

1. Go to [script.google.com](https://script.google.com)
2. Create a new project
3. Copy-paste each `.gs` file into the editor
4. Update `appsscript.json` via Project Settings > Show manifest

### Testing in Looker Studio

1. In Apps Script editor, click **Deploy > Test deployments**
2. Click **Create test deployment** (Head deployment)
3. Copy the deployment ID
4. In Looker Studio, go to **Create > Data Source**
5. Search for your connector by deployment ID
6. Or use the direct URL: `https://lookerstudio.google.com/datasources/create?connectorId=<DEPLOYMENT_ID>`

### Publishing

1. In Apps Script editor, click **Deploy > New deployment**
2. Select **Add-on > Community Connector**
3. Fill in description, version notes
4. Click **Deploy**
5. Submit for review via the [Connector Gallery](https://developers.google.com/looker-studio/connector/gallery)

## Key Gotchas

1. **Field IDs must not contain spaces**: Use IDs like `due_date` or API-native IDs (`fldXXX`), not display names. Field names with spaces cause "Invalid field name" errors
2. **Date formats are compact strings**: `YEAR_MONTH_DAY` expects `"20240115"` (no dashes), `YEAR_MONTH_DAY_SECOND` expects `"20240115143025"`
3. **Values array order must match schema**: The order of values in each row must exactly match the order of fields in the schema response
4. **Return only requested fields**: `getData` must return only the fields listed in `request.fields`, not all fields
5. **6-minute execution limit**: Apps Script times out after 6 minutes. Large datasets need pagination with rate limit awareness
6. **Cache values max 100KB each**: Use chunked caching for large datasets
7. **`muteHttpExceptions: true`**: Always set this on `UrlFetchApp.fetch()` to handle errors gracefully instead of throwing
8. **Checkbox configParams are strings**: `"true"` or `"false"`, not boolean `true`/`false`
9. **Null handling matters**: Return `''` for null text, `0` for null numbers, `false` for null booleans. Looker Studio displays raw `null` if you don't handle it
10. **Cache invalidation**: When changing cached data formats, version your cache keys (e.g., `v2_` prefix) to force cache miss on old format

## Best Practices

1. **Use stepped config** for multi-step selection (e.g., Account > Project > Dataset) with `setIsDynamic(true)` on upstream fields
2. **Cache API metadata** (schemas, field lists) using `CacheService.getUserCache()` to reduce API calls
3. **Implement exponential backoff** for rate-limited APIs (429 responses)
4. **Provide actionable error messages** via `cc.newUserError().setText()` for user-facing errors
5. **Include debug details** via `.setDebugText()` for admin users
6. **Validate auth early** in `isAuthValid()` with a lightweight API call
7. **Handle empty datasets gracefully** - return `{ schema: ..., rows: [] }`, not an error
8. **Use `forIds()` to filter fields**: `getFields().forIds(requestedFieldIds)` returns only the requested subset
9. **Test with the Looker Studio test deployment** before publishing - changes reflect immediately
10. **Keep `appsscript.json` lean** - only include required OAuth scopes and URL whitelist entries

## The appsscript.json Manifest

```json
{
  "timeZone": "America/New_York",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": [
    "https://www.googleapis.com/auth/script.external_request"
  ],
  "urlFetchWhitelist": [
    "https://api.example.com/"
  ],
  "dataStudio": {
    "name": "My Connector",
    "logoUrl": "https://example.com/logo-40x40.png",
    "company": "My Company",
    "companyUrl": "https://example.com",
    "addonUrl": "https://example.com/connector-info",
    "supportUrl": "https://example.com/support",
    "description": "Connects to My API and provides data for Looker Studio."
  }
}
```

**Key manifest rules:**
- `name` is limited to 28 characters
- `logoUrl` must be 40x40 pixels
- All URLs must be HTTPS
- `urlFetchWhitelist` must cover all API domains the connector calls
- Do NOT include `feeType: "FREE"` - Apps Script rejects this field
- All manifest content is publicly visible - never include secrets

## Official Resources

- [Community Connector Overview](https://developers.google.com/looker-studio/connector)
- [Build a Community Connector](https://developers.google.com/looker-studio/connector/build)
- [Connector API Reference](https://developers.google.com/looker-studio/connector/reference)
- [Authentication Guide](https://developers.google.com/looker-studio/connector/auth)
- [Stepped Configuration](https://developers.google.com/looker-studio/connector/stepped-configuration)
- [Field Types and Semantics](https://developers.google.com/looker-studio/connector/semantics)
- [Manifest Reference](https://developers.google.com/looker-studio/connector/manifest)
- [Error Handling](https://developers.google.com/looker-studio/connector/error-handling)
- [Connector Gallery Submission](https://developers.google.com/looker-studio/connector/gallery)
- [Apps Script CacheService](https://developers.google.com/apps-script/reference/cache)
- [Apps Script UrlFetchApp](https://developers.google.com/apps-script/reference/url-fetch)
