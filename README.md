# Airtable Connector for Looker Studio

A free, open-source community connector that lets you visualize your Airtable data directly in Google Looker Studio. No middleware, no monthly fees, no third-party services.

![Airtable Connector Preview](preview.png)

## Features

- **Direct connection** — Airtable to Looker Studio, no Google Sheets middleware needed
- **Dynamic configuration** — Browse and select your bases, tables, and views from dropdown menus
- **Automatic schema detection** — Field types are mapped automatically (text, numbers, dates, currency, checkboxes, selects, formulas, rollups, and more)
- **Full pagination** — Handles tables with thousands of records
- **Rate limit handling** — Automatic retry with exponential backoff for Airtable's API limits
- **25+ field types supported** — Including formulas, rollups, lookups, collaborators, attachments, and AI text fields
- **View filtering** — Connect to a specific Airtable view to pre-filter your data
- **Self-hosted** — You deploy your own copy. Your data flows directly from Airtable to Looker Studio through your own Apps Script instance

## Quick Start

### Prerequisites

- A Google account
- An Airtable account with at least one base
- An Airtable [Personal Access Token](https://airtable.com/create/tokens)

### Step 1: Create a Personal Access Token

1. Go to [airtable.com/create/tokens](https://airtable.com/create/tokens)
2. Click **Create new token**
3. Give it a name (e.g., "Looker Studio Connector")
4. Add these scopes:
   - `data.records:read` — to read your table data
   - `schema.bases:read` — to read base/table/field metadata
5. Under **Access**, add the bases you want to connect (or select "All current and future bases")
6. Click **Create token** and copy it

### Step 2: Deploy the Connector

1. Go to [script.google.com](https://script.google.com) and create a new project
2. Rename the project to "Airtable Connector"
3. Delete the default `Code.gs` content
4. Create five script files and paste the contents from this repo's `src/` folder:
   - `main.gs` — Entry point and core connector functions
   - `auth.gs` — Authentication handling
   - `airtable.gs` — Airtable API client
   - `schema.gs` — Field type mapping
   - `values.gs` — Value conversion
5. Replace the contents of `appsscript.json` with the one from this repo's `src/` folder (click the gear icon → Show "appsscript.json" manifest file in editor)
6. Click **Deploy** → **Test deployments** → **Select type: Community Connector**
7. Copy the **Head Deployment ID** (starts with `AKfycb...`)

### Step 3: Connect in Looker Studio

1. Open this URL in your browser, replacing `YOUR_DEPLOYMENT_ID` with the ID you copied:
   ```
   https://lookerstudio.google.com/datasources/create?connectorId=YOUR_DEPLOYMENT_ID
   ```
2. Enter your Airtable Personal Access Token when prompted
3. Select your **Base** → **Table** → **View** from the dropdown menus
4. Click **Connect** — your Airtable fields will appear as dimensions and metrics

## Supported Field Types

| Airtable Field Type | Looker Studio Type | Notes |
|---|---|---|
| Single line text | Text | |
| Long text / Rich text | Text | |
| Number | Number | |
| Currency | Currency | Auto-detects currency symbol (25+ currencies) |
| Percent | Percent | |
| Date | Date (YYYYMMDD) | |
| Date & Time | DateTime (YYYYMMDDHHmmss) | |
| Checkbox | Boolean | |
| Single select | Text | |
| Multiple select | Text | Comma-separated |
| Email | Text | |
| URL | URL | |
| Phone | Text | |
| Formula | Auto-detected | Maps based on formula result type |
| Rollup | Auto-detected | Maps based on rollup result type |
| Lookup | Text | Values joined with comma |
| Linked records | Text | Record IDs, comma-separated |
| Attachments | Text | URLs, comma-separated |
| Collaborator | Text | Name or email |
| Created time | DateTime | |
| Last modified time | DateTime | |
| Created by | Text | User name |
| Last modified by | Text | User name |
| Auto number | Number | |
| Rating | Number | |
| Duration | Number | Value in seconds |
| Barcode | Text | |
| AI text | Text | |
| Button | Skipped | Not data |

## Built-in Fields

In addition to your Airtable fields, the connector adds:

- **Record ID** — The unique Airtable record identifier (`rec...`)
- **Created Time** — When the record was created

## Limitations

- **Record count**: Apps Script has a 6-minute execution timeout. Tables with ~10,000+ records may approach this limit depending on the number of fields
- **API rate limit**: Airtable allows 5 requests per second per base. The connector handles this with automatic retry, but very large tables may be slow on first load
- **URL fetch quota**: Google limits Apps Script to 20,000 URL fetch calls per day (consumer Gmail) or 100,000 per day (Google Workspace)
- **Data freshness**: Looker Studio automatically refreshes community connector data every 12 hours (free accounts). Google Workspace users can configure 1, 4, 6, or 12-hour intervals. Looker Studio Pro supports down to 15 minutes. You can always manually refresh by clicking the refresh icon in the report toolbar. This is a Looker Studio platform limit, not a connector limit
- **Airtable API pagination**: Returns 100 records per page. A 5,000-record table requires 50 API calls

## Troubleshooting

**"Invalid or expired Airtable token"**
- Regenerate your token at [airtable.com/create/tokens](https://airtable.com/create/tokens)
- Make sure the token has `data.records:read` and `schema.bases:read` scopes
- Re-enter the token in the connector settings

**"Access denied" or "Resource not found"**
- Check that your token has access to the specific base you're trying to connect
- The base or table may have been renamed or deleted

**No data appearing in Looker Studio**
- Verify the table has records in Airtable
- Check if you selected a view that filters out all records
- Try selecting "All records" as the view

**Timeout errors with large tables**
- Use a view that filters to a smaller subset of records
- Consider splitting very large tables across multiple data sources

## How It Works

```
Looker Studio → Your Apps Script (this connector) → Airtable API
```

1. **Authentication**: You provide an Airtable Personal Access Token. It's stored securely in Apps Script's `PropertiesService` (only accessible by you)
2. **Configuration**: The connector calls Airtable's metadata API to list your bases, tables, and views in dropdown menus
3. **Schema**: When you connect, it reads your table's field definitions and maps them to Looker Studio types
4. **Data**: On each report load/refresh, it fetches records from Airtable (with pagination) and transforms them into the format Looker Studio expects

Your data never passes through any third-party server. It flows directly from Airtable's API to your Apps Script instance to Looker Studio.

## Project Structure

```
looker-studio-airtable-connector/
├── src/
│   ├── main.gs        # getAuthType, getConfig, getSchema, getData
│   ├── auth.gs        # Token storage and validation
│   ├── airtable.gs    # Airtable API client (fetch, paginate, retry)
│   ├── schema.gs      # Field type detection and mapping
│   └── values.gs      # Value conversion (dates, selects, formulas, etc.)
│   └── appsscript.json # Apps Script manifest (connector metadata)
├── claude-skills/     # Claude Code skill files for connector development
├── README.md
└── LICENSE            # MIT
```

## Building Your Own Connectors

This repository includes a Claude Skill file (`claude-skills/skills/building-looker-studio-connectors/`) that helps you build new Looker Studio community connectors using AI. The skill contains:

- All 7 authentication types with complete implementations
- Stepped configuration patterns with dynamic dropdowns
- Field type mapping (106 Looker Studio types)
- Pagination patterns (offset, page, cursor)
- Caching strategies and limits
- Common bugs and solutions

## License

MIT — see [LICENSE](LICENSE).

## Author

**Toufik** — Data Engineer & Automation Builder

[databytoufik.com](https://databytoufik.com) · [Medium](https://medium.com/@databytoufik) · [GitHub](https://github.com/databytoufik)
