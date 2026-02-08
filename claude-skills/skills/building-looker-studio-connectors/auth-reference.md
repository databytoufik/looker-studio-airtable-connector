# Authentication Reference

Complete reference for all authentication types supported by Looker Studio community connectors.

## Auth Type Overview

| Auth Type        | User Provides                    | Best For                              |
|------------------|----------------------------------|---------------------------------------|
| `NONE`           | Nothing                          | Public APIs, no auth needed           |
| `KEY`            | API key / token                  | API keys, Personal Access Tokens      |
| `USER_PASS`      | Username + password              | Basic auth, login credentials         |
| `USER_TOKEN`     | Username + token                 | Services with user-scoped tokens      |
| `OAUTH2`         | OAuth consent flow               | Google, GitHub, Slack, etc.           |
| `PATH_KEY`       | Instance URL + API key           | Self-hosted APIs (Jira, Confluence)   |
| `PATH_USER_PASS` | Instance URL + username + pass   | Self-hosted APIs with basic auth      |

## Required Functions by Auth Type

| Function                   | NONE | KEY | USER_PASS | USER_TOKEN | OAUTH2 | PATH_KEY | PATH_USER_PASS |
|----------------------------|------|-----|-----------|------------|--------|----------|----------------|
| `getAuthType()`            |  Y   |  Y  |     Y     |      Y     |   Y    |    Y     |       Y        |
| `isAuthValid()`            |      |  Y  |     Y     |      Y     |   Y    |    Y     |       Y        |
| `resetAuth()`              |      |  Y  |     Y     |      Y     |   Y    |    Y     |       Y        |
| `setCredentials(request)`  |      |  Y  |     Y     |      Y     |        |    Y     |       Y        |
| `get3PAuthorizationUrls()` |      |     |           |            |   Y    |          |                |
| `authCallback(request)`    |      |     |           |            |   Y    |          |                |

## AUTH_TYPE = NONE

No authentication required. Simplest option for public APIs.

```javascript
function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.NONE)
    .build();
}
```

No other auth functions needed.

## AUTH_TYPE = KEY

User provides a single API key or token. Most common for API-key-based services.

Looker Studio shows a single text field labeled "Key" with a password mask.

```javascript
var TOKEN_PROPERTY = 'dscc.key';

function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.KEY)
    .setHelpUrl('https://example.com/get-api-key')
    .build();
}

function isAuthValid() {
  var userProperties = PropertiesService.getUserProperties();
  var key = userProperties.getProperty(TOKEN_PROPERTY);
  if (!key) return false;

  // Validate with a lightweight API call
  try {
    var response = UrlFetchApp.fetch('https://api.example.com/v1/me', {
      headers: { 'Authorization': 'Bearer ' + key },
      muteHttpExceptions: true
    });
    return response.getResponseCode() === 200;
  } catch (e) {
    return false;
  }
}

function setCredentials(request) {
  var key = request.key;
  PropertiesService.getUserProperties().setProperty(TOKEN_PROPERTY, key);
  return { errorCode: 'NONE' };
}

function resetAuth() {
  PropertiesService.getUserProperties().deleteProperty(TOKEN_PROPERTY);
}

// Helper to retrieve the stored key
function getToken_() {
  var key = PropertiesService.getUserProperties().getProperty(TOKEN_PROPERTY);
  if (!key) {
    cc.newUserError()
      .setText('No API key found. Please reconnect the data source.')
      .throwException();
  }
  return key;
}
```

**setCredentials request format:**
```javascript
request = { key: "the-api-key-or-token" }
```

## AUTH_TYPE = USER_PASS

User provides username and password. Looker Studio shows two fields.

```javascript
function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.USER_PASS)
    .setHelpUrl('https://example.com/auth-help')
    .build();
}

function isAuthValid() {
  var props = PropertiesService.getUserProperties();
  var username = props.getProperty('dscc.username');
  var password = props.getProperty('dscc.password');
  if (!username || !password) return false;

  // Validate credentials
  try {
    var encoded = Utilities.base64Encode(username + ':' + password);
    var response = UrlFetchApp.fetch('https://api.example.com/v1/auth/check', {
      headers: { 'Authorization': 'Basic ' + encoded },
      muteHttpExceptions: true
    });
    return response.getResponseCode() === 200;
  } catch (e) {
    return false;
  }
}

function setCredentials(request) {
  var creds = request.userPass;
  var props = PropertiesService.getUserProperties();
  props.setProperty('dscc.username', creds.username);
  props.setProperty('dscc.password', creds.password);
  return { errorCode: 'NONE' };
}

function resetAuth() {
  var props = PropertiesService.getUserProperties();
  props.deleteProperty('dscc.username');
  props.deleteProperty('dscc.password');
}
```

**setCredentials request format:**
```javascript
request = { userPass: { username: "user", password: "pass" } }
```

## AUTH_TYPE = USER_TOKEN

User provides username and token. Similar to USER_PASS but with different field labels.

```javascript
function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.USER_TOKEN)
    .build();
}

function setCredentials(request) {
  var creds = request.userToken;
  var props = PropertiesService.getUserProperties();
  props.setProperty('dscc.username', creds.username);
  props.setProperty('dscc.token', creds.token);
  return { errorCode: 'NONE' };
}

// isAuthValid and resetAuth follow the same pattern as USER_PASS
```

**setCredentials request format:**
```javascript
request = { userToken: { username: "user", token: "tok123" } }
```

## AUTH_TYPE = PATH_KEY

User provides an instance URL and API key. Good for self-hosted services where each user has a different base URL.

```javascript
function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.PATH_KEY)
    .setHelpUrl('https://example.com/setup-guide')
    .build();
}

function setCredentials(request) {
  var creds = request.pathKey;
  var props = PropertiesService.getUserProperties();
  props.setProperty('dscc.path', creds.path);      // e.g., "https://myinstance.example.com"
  props.setProperty('dscc.key', creds.key);
  return { errorCode: 'NONE' };
}

function isAuthValid() {
  var props = PropertiesService.getUserProperties();
  var path = props.getProperty('dscc.path');
  var key = props.getProperty('dscc.key');
  if (!path || !key) return false;

  try {
    var response = UrlFetchApp.fetch(path + '/api/v1/status', {
      headers: { 'Authorization': 'Bearer ' + key },
      muteHttpExceptions: true
    });
    return response.getResponseCode() === 200;
  } catch (e) {
    return false;
  }
}

function resetAuth() {
  var props = PropertiesService.getUserProperties();
  props.deleteProperty('dscc.path');
  props.deleteProperty('dscc.key');
}
```

**setCredentials request format:**
```javascript
request = { pathKey: { path: "https://myinstance.example.com", key: "api-key" } }
```

## AUTH_TYPE = PATH_USER_PASS

User provides instance URL, username, and password.

```javascript
function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.PATH_USER_PASS)
    .build();
}

function setCredentials(request) {
  var creds = request.pathUserPass;
  var props = PropertiesService.getUserProperties();
  props.setProperty('dscc.path', creds.path);
  props.setProperty('dscc.username', creds.username);
  props.setProperty('dscc.password', creds.password);
  return { errorCode: 'NONE' };
}

// isAuthValid and resetAuth follow the same patterns
```

**setCredentials request format:**
```javascript
request = { pathUserPass: { path: "https://instance.example.com", username: "user", password: "pass" } }
```

## AUTH_TYPE = OAUTH2

Full OAuth 2.0 authorization flow. Requires the [OAuth2 for Apps Script library](https://github.com/googleworkspace/apps-script-oauth2).

**Library ID:** `1B7FSrk5Zi6L1rSxxTDgDEUsPzlukDsi4KGuTMorsTQHhGBzBkMun4iDF`

Add to `appsscript.json`:
```json
{
  "dependencies": {
    "libraries": [
      {
        "userSymbol": "OAuth2",
        "libraryId": "1B7FSrk5Zi6L1rSxxTDgDEUsPzlukDsi4KGuTMorsTQHhGBzBkMun4iDF",
        "version": "43"
      }
    ]
  }
}
```

```javascript
function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.OAUTH2)
    .build();
}

function isAuthValid() {
  return getOAuthService_().hasAccess();
}

function get3PAuthorizationUrls() {
  return getOAuthService_().getAuthorizationUrl();
}

function authCallback(request) {
  var authorized = getOAuthService_().handleCallback(request);
  if (authorized) {
    return HtmlService.createHtmlOutput('Authorized! You may close this tab.');
  } else {
    return HtmlService.createHtmlOutput('Authorization denied. Please try again.');
  }
}

function resetAuth() {
  getOAuthService_().reset();
}

function getOAuthService_() {
  return OAuth2.createService('myService')
    .setAuthorizationBaseUrl('https://example.com/oauth/authorize')
    .setTokenUrl('https://example.com/oauth/token')
    .setClientId('YOUR_CLIENT_ID')
    .setClientSecret('YOUR_CLIENT_SECRET')
    .setPropertyStore(PropertiesService.getUserProperties())
    .setCallbackFunction('authCallback')
    .setScope('read data.read');
}

// Use the token in API calls
function fetchFromAPI_(endpoint) {
  var service = getOAuthService_();
  if (!service.hasAccess()) {
    cc.newUserError()
      .setText('Authorization expired. Please reconnect.')
      .throwException();
  }

  var response = UrlFetchApp.fetch(endpoint, {
    headers: { 'Authorization': 'Bearer ' + service.getAccessToken() },
    muteHttpExceptions: true
  });

  return JSON.parse(response.getContentText());
}
```

## setCredentials Response

All `setCredentials` functions must return:

```javascript
// Success
{ errorCode: "NONE" }

// Failure (invalid credentials)
{ errorCode: "INVALID_CREDENTIALS" }
```

## Credential Validation Best Practices

1. **Use a lightweight API endpoint** for validation (e.g., `/me`, `/status`, `/auth/check`). Don't fetch full data during validation
2. **Handle network errors** in `isAuthValid()` - return `false` on any exception, don't throw
3. **Store credentials in UserProperties** - these are scoped to the current user and encrypted at rest
4. **Never log credentials** - don't `console.log()` tokens or passwords
5. **Set `muteHttpExceptions: true`** during validation to handle 401/403 gracefully
6. **Property value size limit is 9KB** - sufficient for tokens but be aware if storing large credentials

## Token Retrieval Pattern

Use a helper function to centralize token retrieval with error handling:

```javascript
function getToken_() {
  var key = PropertiesService.getUserProperties().getProperty('dscc.key');
  if (!key) {
    cc.newUserError()
      .setText('Authentication required. Please reconnect with a valid API key.')
      .throwException();
  }
  return key;
}
```

Then use in API calls:

```javascript
function apiFetch_(url) {
  var token = getToken_();
  var response = UrlFetchApp.fetch(url, {
    headers: { 'Authorization': 'Bearer ' + token },
    muteHttpExceptions: true
  });

  if (response.getResponseCode() === 401) {
    cc.newUserError()
      .setText('Invalid or expired token. Please reconnect.')
      .setDebugText('HTTP 401: ' + response.getContentText())
      .throwException();
  }

  return JSON.parse(response.getContentText());
}
```
