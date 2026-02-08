/**
 * Airtable Connector for Looker Studio
 * Free & Open Source — https://github.com/databytoufik/looker-studio-airtable-connector
 *
 * Entry point. Implements the four required Community Connector functions:
 * getAuthType, getConfig, getSchema, getData
 */

var cc = DataStudioApp.createCommunityConnector();

/**
 * Returns the auth type for this connector.
 * Uses KEY auth — the user provides an Airtable Personal Access Token.
 */
function getAuthType() {
  return cc.newAuthTypeResponse()
    .setAuthType(cc.AuthType.KEY)
    .setHelpUrl('https://airtable.com/create/tokens')
    .build();
}

/**
 * Configuration form shown to users when they add the connector.
 * Uses stepped config: Step 1 selects base, Step 2 selects table, Step 3 selects view.
 */
function getConfig(request) {
  var config = cc.getConfig();
  var configParams = request.configParams || {};

  config.newInfo()
    .setId('instructions')
    .setText('Connect your Airtable base to Looker Studio. Your token needs data.records:read and schema.bases:read scopes.');

  // Step 1: Base selection — always shown
  var baseSelect = config.newSelectSingle()
    .setId('baseId')
    .setName('Base')
    .setHelpText('Select your Airtable base')
    .setIsDynamic(true);

  // Populate bases from Airtable API
  if (isAuthValid()) {
    try {
      var bases = fetchBases_();
      for (var i = 0; i < bases.length; i++) {
        baseSelect.addOption(
          config.newOptionBuilder()
            .setLabel(bases[i].name)
            .setValue(bases[i].id)
        );
      }
    } catch (e) {
      // If we can't fetch bases, the select will be empty and the user will see an error
    }
  }

  // Step 2: Table selection — shown after base is selected
  if (configParams.baseId) {
    var tableSelect = config.newSelectSingle()
      .setId('tableId')
      .setName('Table')
      .setHelpText('Select the table to connect')
      .setIsDynamic(true);

    try {
      var tables = fetchTables_(configParams.baseId);
      for (var j = 0; j < tables.length; j++) {
        tableSelect.addOption(
          config.newOptionBuilder()
            .setLabel(tables[j].name)
            .setValue(tables[j].id)
        );
      }
    } catch (e) {
      // Table fetch failed
    }
  }

  // Step 3: View selection — shown after table is selected
  if (configParams.baseId && configParams.tableId) {
    var viewSelect = config.newSelectSingle()
      .setId('viewId')
      .setName('View (optional)')
      .setHelpText('Select a view to filter records, or leave as "All records"');

    viewSelect.addOption(
      config.newOptionBuilder()
        .setLabel('All records')
        .setValue('_all')
    );

    try {
      var tablesForViews = fetchTables_(configParams.baseId);
      var selectedTable = null;
      for (var k = 0; k < tablesForViews.length; k++) {
        if (tablesForViews[k].id === configParams.tableId) {
          selectedTable = tablesForViews[k];
          break;
        }
      }
      if (selectedTable && selectedTable.views) {
        for (var v = 0; v < selectedTable.views.length; v++) {
          viewSelect.addOption(
            config.newOptionBuilder()
              .setLabel(selectedTable.views[v].name)
              .setValue(selectedTable.views[v].id)
          );
        }
      }
    } catch (e) {
      // View fetch failed
    }

    // All steps complete — stop stepping
    config.setIsSteppedConfig(false);
  } else {
    config.setIsSteppedConfig(true);
  }

  return config.build();
}

/**
 * Returns the schema (field definitions) for the selected Airtable table.
 */
function getSchema(request) {
  var fields = getFields_(request.configParams);
  return { schema: fields.build() };
}

/**
 * Returns data from Airtable for the requested fields.
 */
function getData(request) {
  var configParams = request.configParams;
  var requestedFieldIds = request.fields.map(function(field) {
    return field.name;
  });

  var allFields = getFields_(configParams);
  var requestedFields = allFields.forIds(requestedFieldIds);

  // Fetch all records from Airtable (handles pagination)
  var records = fetchAllRecords_(configParams);

  // Get the field metadata for type-aware value conversion
  // fieldMeta is keyed by Airtable field ID (fldXXX), each entry has { name, type, options }
  var fieldMeta = getFieldMetadata_(configParams);

  // Build rows matching the requested field order
  var rows = records.map(function(record) {
    var values = [];
    requestedFields.asArray().forEach(function(field) {
      var fieldId = field.getId();

      if (fieldId === '_airtable_record_id') {
        values.push(record.id);
      } else if (fieldId === '_airtable_created_time') {
        values.push(formatDatetime_(record.createdTime));
      } else {
        // fieldId is the Airtable field ID (fldXXX)
        // Look up the field name to access record data (Airtable returns data keyed by name)
        var meta = fieldMeta[fieldId];
        var fieldName = meta ? meta.name : fieldId;
        var rawValue = record.fields[fieldName];
        var converted = convertValue_(rawValue, meta, field.getType());
        values.push(converted);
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

/**
 * Returns true if the current user is a connector admin (shows debug errors).
 */
function isAdminUser() {
  return false;
}
