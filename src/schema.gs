/**
 * Schema detection and field type mapping.
 * Maps Airtable field types to Looker Studio field types.
 */

/**
 * Maps an Airtable field type to a Looker Studio FieldType.
 */
function mapFieldType_(airtableType, options) {
  var types = cc.FieldType;

  switch (airtableType) {
    // Text types
    case 'singleLineText':
    case 'multilineText':
    case 'richText':
    case 'singleSelect':
    case 'phoneNumber':
    case 'barcode':
      return types.TEXT;

    // Multi-select → joined text
    case 'multipleSelects':
      return types.TEXT;

    // Email
    case 'email':
      return types.TEXT;

    // URL
    case 'url':
      return types.URL;

    // Numeric types
    case 'number':
    case 'autoNumber':
    case 'rating':
    case 'count':
      return types.NUMBER;

    // Currency
    case 'currency':
      return mapCurrencyType_(options);

    // Percent
    case 'percent':
      return types.PERCENT;

    // Duration (seconds)
    case 'duration':
      return types.NUMBER;

    // Boolean
    case 'checkbox':
      return types.BOOLEAN;

    // Date/DateTime
    case 'date':
      return types.YEAR_MONTH_DAY;

    case 'dateTime':
    case 'createdTime':
    case 'lastModifiedTime':
      return types.YEAR_MONTH_DAY_SECOND;

    // Formula / Rollup / Lookup — inspect result type
    case 'formula':
    case 'rollup':
      return mapComputedFieldType_(options);

    case 'lookup':
    case 'multipleLookupValues':
      return types.TEXT;

    // Linked records
    case 'multipleRecordLinks':
      return types.TEXT;

    // Attachments
    case 'multipleAttachments':
      return types.TEXT;

    // User fields
    case 'createdBy':
    case 'lastModifiedBy':
    case 'singleCollaborator':
    case 'multipleCollaborators':
      return types.TEXT;

    // External sync source
    case 'externalSyncSource':
      return types.TEXT;

    // AI text
    case 'aiText':
      return types.TEXT;

    // Button — skip
    case 'button':
      return null;

    default:
      return types.TEXT;
  }
}

/**
 * Maps Airtable currency to Looker Studio currency type.
 */
function mapCurrencyType_(options) {
  var types = cc.FieldType;
  if (!options || !options.symbol) return types.NUMBER;

  var currencyMap = {
    '$': types.CURRENCY_USD,
    '\u20ac': types.CURRENCY_EUR,
    '\u00a3': types.CURRENCY_GBP,
    '\u00a5': types.CURRENCY_JPY,
    'CA$': types.CURRENCY_CAD,
    'A$': types.CURRENCY_AUD,
    'CHF': types.CURRENCY_CHF,
    '\u20b9': types.CURRENCY_INR,
    'R$': types.CURRENCY_BRL,
    '\u20a9': types.CURRENCY_KRW,
    'MX$': types.CURRENCY_MXN,
    'kr': types.CURRENCY_SEK,
    'NZ$': types.CURRENCY_NZD,
    'HK$': types.CURRENCY_HKD,
    'S$': types.CURRENCY_SGD,
    '\u20ba': types.CURRENCY_TRY,
    'R': types.CURRENCY_ZAR,
    'z\u0142': types.CURRENCY_PLN,
    '\u0e3f': types.CURRENCY_THB,
    '\u20ab': types.CURRENCY_VND,
    'Rp': types.CURRENCY_IDR,
    '\u20aa': types.CURRENCY_ILS,
    '\u20b1': types.CURRENCY_PHP,
    'RM': types.CURRENCY_MYR,
    '\u20b4': types.CURRENCY_UAH,
    'K\u010d': types.CURRENCY_CZK,
    'Ft': types.CURRENCY_HUF,
    'lei': types.CURRENCY_RON,
    'kn': types.CURRENCY_HRK,
    '\ufdfc': types.CURRENCY_SAR,
    '\u20a6': types.CURRENCY_NGN,
    '\u20a8': types.CURRENCY_PKR,
    '\u062f.\u0625': types.CURRENCY_AED,
    'E\u00a3': types.CURRENCY_EGP,
    'kr.': types.CURRENCY_DKK,
    'kr': types.CURRENCY_NOK
  };

  return currencyMap[options.symbol] || types.NUMBER;
}

/**
 * Maps formula/rollup result types to Looker Studio field types.
 */
function mapComputedFieldType_(options) {
  var types = cc.FieldType;
  if (!options || !options.result) return types.TEXT;

  var resultType = options.result.type;

  switch (resultType) {
    case 'number':
    case 'count':
    case 'autoNumber':
    case 'rating':
      return types.NUMBER;
    case 'currency':
      return mapCurrencyType_(options.result.options || options.result);
    case 'percent':
      return types.PERCENT;
    case 'date':
      return types.YEAR_MONTH_DAY;
    case 'dateTime':
      return types.YEAR_MONTH_DAY_SECOND;
    case 'checkbox':
      return types.BOOLEAN;
    case 'duration':
      return types.NUMBER;
    case 'singleLineText':
    case 'multilineText':
    case 'richText':
      return types.TEXT;
    default:
      return types.TEXT;
  }
}

/**
 * Determines if a field should be a metric (number-like) or dimension.
 */
function isMetricType_(airtableType, options) {
  var metricTypes = [
    'number', 'currency', 'percent', 'duration',
    'autoNumber', 'rating', 'count'
  ];

  if (metricTypes.indexOf(airtableType) !== -1) return true;

  // Check formula/rollup result types
  if ((airtableType === 'formula' || airtableType === 'rollup') && options && options.result) {
    return metricTypes.indexOf(options.result.type) !== -1;
  }

  return false;
}

/**
 * Builds the Looker Studio Fields object from Airtable table metadata.
 * Uses Airtable field IDs (fldXXX) as Looker Studio field IDs to avoid
 * issues with spaces and special characters in field names.
 */
function getFields_(configParams) {
  var fieldMeta = getFieldMetadata_(configParams);
  var fields = cc.getFields();
  var types = cc.FieldType;
  var aggregations = cc.AggregationType;

  // Add built-in Airtable record ID field
  fields.newDimension()
    .setId('_airtable_record_id')
    .setName('Record ID')
    .setDescription('Airtable record identifier')
    .setType(types.TEXT);

  // Add built-in created time field
  fields.newDimension()
    .setId('_airtable_created_time')
    .setName('Created Time')
    .setDescription('When the record was created in Airtable')
    .setType(types.YEAR_MONTH_DAY_SECOND);

  // Map each Airtable field (keyed by Airtable field ID)
  var fieldIds = Object.keys(fieldMeta);
  for (var i = 0; i < fieldIds.length; i++) {
    var airtableFieldId = fieldIds[i];
    var meta = fieldMeta[airtableFieldId];
    var lookerType = mapFieldType_(meta.type, meta.options);

    // Skip fields we can't map (like buttons)
    if (lookerType === null) continue;

    if (isMetricType_(meta.type, meta.options)) {
      fields.newMetric()
        .setId(airtableFieldId)
        .setName(meta.name)
        .setType(lookerType)
        .setAggregation(aggregations.SUM);
    } else {
      fields.newDimension()
        .setId(airtableFieldId)
        .setName(meta.name)
        .setType(lookerType);
    }
  }

  return fields;
}
