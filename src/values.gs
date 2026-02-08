/**
 * Value conversion functions.
 * Converts Airtable field values to Looker Studio-compatible formats.
 */

/**
 * Converts an Airtable value to the appropriate Looker Studio value.
 */
function convertValue_(rawValue, meta, lookerType) {
  // Checkboxes: Airtable returns null for unchecked, so return false (not empty string)
  if (meta && meta.type === 'checkbox' && (rawValue === null || rawValue === undefined)) {
    return false;
  }

  // Handle null/undefined for all other field types
  if (rawValue === null || rawValue === undefined) {
    return '';
  }

  if (!meta) return String(rawValue);

  switch (meta.type) {
    case 'singleLineText':
    case 'multilineText':
    case 'richText':
    case 'email':
    case 'url':
    case 'phoneNumber':
      return String(rawValue);

    case 'number':
    case 'autoNumber':
    case 'rating':
    case 'count':
      return typeof rawValue === 'number' ? rawValue : 0;

    case 'currency':
      return typeof rawValue === 'number' ? rawValue : 0;

    case 'percent':
      // Airtable stores percent as decimal (0.5 = 50%)
      return typeof rawValue === 'number' ? rawValue : 0;

    case 'duration':
      // Airtable stores duration in seconds
      return typeof rawValue === 'number' ? rawValue : 0;

    case 'checkbox':
      return rawValue === true;

    case 'singleSelect':
      return rawValue ? String(rawValue) : '';

    case 'multipleSelects':
      return Array.isArray(rawValue) ? rawValue.join(', ') : '';

    case 'date':
      return rawValue ? formatDate_(rawValue) : '';

    case 'dateTime':
    case 'createdTime':
    case 'lastModifiedTime':
      return rawValue ? formatDatetime_(rawValue) : '';

    case 'formula':
    case 'rollup':
      return convertComputedValue_(rawValue, meta);

    case 'lookup':
    case 'multipleLookupValues':
      return convertLookupValue_(rawValue);

    case 'multipleRecordLinks':
      return Array.isArray(rawValue) ? rawValue.join(', ') : '';

    case 'multipleAttachments':
      return convertAttachmentValue_(rawValue);

    case 'singleCollaborator':
      return rawValue ? (rawValue.name || rawValue.email || '') : '';

    case 'multipleCollaborators':
      if (!Array.isArray(rawValue)) return '';
      return rawValue.map(function(c) {
        return c.name || c.email || '';
      }).join(', ');

    case 'createdBy':
    case 'lastModifiedBy':
      return rawValue ? (rawValue.name || rawValue.email || '') : '';

    case 'barcode':
      return rawValue ? (rawValue.text || '') : '';

    case 'externalSyncSource':
      return rawValue ? String(rawValue) : '';

    case 'aiText':
      return rawValue ? (rawValue.value || '') : '';

    default:
      return String(rawValue);
  }
}

/**
 * Formats a date string to YYYYMMDD for Looker Studio YEAR_MONTH_DAY type.
 */
function formatDate_(dateStr) {
  if (!dateStr) return '';
  // Airtable dates come as "2024-01-15" or ISO format
  return dateStr.substring(0, 10).replace(/-/g, '');
}

/**
 * Formats a datetime string to YYYYMMDDHHMMSS for Looker Studio YEAR_MONTH_DAY_SECOND type.
 */
function formatDatetime_(datetimeStr) {
  if (!datetimeStr) return '';
  try {
    var d = new Date(datetimeStr);
    if (isNaN(d.getTime())) return '';

    var year = d.getUTCFullYear();
    var month = padZero_(d.getUTCMonth() + 1);
    var day = padZero_(d.getUTCDate());
    var hours = padZero_(d.getUTCHours());
    var minutes = padZero_(d.getUTCMinutes());
    var seconds = padZero_(d.getUTCSeconds());

    return '' + year + month + day + hours + minutes + seconds;
  } catch (e) {
    return '';
  }
}

/**
 * Pads a number with a leading zero if needed.
 */
function padZero_(n) {
  return n < 10 ? '0' + n : '' + n;
}

/**
 * Converts formula/rollup computed values.
 */
function convertComputedValue_(rawValue, meta) {
  if (rawValue === null || rawValue === undefined) return '';

  var resultType = (meta.options && meta.options.result) ? meta.options.result.type : null;

  if (!resultType) {
    // No result type info — best effort
    if (typeof rawValue === 'number') return rawValue;
    if (typeof rawValue === 'boolean') return rawValue;
    return String(rawValue);
  }

  switch (resultType) {
    case 'number':
    case 'currency':
    case 'percent':
    case 'duration':
    case 'count':
    case 'autoNumber':
    case 'rating':
      return typeof rawValue === 'number' ? rawValue : 0;
    case 'checkbox':
      return rawValue === true;
    case 'date':
      return formatDate_(String(rawValue));
    case 'dateTime':
      return formatDatetime_(String(rawValue));
    default:
      // Arrays from rollups
      if (Array.isArray(rawValue)) return rawValue.join(', ');
      return String(rawValue);
  }
}

/**
 * Converts lookup field values (always arrays from Airtable).
 */
function convertLookupValue_(rawValue) {
  if (!Array.isArray(rawValue)) return rawValue ? String(rawValue) : '';

  return rawValue.map(function(item) {
    if (item === null || item === undefined) return '';
    if (typeof item === 'object') {
      // Could be an attachment, collaborator, etc.
      return item.name || item.text || item.url || JSON.stringify(item);
    }
    return String(item);
  }).join(', ');
}

/**
 * Converts attachment field values to a comma-separated list of URLs.
 */
function convertAttachmentValue_(rawValue) {
  if (!Array.isArray(rawValue)) return '';
  return rawValue.map(function(attachment) {
    return attachment.url || '';
  }).filter(function(url) {
    return url !== '';
  }).join(', ');
}
