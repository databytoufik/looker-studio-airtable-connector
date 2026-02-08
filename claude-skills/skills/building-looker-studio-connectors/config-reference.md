# Config Reference

The `getConfig()` function defines the configuration form shown to users when they add your connector in Looker Studio.

## Basic Structure

```javascript
function getConfig(request) {
  var config = cc.getConfig();
  var configParams = request.configParams || {};

  // Add form elements
  config.newInfo()
    .setId('instructions')
    .setText('Configure your data source.');

  config.newTextInput()
    .setId('apiEndpoint')
    .setName('API Endpoint')
    .setHelpText('The base URL for your API')
    .setPlaceholder('https://api.example.com');

  return config.build();
}
```

## Config Element Types

### INFO

Static informational text. Not editable by the user.

```javascript
config.newInfo()
  .setId('instructions')
  .setText('Enter your API configuration. You need an API key with read permissions.');
```

### TEXTINPUT

Single-line text input.

```javascript
config.newTextInput()
  .setId('projectId')
  .setName('Project ID')
  .setHelpText('Your project identifier from the dashboard')
  .setPlaceholder('proj_abc123')
  .setAllowOverride(true);
```

**Access in `getData`:**
```javascript
var projectId = request.configParams.projectId;
```

### TEXTAREA

Multi-line text area. Good for queries, filters, or JSON config.

```javascript
config.newTextArea()
  .setId('customQuery')
  .setName('Custom Query')
  .setHelpText('Enter a custom API query (optional)')
  .setPlaceholder('{"filter": "active", "limit": 1000}');
```

### SELECT_SINGLE

Dropdown with single selection.

```javascript
var regionSelect = config.newSelectSingle()
  .setId('region')
  .setName('Region')
  .setHelpText('Select your data region');

regionSelect.addOption(config.newOptionBuilder().setLabel('US East').setValue('us-east'));
regionSelect.addOption(config.newOptionBuilder().setLabel('US West').setValue('us-west'));
regionSelect.addOption(config.newOptionBuilder().setLabel('Europe').setValue('eu'));
regionSelect.addOption(config.newOptionBuilder().setLabel('Asia Pacific').setValue('apac'));
```

**Access in `getData`:**
```javascript
var region = request.configParams.region; // "us-east", "us-west", etc.
```

### SELECT_MULTIPLE

Dropdown with multiple selection.

```javascript
var metricsSelect = config.newSelectMultiple()
  .setId('metrics')
  .setName('Metrics to Include')
  .setHelpText('Select which metrics to fetch');

metricsSelect.addOption(config.newOptionBuilder().setLabel('Revenue').setValue('revenue'));
metricsSelect.addOption(config.newOptionBuilder().setLabel('Sessions').setValue('sessions'));
metricsSelect.addOption(config.newOptionBuilder().setLabel('Users').setValue('users'));
```

**Access in `getData`:**
```javascript
// Multiple selections arrive as comma-separated string
var metrics = request.configParams.metrics; // "revenue,sessions"
var metricsArray = metrics ? metrics.split(',') : [];
```

### CHECKBOX

Boolean toggle.

```javascript
config.newCheckbox()
  .setId('includeArchived')
  .setName('Include Archived Records')
  .setHelpText('Check to include archived/deleted records');
```

**Access in `getData`:**
```javascript
// Checkbox values arrive as strings, not booleans
var includeArchived = request.configParams.includeArchived === 'true';
```

## Dynamic Dropdowns (API-Populated)

Populate dropdown options from an API call:

```javascript
function getConfig(request) {
  var config = cc.getConfig();
  var configParams = request.configParams || {};

  var projectSelect = config.newSelectSingle()
    .setId('projectId')
    .setName('Project')
    .setHelpText('Select your project');

  // Populate from API
  if (isAuthValid()) {
    try {
      var projects = fetchProjects(); // Your API call
      for (var i = 0; i < projects.length; i++) {
        projectSelect.addOption(
          config.newOptionBuilder()
            .setLabel(projects[i].name)
            .setValue(projects[i].id)
        );
      }
    } catch (e) {
      // If API fails, dropdown will be empty
      // User will see an error when they try to proceed
    }
  }

  return config.build();
}
```

## Stepped Configuration

Use stepped config when later options depend on earlier selections. Looker Studio calls `getConfig()` repeatedly as the user fills in each step.

### How It Works

1. First call: `configParams` is `undefined` or `{}`
2. User selects first field, clicks "Next"
3. Second call: `configParams` contains the first selection
4. Continue until all steps are complete
5. Set `setIsSteppedConfig(false)` on the final step

### Rules

- **Additive**: Each step adds new fields after existing ones
- **Immutable**: Previously shown fields must appear in every response
- **Idempotent**: Same inputs must produce identical outputs
- **Mark dynamic fields**: Use `.setIsDynamic(true)` on fields that drive downstream options

### Complete Example: 3-Step Config

```javascript
function getConfig(request) {
  var config = cc.getConfig();
  var configParams = request.configParams || {};

  config.newInfo()
    .setId('instructions')
    .setText('Select your data source. Choose an account, then a project, then a dataset.');

  // STEP 1: Account selection (always shown)
  var accountSelect = config.newSelectSingle()
    .setId('accountId')
    .setName('Account')
    .setHelpText('Select your account')
    .setIsDynamic(true);

  if (isAuthValid()) {
    try {
      var accounts = fetchAccounts();
      for (var i = 0; i < accounts.length; i++) {
        accountSelect.addOption(
          config.newOptionBuilder()
            .setLabel(accounts[i].name)
            .setValue(accounts[i].id)
        );
      }
    } catch (e) {}
  }

  // STEP 2: Project selection (shown after account is selected)
  if (configParams.accountId) {
    var projectSelect = config.newSelectSingle()
      .setId('projectId')
      .setName('Project')
      .setHelpText('Select the project')
      .setIsDynamic(true);

    try {
      var projects = fetchProjects(configParams.accountId);
      for (var j = 0; j < projects.length; j++) {
        projectSelect.addOption(
          config.newOptionBuilder()
            .setLabel(projects[j].name)
            .setValue(projects[j].id)
        );
      }
    } catch (e) {}
  }

  // STEP 3: Dataset selection (shown after project is selected)
  if (configParams.accountId && configParams.projectId) {
    var datasetSelect = config.newSelectSingle()
      .setId('datasetId')
      .setName('Dataset')
      .setHelpText('Select the dataset to connect');

    try {
      var datasets = fetchDatasets(configParams.accountId, configParams.projectId);
      for (var k = 0; k < datasets.length; k++) {
        datasetSelect.addOption(
          config.newOptionBuilder()
            .setLabel(datasets[k].name)
            .setValue(datasets[k].id)
        );
      }
    } catch (e) {}

    // Final step - stop stepping
    config.setIsSteppedConfig(false);
  } else {
    // More steps needed
    config.setIsSteppedConfig(true);
  }

  return config.build();
}
```

### Optional Final Step

If the last step is optional (like a view/filter selection), add a default option:

```javascript
if (configParams.accountId && configParams.projectId) {
  var viewSelect = config.newSelectSingle()
    .setId('viewId')
    .setName('View (optional)')
    .setHelpText('Select a view to filter data, or use all data');

  // Default "all" option
  viewSelect.addOption(
    config.newOptionBuilder()
      .setLabel('All records')
      .setValue('_all')
  );

  // Add actual views
  var views = fetchViews(configParams.projectId);
  for (var v = 0; v < views.length; v++) {
    viewSelect.addOption(
      config.newOptionBuilder()
        .setLabel(views[v].name)
        .setValue(views[v].id)
    );
  }

  config.setIsSteppedConfig(false);
}
```

## Date Range

Enable date range picker in Looker Studio:

```javascript
config.setDateRangeRequired(true);
```

**Access in `getData`:**
```javascript
if (request.dateRange) {
  var startDate = request.dateRange.startDate; // "2024-01-01" (YYYY-MM-DD)
  var endDate = request.dateRange.endDate;     // "2024-01-31"
}
```

## Allow Override

Let report editors change config values per-component:

```javascript
config.newTextInput()
  .setId('limit')
  .setName('Record Limit')
  .setHelpText('Maximum number of records to fetch')
  .setPlaceholder('1000')
  .setAllowOverride(true);
```

## Common Config Element Methods

| Method                    | Description                                           |
|---------------------------|-------------------------------------------------------|
| `.setId(string)`          | Unique ID (used as key in `configParams`)             |
| `.setName(string)`        | Display label shown to user                           |
| `.setHelpText(string)`    | Helper text shown below the field                     |
| `.setPlaceholder(string)` | Placeholder text (TextInput/TextArea only)            |
| `.setAllowOverride(bool)` | Allow report editors to override                      |
| `.setIsDynamic(bool)`     | Marks field as driving downstream options             |

## Config Builder Methods

| Method                             | Description                                        |
|------------------------------------|----------------------------------------------------|
| `config.newInfo()`                 | Static text display                                |
| `config.newTextInput()`            | Single-line text box                               |
| `config.newTextArea()`             | Multi-line text area                               |
| `config.newSelectSingle()`         | Single-select dropdown                             |
| `config.newSelectMultiple()`       | Multi-select dropdown                              |
| `config.newCheckbox()`             | Boolean checkbox                                   |
| `config.newOptionBuilder()`        | Creates option for select fields                   |
| `config.setDateRangeRequired(bool)`| Enable date range in Looker Studio                 |
| `config.setIsSteppedConfig(bool)`  | Enable stepped config (multi-step form)            |
| `config.build()`                   | Validates and returns the config object            |
