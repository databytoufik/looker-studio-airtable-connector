/**
 * Airtable API client.
 * Handles fetching bases, tables, views, field metadata, and records.
 */

var AIRTABLE_API_BASE = 'https://api.airtable.com/v0';
var AIRTABLE_META_BASE = 'https://api.airtable.com/v0/meta';

/**
 * Makes an authenticated request to the Airtable API.
 * Handles rate limiting with exponential backoff.
 */
function airtableFetch_(url, options) {
  var token = getToken_();
  options = options || {};
  options.headers = options.headers || {};
  options.headers['Authorization'] = 'Bearer ' + token;
  options.muteHttpExceptions = true;

  var maxRetries = 3;
  for (var attempt = 0; attempt <= maxRetries; attempt++) {
    var response = UrlFetchApp.fetch(url, options);
    var code = response.getResponseCode();

    if (code === 200) {
      return JSON.parse(response.getContentText());
    }

    if (code === 429 && attempt < maxRetries) {
      // Rate limited — wait and retry
      var waitMs = Math.pow(2, attempt + 1) * 1000; // 2s, 4s, 8s
      Utilities.sleep(waitMs);
      continue;
    }

    if (code === 401) {
      cc.newUserError()
        .setText('Invalid or expired Airtable token. Please reconnect with a valid Personal Access Token.')
        .setDebugText('HTTP 401 from Airtable API: ' + response.getContentText())
        .throwException();
    }

    if (code === 403) {
      cc.newUserError()
        .setText('Access denied. Ensure your token has the required scopes: data.records:read and schema.bases:read.')
        .setDebugText('HTTP 403 from Airtable API: ' + response.getContentText())
        .throwException();
    }

    if (code === 404) {
      cc.newUserError()
        .setText('Resource not found. The base, table, or view may have been deleted or renamed.')
        .setDebugText('HTTP 404: ' + url)
        .throwException();
    }

    cc.newUserError()
      .setText('Airtable API error (HTTP ' + code + '). Please try again.')
      .setDebugText('URL: ' + url + ' | Response: ' + response.getContentText())
      .throwException();
  }
}

/**
 * Fetches the list of bases accessible to the user's token.
 * Returns array of { id, name }.
 */
function fetchBases_() {
  var result = airtableFetch_(AIRTABLE_META_BASE + '/bases');
  return (result.bases || []).map(function(base) {
    return { id: base.id, name: base.name };
  });
}

/**
 * Fetches the list of tables in a base.
 * Returns array of { id, name }.
 */
function fetchTables_(baseId) {
  var result = airtableFetch_(AIRTABLE_META_BASE + '/bases/' + baseId + '/tables');
  return (result.tables || []).map(function(table) {
    return { id: table.id, name: table.name, fields: table.fields, views: table.views };
  });
}

/**
 * Fetches field metadata for a specific table.
 * Returns a map of airtableFieldId -> { name, type, options }.
 * Uses Airtable field IDs (fldXXX) as keys to avoid spaces in Looker Studio field IDs.
 */
function getFieldMetadata_(configParams) {
  var cacheKey = 'fv2_' + configParams.baseId + '_' + configParams.tableId;
  var cache = CacheService.getUserCache();
  var cached = cache.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  var tables = fetchTables_(configParams.baseId);
  var table = tables.filter(function(t) {
    return t.id === configParams.tableId || t.name === configParams.tableId;
  })[0];

  if (!table) {
    cc.newUserError()
      .setText('Table not found. It may have been deleted or renamed.')
      .throwException();
  }

  var fieldMap = {};
  (table.fields || []).forEach(function(field) {
    fieldMap[field.id] = {
      name: field.name,
      type: field.type,
      options: field.options || {}
    };
  });

  // Cache for 10 minutes (schema doesn't change often)
  cache.put(cacheKey, JSON.stringify(fieldMap), 600);
  return fieldMap;
}

/**
 * Fetches all records from a table, handling pagination.
 * Returns array of { id, createdTime, fields }.
 */
function fetchAllRecords_(configParams) {
  var baseId = configParams.baseId;
  var tableId = configParams.tableId;
  var viewId = configParams.viewId;

  var allRecords = [];
  var offset = null;
  var url = AIRTABLE_API_BASE + '/' + baseId + '/' + encodeURIComponent(tableId);

  do {
    var params = [];
    if (offset) {
      params.push('offset=' + encodeURIComponent(offset));
    }
    if (viewId && viewId !== '' && viewId !== '_all') {
      params.push('view=' + encodeURIComponent(viewId));
    }

    var fullUrl = url;
    if (params.length > 0) {
      fullUrl += '?' + params.join('&');
    }

    var result = airtableFetch_(fullUrl);
    allRecords = allRecords.concat(result.records || []);
    offset = result.offset || null;

  } while (offset);

  return allRecords;
}
