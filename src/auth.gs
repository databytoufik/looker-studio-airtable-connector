/**
 * Authentication functions for KEY auth type.
 * Users provide an Airtable Personal Access Token.
 */

var TOKEN_PROPERTY_KEY = 'dscc.key';

/**
 * Stores the user's Airtable Personal Access Token.
 */
function setCredentials(request) {
  var key = request.key;
  var userProperties = PropertiesService.getUserProperties();

  // Validate the token by making a test API call
  try {
    var response = UrlFetchApp.fetch('https://api.airtable.com/v0/meta/bases', {
      headers: { 'Authorization': 'Bearer ' + key },
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      return { errorCode: 'INVALID_CREDENTIALS' };
    }
  } catch (e) {
    return { errorCode: 'INVALID_CREDENTIALS' };
  }

  userProperties.setProperty(TOKEN_PROPERTY_KEY, key);
  return { errorCode: 'NONE' };
}

/**
 * Returns true if the user has a stored token.
 */
function isAuthValid() {
  var userProperties = PropertiesService.getUserProperties();
  var token = userProperties.getProperty(TOKEN_PROPERTY_KEY);
  return token !== null && token.length > 0;
}

/**
 * Clears the stored token.
 */
function resetAuth() {
  var userProperties = PropertiesService.getUserProperties();
  userProperties.deleteProperty(TOKEN_PROPERTY_KEY);
}

/**
 * Returns the stored token. Internal use only.
 */
function getToken_() {
  var userProperties = PropertiesService.getUserProperties();
  var token = userProperties.getProperty(TOKEN_PROPERTY_KEY);
  if (!token) {
    cc.newUserError()
      .setText('No Airtable token found. Please reconnect.')
      .throwException();
  }
  return token;
}
