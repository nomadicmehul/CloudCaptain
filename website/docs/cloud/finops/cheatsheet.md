---
title: "FinOps Cheat Sheet"
sidebar_label: "Cheat Sheet"
description: "FinOps quick reference: tagging, CLI cost queries, FOCUS columns, and commitments"
sidebar_position: 2
---

# FinOps Cheat Sheet

Scannable command, SQL, and schema reference for cloud cost visibility, allocation, and commitment optimization across AWS, Azure, and GCP.

## Cost-Allocation Tags

### Recommended Tagging Schema

| Key | Purpose | Example Values | Cardinality |
|:----|:--------|:---------------|:------------|
| `cost-center` | Finance / accounting chargeback | `cc-4201`, `cc-platform` | Low |
| `owner` | Accountable team or DL | `payments-team`, `sre` | Low |
| `environment` | Isolate non-prod spend | `prod`, `staging`, `dev` | Low |
| `service` | Application or microservice | `checkout-api`, `search` | Medium |
| `project` | Initiative or product line | `apollo`, `data-lake` | Medium |
| `managed-by` | IaC provenance | `terraform`, `helm` | Low |

### Activating & Applying Allocation Tags

```bash
# AWS: list cost-allocation tags and activate a user-defined tag
aws ce list-cost-allocation-tags --status Inactive --output table
aws ce update-cost-allocation-tags-status \
  --cost-allocation-tags-status TagKey=cost-center,Status=Active TagKey=owner,Status=Active

# AWS: find resources missing cost-center (requires an AWS Resource Explorer view that includes tags)
aws resource-explorer-2 search --query-string='-tag.key:cost-center' \
  --query "Resources[].Arn" --output text

# AWS: partial check via Resource Groups Tagging API (only returns tagged or previously tagged resources)
aws resourcegroupstaggingapi get-resources \
  --query "ResourceTagMappingList[?!Tags[?Key=='cost-center']].ResourceARN" \
  --output text

# Azure: tag a resource group and list untagged resources
az tag update --resource-id "/subscriptions/<SUB_ID>/resourceGroups/<RG>" \
  --operation Merge --tags cost-center=cc-4201 owner=payments-team environment=prod

az resource list --query "[?tags.\"cost-center\"==null].{Name:name,RG:resourceGroup,Type:type}" \
  --output table

# GCP: apply cost-allocation labels to a VM instance
gcloud compute instances update my-vm --zone=us-central1-a \
  --update-labels=cost-center=cc-4201,owner=payments-team,environment=prod
```

### Default Tags in Terraform

```hcl
provider "aws" {
  region = "us-east-1"
  default_tags {
    tags = {
      cost-center = "cc-4201"
      owner       = "payments-team"
      environment = "prod"
      managed-by  = "terraform"
    }
  }
}
```

---

## CLI Cost Queries

### AWS Cost Explorer (`aws ce`) & Budgets

```bash
# Monthly unblended and amortized cost grouped by service
aws ce get-cost-and-usage \
  --time-period Start=2026-01-01,End=2026-02-01 \
  --granularity MONTHLY \
  --metrics "UnblendedCost" "AmortizedCost" \
  --group-by Type=DIMENSION,Key=SERVICE

# Daily spend grouped by a cost-allocation tag
aws ce get-cost-and-usage \
  --time-period Start=2026-01-01,End=2026-01-31 \
  --granularity DAILY \
  --metrics "UnblendedCost" \
  --group-by Type=TAG,Key=cost-center

# Forecast unblended spend (Start must be today or earlier; read next month's bucket from ForecastResultsByTime)
aws ce get-cost-forecast \
  --time-period Start=$(date +%F),End=<FIRST_OF_MONTH_AFTER_NEXT> \
  --metric UNBLENDED_COST \
  --granularity MONTHLY

# List recent cost anomalies
aws ce get-anomalies \
  --date-interval StartDate=2026-01-01,EndDate=2026-01-31

# Check Savings Plans and Reserved Instance utilization & coverage
aws ce get-savings-plans-utilization --time-period Start=2026-01-01,End=2026-02-01
aws ce get-savings-plans-coverage --time-period Start=2026-01-01,End=2026-02-01
aws ce get-reservation-utilization --time-period Start=2026-01-01,End=2026-02-01

# Fetch EC2 rightsizing recommendations
aws ce get-rightsizing-recommendation --service AmazonEC2

# Inspect configured AWS Budgets
aws budgets describe-budgets --account-id 123456789012 --output table
```

| AWS Cost Metric | Meaning |
|:----------------|:--------|
| `UnblendedCost` | Cash-basis cost on the day usage or upfront purchase occurred |
| `AmortizedCost` | Spreads upfront RI/Savings Plan fees evenly across covered usage days |
| `NetAmortizedCost` | `AmortizedCost` after enterprise discounts (EDP/PPA) and credits |
| `BlendedCost` | Averaged rate across consolidated billing accounts (avoid for FinOps) |

### Azure CLI (`az consumption` & Cost Management)

```bash
# List usage details for a date range
az consumption usage list \
  --start-date 2026-01-01 \
  --end-date 2026-01-31 \
  --query "[].{Date:usageStart,Service:consumedService,Cost:pretaxCost,Currency:currency}" \
  --output table

# List budgets in the active subscription
az consumption budget list --output table

# Inspect monthly reservation utilization summary
az consumption reservation summary list \
  --grain monthly \
  --reservation-order-id "<RESERVATION_ORDER_ID>" \
  --output table

# Show Enterprise Agreement pricesheet for a billing period
az consumption pricesheet show --billing-period-name 202601

# List scheduled Cost Management exports (requires costmanagement extension)
az costmanagement export list --scope "/subscriptions/<SUB_ID>" --output table
```

> **Note:** For Microsoft Customer Agreement (MCA) or modern subscriptions where `az consumption` is limited, query the [Azure Cost Management Query API](https://learn.microsoft.com/en-us/rest/api/cost-management/query/usage) directly with `az rest --method post`.

### GCP Billing CLI & BigQuery Billing Export

```bash
# List billing accounts, linked projects, and budgets
gcloud billing accounts list
gcloud billing projects list --billing-account="<BILLING_ACCOUNT_ID>"
gcloud billing budgets list --billing-account="<BILLING_ACCOUNT_ID>"

# Run a BigQuery billing query from the CLI
bq query --use_legacy_sql=false '
SELECT
  service.description AS service,
  ROUND(SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)), 2) AS net_cost
FROM `billing_project.billing_dataset.gcp_billing_export_v1_XXXXXX_XXXXXX_XXXXXX`
WHERE invoice.month = "202601"
GROUP BY service
ORDER BY net_cost DESC
LIMIT 15'
```

**Monthly Net Cost by Project & Label (BigQuery SQL):**

```sql
SELECT
  project.id AS project_id,
  (SELECT l.value FROM UNNEST(labels) AS l WHERE l.key = 'cost-center') AS cost_center,
  ROUND(SUM(cost), 2) AS gross_cost,
  ROUND(SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) AS c), 0)), 2) AS credits,
  ROUND(
    SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) AS c), 0)),
    2
  ) AS net_cost
FROM `billing_project.billing_dataset.gcp_billing_export_resource_v1_XXXXXX_XXXXXX_XXXXXX`
WHERE invoice.month = '202601'
GROUP BY project_id, cost_center
ORDER BY net_cost DESC;
```

---

## FOCUS Columns Reference

The [FinOps Open Cost and Usage Specification (FOCUS)](https://focus.finops.org/) normalizes billing schemas across AWS, Azure, GCP, and SaaS providers. The table and sample query below target **FOCUS 1.0–1.2** (standard in current cloud exports); in **FOCUS 1.3 and later**, `ProviderName` is replaced by `ServiceProviderName`.

| Column | Category | Description |
|:-------|:---------|:------------|
| `BilledCost` | Cost | Cash-basis charge appearing on the invoice (includes upfront commitment purchases) |
| `EffectiveCost` | Cost | Amortized cost reflecting commitment discounts and negotiated rates (primary FinOps KPI column) |
| `ListCost` | Cost | On-demand public catalog cost (`ListUnitPrice * PricingQuantity`) |
| `ContractedCost` | Cost | Cost at negotiated contract rates before commitment discounts |
| `BillingCurrency` | Currency | ISO 4217 currency code (e.g., `USD`, `EUR`) |
| `BillingPeriodStart` / `BillingPeriodEnd` | Time | Invoice window boundaries (UTC, inclusive start, exclusive end) |
| `ChargePeriodStart` / `ChargePeriodEnd` | Time | Usage or charge interval boundaries (UTC) |
| `ChargeCategory` | Classification | `Usage`, `Purchase`, `Tax`, `Credit`, or `Adjustment` |
| `ChargeFrequency` | Classification | `One-Time`, `Recurring`, or `Usage-Based` |
| `ProviderName` | Provider | Cloud/service provider in FOCUS 1.0–1.2 (e.g., `AWS`, `Microsoft`, `Google Cloud`; replaced by `ServiceProviderName` in FOCUS 1.3+) |
| `ServiceName` / `ServiceCategory` | Service | Normalized service name and taxonomy category (e.g., `Compute`, `Storage`) |
| `SubAccountId` / `SubAccountName` | Account | AWS Account ID, Azure Subscription ID, or GCP Project ID |
| `ResourceId` / `ResourceName` | Resource | Unique identifier and display name of the billed resource |
| `CommitmentDiscountId` | Commitment | Identifier of the applied RI, Savings Plan, or CUD |
| `CommitmentDiscountStatus` | Commitment | `Used` (applied to usage) or `Unused` (wasted commitment) |
| `CommitmentDiscountType` | Commitment | Provider commitment product (e.g., `Compute Savings Plan`, `Spend-based CUD`) |
| `Tags` | Allocation | Key-value map of user-defined and provider tags/labels |

### Sample FOCUS SQL Query (Effective Cost & ESR by Provider, FOCUS 1.0–1.2)

```sql
-- Group by BillingCurrency to avoid summing across different currencies
SELECT
  ProviderName,
  ServiceCategory,
  BillingCurrency,
  ROUND(SUM(ListCost), 2) AS list_cost,
  ROUND(SUM(EffectiveCost), 2) AS effective_cost,
  ROUND(
    SAFE_DIVIDE(SUM(ListCost) - SUM(EffectiveCost), SUM(ListCost)) * 100,
    2
  ) AS effective_savings_rate_pct
FROM focus_billing_data
WHERE ChargePeriodStart >= TIMESTAMP('2026-01-01')
  AND ChargePeriodStart < TIMESTAMP('2026-02-01')
  AND ChargeCategory = 'Usage'
GROUP BY ProviderName, ServiceCategory, BillingCurrency
ORDER BY effective_cost DESC;
```

---

## Savings Plans vs Reservations

| Dimension | AWS Compute Savings Plans | AWS EC2 Instance Savings Plans | AWS Standard RI | AWS Convertible RI | Azure Savings Plan (Compute) | Azure Reserved VM Instances | GCP Spend-Based CUD | GCP Resource-Based CUD |
|:----------|:--------------------------|:-------------------------------|:----------------|:-------------------|:-----------------------------|:----------------------------|:--------------------|:-----------------------|
| **Commitment Unit** | Hourly spend ($/hr) | Hourly spend ($/hr) | Instance count | Instance count | Hourly spend ($/hr) | VM count | Hourly spend ($/hr) | vCPU / RAM / GPU |
| **Term** | 1 or 3 years | 1 or 3 years | 1 or 3 years | 1 or 3 years | 1 or 3 years | 1 or 3 years | 1 or 3 years | 1 or 3 years |
| **Scope Flexibility** | EC2, Fargate, Lambda; any family, region, OS, tenancy | Single EC2 family & region; any size, OS, tenancy | Single family & region (size-flex on Linux) | Exchangeable across families, OS, tenancy | VMs, Dedicated Hosts, Container Instances, Functions, App Service | Single region & VM family (instance size flex) | Eligible service spend across billing account | Single region & machine family |
| **Payment Options** | All / Partial / No Upfront | All / Partial / No Upfront | All / Partial / No Upfront | All / Partial / No Upfront | Upfront or Monthly | Upfront or Monthly | Monthly | Monthly |
| **Typical Max Discount** | Up to ~66% | Up to ~72% | Up to ~72% | Up to ~66% | Up to ~65% | Up to ~72% | Up to ~55% | Up to ~57% (up to 70% memory-opt) |
| **Exchange / Cancel** | Returnable within 7 days (same calendar month, ≤ $100/hr, subject to limits); no exchange | Returnable within 7 days (same calendar month, ≤ $100/hr, subject to limits); no exchange | Sell on RI Marketplace | Exchange for equal/higher value | No exchange or cancel | Exchange (trade-in) or cancel (with limits) | No cancel | No cancel |
| **Capacity Reservation** | No | No | Zonal RI only | Zonal RI only | No | Prioritized capacity (regional) | No | Optional with reservations |

### Quick Selection Rule

- **Commit narrowest scopes first (or only for uncovered eligible usage):** On AWS, EC2 RIs and EC2 Instance Savings Plans apply before Compute Savings Plans, so adding them onto already-covered usage can strand an existing Compute Savings Plan. Size EC2 Instance Savings Plans strictly for steady 24/7 EC2 families (they do not cover managed databases like RDS, which use RDS RIs or Database Savings Plans).
- **Use Compute / Spend-Based Savings Plans for remaining flexible baseline spend** that may shift across instance families, regions, containers, or serverless.
- **Avoid 100% commitment coverage** — target 70–85% coverage so seasonal dips do not create unused commitment waste.

---

## Quick Waste-Hunting Commands

```bash
# AWS: find unattached (available) EBS volumes
aws ec2 describe-volumes \
  --filters Name=status,Values=available \
  --query "Volumes[].{ID:VolumeId,SizeGB:Size,Type:VolumeType,AZ:AvailabilityZone}" \
  --output table

# AWS: find unassociated Elastic IPs (billed while idle)
aws ec2 describe-addresses \
  --query "Addresses[?AssociationId==null].{IP:PublicIp,AllocId:AllocationId}" \
  --output table

# Azure: find unattached managed disks
az disk list \
  --query "[?diskState=='Unattached'].{Name:name,RG:resourceGroup,SizeGB:diskSizeGb,SKU:sku.name}" \
  --output table

# GCP: find unattached persistent disks
gcloud compute disks list \
  --filter="-users:*" \
  --format="table(name,zone.basename(),sizeGb,type.basename())"
```

---

## Core FinOps Formulas

| Metric | Formula | Target / Signal |
|:-------|:--------|:----------------|
| **Effective Savings Rate (ESR)** | `(ListCost - EffectiveCost) / ListCost × 100` | Measures total discount efficiency across all commitments |
| **Commitment Coverage** | `Committed Usage / Total Eligible Usage × 100` | 70–85% for steady-state compute |
| **Commitment Utilization** | `Used Commitment / Total Purchased Commitment × 100` | ≥ 95% (below 90% signals over-commitment) |
| **Unit Cost** | `Total Effective Cost / Business Metric` | Track cost per customer, order, or 1M API calls |
| **Untagged Spend %** | `Unallocated Cost / Total Cloud Spend × 100` | < 5% in mature FinOps organizations |

---

## Official References

- [FinOps Foundation Framework](https://www.finops.org/framework/)
- [FOCUS Specification](https://focus.finops.org/)
- [AWS Cost Explorer CLI Reference](https://awscli.amazonaws.com/v2/documentation/api/latest/reference/ce/index.html)
- [Azure CLI `az consumption` Reference](https://learn.microsoft.com/en-us/cli/azure/consumption)
- [GCP Cloud Billing Export to BigQuery](https://cloud.google.com/billing/docs/how-to/export-data-bigquery)
