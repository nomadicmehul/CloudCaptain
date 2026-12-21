---
title: "Azure Storage & Databases"
sidebar_label: "Storage & Databases"
description: "Azure storage accounts, blob tiers, SAS vs Entra ID, Azure SQL, Cosmos DB, PostgreSQL"
sidebar_position: 7
---

# Azure Storage & Databases

Storage and data services are the biggest block of the AZ-104 exam and the part of Azure where most real-world mistakes happen: public containers, long-lived access keys, backups nobody has tested. This guide covers the services you will meet most often, with `az` CLI and Terraform examples you can run in a sandbox subscription.

Every example uses a resource group called `rg-data-demo` in `eastus`. Storage account names must be globally unique, 3 to 24 characters, lowercase letters and digits only, so replace `stdatademo001` with your own.

```bash
az login
az group create --name rg-data-demo --location eastus
```

## Storage Accounts

A **storage account** is the top-level container for Azure's data services. It gives you a unique namespace (`https://<account>.blob.core.windows.net`) and a single place to set redundancy, networking and encryption rules.

| Service | What it stores | Typical use |
|:--------|:---------------|:------------|
| **Blob Storage** | Unstructured objects (block, append, page blobs) | Backups, media, logs, static sites, data lakes |
| **Azure Files** | SMB and NFS file shares | Lift-and-shift file servers, shared config |
| **Queue Storage** | Simple messages up to 64 KB | Decoupling workers from web apps |
| **Table Storage** | Schemaless key/attribute rows | Cheap NoSQL for simple lookups |
| **Managed Disks** | Block volumes for VMs | OS and data disks (billed separately from accounts) |

### Account kinds and performance tiers

Use **StorageV2 (general-purpose v2)** for almost everything. It supports all services, all access tiers and all redundancy options. Premium accounts (`BlockBlobStorage`, `FileStorage`) trade price for low latency and are chosen by workload, not by default.

Turn on **hierarchical namespace** (`--hns true`) to get Azure Data Lake Storage Gen2: real directories, POSIX-style ACLs and faster rename operations. This must be chosen at creation time for new accounts, so decide early if analytics is on the roadmap.

### Redundancy options

| Option | Copies | Protects against | Notes |
|:-------|:-------|:-----------------|:------|
| **LRS** | 3 in one datacenter | Disk and rack failure | Cheapest; no protection from a datacenter loss |
| **ZRS** | 3 across availability zones | A zone outage | Region must support zones |
| **GRS** | LRS plus async copy to the paired region | A regional disaster | Secondary is not readable |
| **RA-GRS** | GRS with read access to the secondary | Regional disaster with read failover | Reads may lag behind writes |
| **GZRS** | ZRS in primary plus async copy to paired region | Zone and region failure | Strongest standard option |
| **RA-GZRS** | GZRS with read access to the secondary | Same, with readable secondary | Highest cost |

Exam tip: asynchronous replication means a regional failover can lose the most recent writes. The `LastSyncTime` property tells you how far behind the secondary is.

### Create a secure storage account

```bash
az storage account create \
  --name stdatademo001 \
  --resource-group rg-data-demo \
  --location eastus \
  --sku Standard_ZRS \
  --kind StorageV2 \
  --access-tier Hot \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false \
  --https-only true
```

The `--allow-blob-public-access false` flag blocks anonymous access at the account level, so a single mistaken container setting cannot expose data.

The same account in Terraform:

```hcl
terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
  }
}

provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}

variable "subscription_id" {
  type = string
}

resource "azurerm_resource_group" "data" {
  name     = "rg-data-demo"
  location = "eastus"
}

resource "azurerm_storage_account" "demo" {
  name                            = "stdatademo001"
  resource_group_name             = azurerm_resource_group.data.name
  location                        = azurerm_resource_group.data.location
  account_tier                    = "Standard"
  account_replication_type        = "ZRS"
  account_kind                    = "StorageV2"
  access_tier                     = "Hot"
  min_tls_version                 = "TLS1_2"
  https_traffic_only_enabled      = true
  allow_nested_items_to_be_public = false

  blob_properties {
    versioning_enabled = true

    delete_retention_policy {
      days = 14
    }

    container_delete_retention_policy {
      days = 7
    }
  }
}

resource "azurerm_storage_container" "data" {
  name                  = "data"
  storage_account_name  = azurerm_storage_account.demo.name
  container_access_type = "private"
}
```

## Blob Storage

Blobs live in **containers**, and containers live in a storage account. Blob names can include slashes, which look like folders in tools but are only part of the name unless hierarchical namespace is enabled.

```bash
az storage container create \
  --account-name stdatademo001 \
  --name data \
  --auth-mode login

az storage blob upload \
  --account-name stdatademo001 \
  --container-name data \
  --name reports/2026-12.csv \
  --file ./2026-12.csv \
  --auth-mode login

az storage blob list \
  --account-name stdatademo001 \
  --container-name data \
  --prefix reports/ \
  --auth-mode login \
  --output table
```

`--auth-mode login` uses your Entra ID identity instead of an account key. For this to work your user needs a data-plane role such as **Storage Blob Data Contributor**. Being `Owner` of the subscription is not enough, because management-plane roles do not grant access to blob data on their own.

```bash
STORAGE_ID=$(az storage account show \
  --name stdatademo001 \
  --resource-group rg-data-demo \
  --query id --output tsv)

az role assignment create \
  --assignee "$(az ad signed-in-user show --query id --output tsv)" \
  --role "Storage Blob Data Contributor" \
  --scope "$STORAGE_ID"
```

Role assignments can take a few minutes to propagate.

### Access tiers

| Tier | Best for | Storage cost | Access cost | Minimum retention |
|:-----|:---------|:-------------|:------------|:------------------|
| **Hot** | Data used constantly | Highest | Lowest | None |
| **Cool** | Infrequent access, such as short-term backups | Lower | Higher | 30 days |
| **Cold** | Rarely accessed data that must stay online | Lower still | Higher still | 90 days |
| **Archive** | Long-term retention, compliance | Lowest | Highest | 180 days |

Moving or deleting a blob before the minimum retention period ends triggers an **early deletion charge**. The Archive tier is **offline**: you cannot read a blob until you rehydrate it back to Hot, Cool or Cold. Standard-priority rehydration can take up to 15 hours, while high priority is faster for small blobs but costs more.

```bash
az storage blob set-tier \
  --account-name stdatademo001 \
  --container-name data \
  --name reports/2026-12.csv \
  --tier Cool \
  --auth-mode login

az storage blob set-tier \
  --account-name stdatademo001 \
  --container-name data \
  --name reports/2025-01.csv \
  --tier Hot \
  --rehydrate-priority Standard \
  --auth-mode login
```

The account-level `--access-tier` sets only the default for blobs that do not have their own tier. It can be `Hot` or `Cool`; Cold and Archive are set per blob or by lifecycle rules.

### Lifecycle management

Instead of moving blobs by hand, define a **lifecycle management policy**. Rules run once a day and can tier or delete blobs based on age or last access time.

Save this as `policy.json`:

```json
{
  "rules": [
    {
      "enabled": true,
      "name": "age-out-logs",
      "type": "Lifecycle",
      "definition": {
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["data/logs/"]
        },
        "actions": {
          "baseBlob": {
            "tierToCool": { "daysAfterModificationGreaterThan": 30 },
            "tierToArchive": { "daysAfterModificationGreaterThan": 90 },
            "delete": { "daysAfterModificationGreaterThan": 365 }
          },
          "snapshot": {
            "delete": { "daysAfterCreationGreaterThan": 90 }
          }
        }
      }
    }
  ]
}
```

Then apply it:

```bash
az storage account management-policy create \
  --account-name stdatademo001 \
  --resource-group rg-data-demo \
  --policy @policy.json
```

Note that `prefixMatch` starts with the container name (`data/logs/`), not just the blob path. The equivalent Terraform:

```hcl
resource "azurerm_storage_management_policy" "logs" {
  storage_account_id = azurerm_storage_account.demo.id

  rule {
    name    = "age-out-logs"
    enabled = true

    filters {
      blob_types   = ["blockBlob"]
      prefix_match = ["data/logs/"]
    }

    actions {
      base_blob {
        tier_to_cool_after_days_since_modification_greater_than    = 30
        tier_to_archive_after_days_since_modification_greater_than = 90
        delete_after_days_since_modification_greater_than          = 365
      }

      snapshot {
        delete_after_days_since_creation_greater_than = 90
      }
    }
  }
}
```

### Data protection

Three features together cover most accidental-deletion scenarios:

- **Soft delete for blobs** keeps deleted blobs for a retention window.
- **Soft delete for containers** does the same for whole containers.
- **Blob versioning** keeps previous versions automatically when a blob is overwritten.

```bash
az storage account blob-service-properties update \
  --account-name stdatademo001 \
  --resource-group rg-data-demo \
  --enable-delete-retention true \
  --delete-retention-days 14 \
  --enable-container-delete-retention true \
  --container-delete-retention-days 7 \
  --enable-versioning true
```

For compliance data, add an **immutability policy** (WORM) on a container so blobs cannot be modified or deleted until the retention period ends. Treat locked policies as permanent and test them on a throwaway account first.

## Authorizing Access: SAS vs Entra ID

Every request to storage must be authorized. Azure offers four main methods.

| Method | How it works | Use it when |
|:-------|:-------------|:------------|
| **Microsoft Entra ID** (RBAC) | Identity-based tokens and data-plane roles | Default choice for people, apps and managed identities |
| **User delegation SAS** | Time-limited URL signed with Entra credentials | You must give a third party limited, temporary access |
| **Service or account SAS** | URL signed with the account key | Legacy tools that cannot use Entra ID |
| **Shared Key** | Full-access account key in a header | Avoid; it is root access to the account |

Microsoft recommends Entra ID authorization wherever possible. Account keys grant unrestricted access, cannot be scoped to a user and cannot be audited per caller. A **shared access signature (SAS)** is a signed URL that carries permissions, a start and expiry time, and optionally an allowed IP range and protocol. A **user delegation SAS** is signed by Entra ID credentials rather than the account key, so revoking the underlying role or the delegation key revokes the SAS.

```bash
EXPIRY=$(date -u -d "+1 hour" '+%Y-%m-%dT%H:%MZ')

az storage blob generate-sas \
  --account-name stdatademo001 \
  --container-name data \
  --name reports/2026-12.csv \
  --permissions r \
  --expiry "$EXPIRY" \
  --https-only \
  --as-user \
  --auth-mode login \
  --full-uri
```

Keep SAS lifetimes short, grant the narrowest permission (`r` for read), and prefer a **stored access policy** when you need to revoke a service SAS without rotating the account key.

Once every client uses Entra ID, disable key-based access entirely:

```bash
az storage account update \
  --name stdatademo001 \
  --resource-group rg-data-demo \
  --allow-shared-key-access false
```

Test this first. Tools and Terraform configurations that rely on account keys will start failing, and the Terraform provider needs `storage_use_azuread = true` in its `provider` block to manage blobs and containers without keys.

For network protection, combine authorization with **firewall rules**, **service endpoints** or **private endpoints**. A private endpoint gives the account a private IP in your VNet, and you can then set the default network rule to deny public traffic.

```bash
az storage account update \
  --name stdatademo001 \
  --resource-group rg-data-demo \
  --default-action Deny \
  --bypass AzureServices
```

See [Security & Identity](/docs/cloud/azure/security-identity) for RBAC, managed identities and Key Vault.

## Azure SQL Database

**Azure SQL Database** is a fully managed relational database based on the SQL Server engine. Microsoft handles patching, backups and high availability, so you manage schema, queries and access.

Deployment options to know:

| Option | What it is | Choose it for |
|:-------|:-----------|:--------------|
| **Single database** | One isolated database with its own resources | Most new cloud applications |
| **Elastic pool** | Databases sharing a pool of resources | Many databases with uneven, unpredictable load |
| **Managed Instance** | Near-complete SQL Server compatibility inside a VNet | Migrating existing SQL Server workloads with minimal changes |
| **SQL Server on a VM** | Full control of the OS and instance | Features not available in managed offerings |

Purchasing models are **vCore** (choose compute and storage independently, with a serverless option that auto-pauses when idle) and **DTU** (a bundled measure that is simpler but less flexible).

### Create a server and a serverless database

```bash
az sql server create \
  --name sql-data-demo-001 \
  --resource-group rg-data-demo \
  --location eastus \
  --admin-user sqladminuser \
  --admin-password "$SQL_ADMIN_PASSWORD" \
  --minimal-tls-version 1.2

az sql db create \
  --resource-group rg-data-demo \
  --server sql-data-demo-001 \
  --name appdb \
  --edition GeneralPurpose \
  --family Gen5 \
  --capacity 2 \
  --compute-model Serverless \
  --auto-pause-delay 60
```

Set `SQL_ADMIN_PASSWORD` in your shell first and never commit it. In production, configure **Microsoft Entra-only authentication** so no SQL password exists at all.

New servers block all connections until you add firewall rules. Allow your own IP for testing:

```bash
MY_IP=$(curl -s https://api.ipify.org)

az sql server firewall-rule create \
  --resource-group rg-data-demo \
  --server sql-data-demo-001 \
  --name allow-my-ip \
  --start-ip-address "$MY_IP" \
  --end-ip-address "$MY_IP"
```

The Terraform version:

```hcl
variable "sql_admin_password" {
  type      = string
  sensitive = true
}

resource "azurerm_mssql_server" "demo" {
  name                         = "sql-data-demo-001"
  resource_group_name          = azurerm_resource_group.data.name
  location                     = azurerm_resource_group.data.location
  version                      = "12.0"
  administrator_login          = "sqladminuser"
  administrator_login_password = var.sql_admin_password
  minimum_tls_version          = "1.2"
}

resource "azurerm_mssql_database" "app" {
  name                        = "appdb"
  server_id                   = azurerm_mssql_server.demo.id
  sku_name                    = "GP_S_Gen5_2"
  min_capacity                = 0.5
  auto_pause_delay_in_minutes = 60
  max_size_gb                 = 32

  short_term_retention_policy {
    retention_days = 14
  }

  long_term_retention_policy {
    weekly_retention  = "P4W"
    monthly_retention = "P12M"
    yearly_retention  = "P5Y"
    week_of_year      = 1
  }
}
```

### Backups and recovery

Azure SQL Database takes full, differential and transaction log backups automatically. You get:

- **Point-in-time restore (PITR)** within the short-term retention window, which can be set from 1 to 35 days.
- **Long-term retention (LTR)** for weekly, monthly or yearly full backups kept for up to 10 years.
- **Geo-restore** from geo-replicated backups if the region is lost.
- **Active geo-replication** and **failover groups** for near-zero data loss across regions.

```bash
az sql db str-policy set \
  --resource-group rg-data-demo \
  --server sql-data-demo-001 \
  --name appdb \
  --retention-days 14

az sql db restore \
  --resource-group rg-data-demo \
  --server sql-data-demo-001 \
  --name appdb \
  --dest-name appdb-restored \
  --time "2026-12-18T10:00:00Z"
```

A restore always creates a **new** database. It never overwrites the original, so you can compare data before swapping names or copying rows back.

## Azure Cosmos DB

**Azure Cosmos DB** is a globally distributed, multi-model NoSQL database with single-digit millisecond reads and writes. The NoSQL (formerly Core/SQL) API is the default choice for new projects. Other APIs cover MongoDB, Cassandra, Gremlin and Table workloads.

Capacity is measured in **Request Units per second (RU/s)**. Every operation costs some number of RUs, and a point read of a 1 KB item costs about 1 RU. You can provision throughput (manual or autoscale) or use a serverless account for spiky, low-volume workloads.

The most important design decision is the **partition key**. Cosmos DB spreads data across physical partitions by hashing this key, so choose a property with high cardinality and even access, such as `customerId`. A key like `country` creates hot partitions, and a low-cardinality key caps your scale.

### Consistency levels

Cosmos DB offers five levels, trading consistency against latency and availability. This is a favorite exam topic.

| Level | Guarantee | Trade-off |
|:------|:----------|:----------|
| **Strong** | Reads always see the latest committed write (linearizable) | Highest latency; not available with multi-region writes |
| **Bounded staleness** | Reads lag writes by at most K versions or T time | Strong-like ordering with a tunable lag |
| **Session** | Within one client session, reads see that session's own writes | Default; best balance for most apps |
| **Consistent prefix** | Reads never see out-of-order writes | Possibly stale, but always in order |
| **Eventual** | Replicas converge eventually, with no ordering guarantee | Lowest latency and cost |

```bash
az cosmosdb create \
  --name cosmos-data-demo-001 \
  --resource-group rg-data-demo \
  --default-consistency-level Session \
  --locations regionName=eastus failoverPriority=0 isZoneRedundant=False

az cosmosdb sql database create \
  --account-name cosmos-data-demo-001 \
  --resource-group rg-data-demo \
  --name appdb

az cosmosdb sql container create \
  --account-name cosmos-data-demo-001 \
  --resource-group rg-data-demo \
  --database-name appdb \
  --name orders \
  --partition-key-path "/customerId" \
  --throughput 400
```

Clients can request a **weaker** consistency level than the account default, but never a stronger one.

```hcl
resource "azurerm_cosmosdb_account" "demo" {
  name                = "cosmos-data-demo-001"
  location            = azurerm_resource_group.data.location
  resource_group_name = azurerm_resource_group.data.name
  offer_type          = "Standard"
  kind                = "GlobalDocumentDB"

  consistency_policy {
    consistency_level = "Session"
  }

  geo_location {
    location          = azurerm_resource_group.data.location
    failover_priority = 0
  }
}

resource "azurerm_cosmosdb_sql_database" "app" {
  name                = "appdb"
  resource_group_name = azurerm_resource_group.data.name
  account_name        = azurerm_cosmosdb_account.demo.name
}

resource "azurerm_cosmosdb_sql_container" "orders" {
  name                = "orders"
  resource_group_name = azurerm_resource_group.data.name
  account_name        = azurerm_cosmosdb_account.demo.name
  database_name       = azurerm_cosmosdb_sql_database.app.name
  partition_key_path  = "/customerId"
  throughput          = 400
}
```

Cosmos DB backups come in two modes: **periodic** (the default, with a configurable interval and retention) and **continuous**, which allows point-in-time restore to any second within 7 or 30 days. Continuous mode is the better choice for production data.

## Azure Database for PostgreSQL Flexible Server

**Flexible Server** is the current managed PostgreSQL offering on Azure. It runs standard community PostgreSQL, gives you control over maintenance windows, and supports zone-redundant high availability and stop/start to save money on dev databases. It replaces the older Single Server deployment option, which is retired, so new work should always use Flexible Server.

| Compute tier | Use for |
|:-------------|:--------|
| **Burstable** | Dev, test and low-traffic apps |
| **General Purpose** | Most production workloads |
| **Memory Optimized** | Large caches, analytics, heavy joins |

```bash
az postgres flexible-server create \
  --resource-group rg-data-demo \
  --name pg-data-demo-001 \
  --location eastus \
  --admin-user pgadmin \
  --admin-password "$PG_ADMIN_PASSWORD" \
  --tier Burstable \
  --sku-name Standard_B1ms \
  --storage-size 32 \
  --version 16 \
  --backup-retention 7 \
  --public-access None
```

`--public-access None` skips the public endpoint. For private access, create the server with `--vnet` and `--subnet` so it is reachable only from your virtual network.

```hcl
variable "pg_admin_password" {
  type      = string
  sensitive = true
}

resource "azurerm_postgresql_flexible_server" "demo" {
  name                   = "pg-data-demo-001"
  resource_group_name    = azurerm_resource_group.data.name
  location               = azurerm_resource_group.data.location
  version                = "16"
  administrator_login    = "pgadmin"
  administrator_password = var.pg_admin_password
  sku_name               = "B_Standard_B1ms"
  storage_mb             = 32768
  backup_retention_days  = 7
}
```

### Backups and restore

Flexible Server takes automatic backups and keeps them for 7 to 35 days. Choose **geo-redundant backup** at creation time (`--geo-redundant-backup Enabled`) if you need to restore into the paired region. Point-in-time restore always produces a new server:

```bash
az postgres flexible-server restore \
  --resource-group rg-data-demo \
  --name pg-data-demo-restored \
  --source-server pg-data-demo-001 \
  --restore-time "2026-12-18T10:00:00Z"
```

## Backup and Recovery Checklist

- Know your **RPO** (how much data you can lose) and **RTO** (how long you can be down) before choosing redundancy and backup settings.
- Enable soft delete and versioning on every storage account that holds data you care about.
- Use **Azure Backup** for VMs, Azure Files and managed disks, and set up a Recovery Services vault or Backup vault.
- **Test restores.** A backup you have never restored is a hope, not a plan.
- Apply a **resource lock** (`CanNotDelete`) on production storage accounts and databases.
- Log access with diagnostic settings sent to Log Analytics, and alert on unusual deletes.

## Choosing the Right Service

| If you need... | Choose |
|:---------------|:-------|
| Files, images, backups, logs | Blob Storage |
| A lift-and-shift SMB file share | Azure Files |
| A relational database with SQL Server features | Azure SQL Database or Managed Instance |
| An open-source relational database | PostgreSQL Flexible Server |
| Global distribution and flexible schemas at scale | Cosmos DB |
| Big-data analytics on files | Blob Storage with hierarchical namespace (Data Lake Gen2) |

## AWS Equivalents

| Azure | AWS |
|:------|:----|
| Storage account | No single equivalent; S3 buckets are configured one by one |
| Blob Storage | Amazon S3 |
| Hot, Cool, Cold, Archive tiers | S3 Standard, Standard-IA, Glacier Instant Retrieval, Glacier Flexible Retrieval and Deep Archive |
| Lifecycle management policy | S3 Lifecycle rules |
| Blob versioning and soft delete | S3 Versioning |
| User delegation SAS | S3 pre-signed URLs |
| Azure RBAC data roles | IAM policies and bucket policies |
| Azure Files | Amazon EFS and FSx |
| Managed Disks | Amazon EBS |
| Azure SQL Database | Amazon RDS for SQL Server |
| PostgreSQL Flexible Server | Amazon RDS for PostgreSQL or Aurora PostgreSQL |
| Cosmos DB | Amazon DynamoDB |
| Azure Backup | AWS Backup |

Services are similar but not identical. For example, Cosmos DB offers five tunable consistency levels while DynamoDB offers eventually consistent and strongly consistent reads. See [AWS Databases & Storage](/docs/cloud/aws/databases-storage) for the other side of the comparison.

## Clean Up

Delete the demo resources to avoid charges:

```bash
az group delete --name rg-data-demo --yes --no-wait
```

## Key Takeaways

- Use **StorageV2** accounts, block public access, and require TLS 1.2 or later.
- Prefer **Entra ID** and **user delegation SAS** over account keys, and disable shared key access once you can.
- Automate tiering with **lifecycle management**, and watch the minimum retention periods to avoid early deletion fees.
- Pick the Cosmos DB **partition key** carefully, because it is hard to change later, and understand all five consistency levels.
- Use **Flexible Server** for new PostgreSQL workloads, and always test restores.

## Further Reading

- [Azure Blob Storage documentation](https://learn.microsoft.com/en-us/azure/storage/blobs/)
- [Azure SQL Database documentation](https://learn.microsoft.com/en-us/azure/azure-sql/database/)
- [Azure Cosmos DB consistency levels](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels)
- [Azure Database for PostgreSQL Flexible Server](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/)
- [Azure Fundamentals](/docs/cloud/azure/fundamentals) and [Exam Prep](/docs/cloud/azure/exam-prep) for AZ-900 and AZ-104 practice questions
