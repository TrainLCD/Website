# Legacy PostgreSQL schema

The schema and migrations in this directory describe the source database used before the Cloudflare D1 cutover. They document the tables read by the import command.

The active schema is in [apps/status/migrations](../apps/status/migrations). Follow the [status app migration guide](../apps/status/README.md) to import records and verify their contents.

## Entity Relationship Diagram

For a visual representation of the database structure and relationships, see [ER_DIAGRAM.md](./ER_DIAGRAM.md).

## Database Schema Overview

The schema is designed to store status and incident information for TrainLCD services in a normalized structure:

### Tables

#### `service_definitions`
Service catalog containing all available services (mobile apps, APIs, platform features).

**Key fields:**
- `id` (PK): Unique service identifier
- `category`: Service category (application, api, platform, support)
- `label_ja`, `label_en`: Bilingual service labels
- `description_ja`, `description_en`: Bilingual service descriptions

#### `service_status_snapshots`
Current status snapshots for each service.

**Key fields:**
- `id` (PK): Auto-increment ID
- `service_id` (FK): References service_definitions
- `status`: Current status (operational, maintenance, degraded, outage, etc.)
- `summary_ja`, `summary_en`: Bilingual status summaries
- `status_since`: When this status began
- `updated_at`: When this snapshot was last updated

#### `incident_histories`
Historical record of incidents affecting services.

**Key fields:**
- `id` (PK): Unique incident identifier (URN format)
- `slug`: URL-friendly identifier (unique)
- `incident_impact`: Overall incident impact level
- `title_ja`, `title_en`: Bilingual incident titles
- `description_ja`, `description_en`: Bilingual incident descriptions
- `published_at`: When the incident was published
- `started_at`: When the incident started
- `resolved_at`: When the incident was resolved (nullable)
- `cause_ja`, `cause_en`: Bilingual root cause analysis (nullable)
- `external_link`: Link to external resources (nullable)

#### `incident_updates`
Timeline of updates for each incident.

**Key fields:**
- `id` (PK): Unique update identifier
- `incident_id` (FK): References incident_histories
- `status`: Status at time of update
- `body_ja`, `body_en`: Bilingual update content
- `created_at`: When the update was posted

#### `affected_services`
Junction table linking incidents to affected services (many-to-many).

**Key fields:**
- `incident_id` (FK): References incident_histories
- `service_id` (FK): References service_definitions
- Composite primary key on (incident_id, service_id)
