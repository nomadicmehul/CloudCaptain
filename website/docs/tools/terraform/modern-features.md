---
title: "Modern Terraform: Refactoring, Import, Checks, Tests and Ephemeral Values"
sidebar_label: Modern Features
sidebar_position: 3
description: "Terraform moved, removed and import blocks, check blocks, terraform test with mocks, ephemeral values, write-only arguments and terraform_data."
---

# Modern Terraform: Refactoring, Import, Checks, Tests and Ephemeral Values

Since v1.1, Terraform has replaced most of its "edit the state by hand" commands with blocks you declare in configuration. Refactors, imports and removals now show up in `terraform plan`, go through code review and can be applied by CI like any other change. This page covers those blocks, plus the newer validation, testing and secret-handling features.

The examples were checked with Terraform v1.17 and the AWS provider v6 (`terraform validate`, and `terraform plan` / `terraform test` where the output is shown).

## Feature Map

| Feature | Block or command | Minimum Terraform | What it replaces |
|:--------|:-----------------|:------------------|:-----------------|
| Rename or move resources | `moved {}` | 1.1 | `terraform state mv` |
| Pre- and postconditions | `lifecycle { precondition {} postcondition {} }` | 1.2 | Ad-hoc `null_resource` checks |
| Built-in data/trigger resource | `resource "terraform_data"` | 1.4 | `null_resource` from `hashicorp/null` |
| Config-driven import | `import {}` | 1.5 (`for_each` from 1.7) | `terraform import` |
| Generate config for imports | `terraform plan -generate-config-out=FILE` | 1.5 (experimental) | Hand-writing resource blocks |
| Continuous validation | `check {}` | 1.5 | External smoke tests |
| Native testing | `terraform test` + `*.tftest.hcl` | 1.6 (mocks from 1.7) | Terratest for many unit-style tests |
| Forget or destroy removed resources | `removed {}` | 1.7 (provisioners from 1.9) | `terraform state rm` |
| Cross-object variable validation | `validation {}` referencing other values | 1.9 | Preconditions on a dummy resource |
| Ephemeral resources, variables and outputs | `ephemeral {}`, `ephemeral = true` | 1.10 | Secrets in state files |
| Write-only arguments | e.g. `password_wo` + `password_wo_version` | 1.11 | Secret arguments stored in state |
| `import` blocks inside child modules | `import {}` in a module | 1.16 | Root-module-only imports |
| `terraform_data` `store` block | `store {}` | 1.16 | Workarounds to keep ephemeral values across plan and apply |

Set `required_version` to the highest minimum you rely on, so older binaries fail fast with a clear error instead of a confusing parse error:

```hcl
terraform {
  required_version = ">= 1.11" # uses write-only arguments
}
```

:::note OpenTofu
OpenTofu (forked from Terraform 1.5) supports the same blocks with its own release timeline: `tofu test` in 1.6, `removed` blocks and `for_each` in `import` blocks in 1.7, provider mocking and resource overrides in `tofu test` in 1.8, and ephemeral resources and write-only attributes in 1.11. Check the [OpenTofu docs](https://opentofu.org/docs/) before relying on a specific feature.
:::

## Refactoring with `moved` Blocks

A `moved` block tells Terraform that an object which used to live at one address now lives at another. Without it, renaming a resource plans a **destroy and create**. With it, Terraform updates the address in state and the plan shows no infrastructure change.

### Rename a Resource

```hcl
resource "terraform_data" "frontend" {
  for_each = toset(["blue", "green"])
  input    = "web-${each.key}"
}

# Was: resource "terraform_data" "web"
moved {
  from = terraform_data.web
  to   = terraform_data.frontend
}
```

A `moved` block for a whole resource moves every instance with it. The plan (Terraform v1.17):

```text
Terraform will perform the following actions:

  # terraform_data.web["blue"] has moved to terraform_data.frontend["blue"]
    resource "terraform_data" "frontend" {
        id     = "e8ef8bef-9518-f57b-9466-95c29b7bdb45"
        # (2 unchanged attributes hidden)
    }

  # terraform_data.web["green"] has moved to terraform_data.frontend["green"]
    resource "terraform_data" "frontend" {
        id     = "038760a8-f62b-0db2-1216-7be8277d6ec0"
        # (2 unchanged attributes hidden)
    }

Plan: 0 to add, 0 to change, 0 to destroy.
```

### Move a Resource into a Module

When you extract resources into a module, point `from` at the old root address and `to` at the address inside the module call:

```hcl
module "web" {
  source = "./modules/web"
  ami    = data.aws_ami.al2023.id
}

moved {
  from = aws_instance.web
  to   = module.web.aws_instance.this
}
```

You can also move a whole module call (`from = module.app` / `to = module.application`). Module authors can ship `moved` blocks inside the module itself, so every caller gets the refactor for free on the next plan.

### Change Instance Keys (`count` to `for_each`)

Switching from `count` to `for_each` changes every instance address from an index to a key. Map each one explicitly:

```hcl
variable "subnets" {
  type = map(string)
  default = {
    a = "10.0.1.0/24"
    b = "10.0.2.0/24"
  }
}

resource "aws_subnet" "private" {
  for_each   = var.subnets
  vpc_id     = aws_vpc.main.id
  cidr_block = each.value
}

moved {
  from = aws_subnet.private[0]
  to   = aws_subnet.private["a"]
}

moved {
  from = aws_subnet.private[1]
  to   = aws_subnet.private["b"]
}
```

### `moved` Block Rules

- Keep `moved` blocks in the code for as long as any state (other workspaces, other teams using your module) might still have the old address. Removing them too early brings back the destroy/create plan.
- Chains are allowed: `a -> b` and later `b -> c` both work.
- Since Terraform 1.8, a `moved` block can change the **resource type** only when the provider declares that it can convert between the two types. Since 1.9, `null_resource` can be moved to `terraform_data` (see [below](#terraform_data)).
- `moved` cannot move objects between state files (for example, into another root module). Use `removed` in one configuration and `import` in the other for that.

## Removing Resources with `removed` Blocks

Deleting a `resource` block from configuration normally plans a destroy. A `removed` block (Terraform 1.7+) records the removal in code and lets you choose whether the real object is destroyed:

```hcl
# The resource "terraform_data" "legacy" block has been deleted.
removed {
  from = terraform_data.legacy

  lifecycle {
    destroy = false # forget it, but leave the real object alone
  }
}
```

The plan (Terraform v1.17):

```text
 # terraform_data.legacy will no longer be managed by Terraform, but will not be destroyed
 # (destroy = false is set in the configuration)
 . resource "terraform_data" "legacy" {
        id     = "2e6c2467-a966-9d48-35c2-bc5ae0990cd8"
        # (2 unchanged attributes hidden)
    }

Plan: 0 to add, 0 to change, 0 to destroy.

Warning: Some objects will no longer be managed by Terraform

If you apply this plan, Terraform will discard its tracking information for
the following objects, but it will not delete them:
 - terraform_data.legacy
```

Typical uses:

- **Hand a resource over** to another state or team: `removed` with `destroy = false` here, `import` there.
- **Stop managing** something that should outlive Terraform, such as a shared DNS zone or a log bucket.
- **Replace `terraform state rm`** in pipelines, so the removal is reviewed and applied like any other change.

### Destroy-time Provisioners in `removed` Blocks

Since Terraform 1.9, a `removed` block can carry destroy-time provisioners (`local-exec` or `remote-exec`, with `when = destroy`), so cleanup hooks still run after the resource block is gone:

```hcl
removed {
  from = aws_instance.batch

  lifecycle {
    destroy = true
  }

  provisioner "local-exec" {
    when    = destroy
    command = "echo 'Deregistering ${self.id} from the inventory'"
  }
}
```

## Config-driven `import` Blocks

The `import` block (Terraform 1.5+) brings existing infrastructure under management as part of a normal plan and apply. Unlike `terraform import`, the import is previewed in the plan, can be reviewed in a pull request, and can import many resources at once.

```hcl
import {
  to = aws_s3_bucket.logs
  id = "acme-prod-logs"
}

resource "aws_s3_bucket" "logs" {
  bucket = "acme-prod-logs"
}
```

```bash
terraform plan    # "Plan: 1 to import, 0 to add, 0 to change, 0 to destroy."
terraform apply   # writes the bucket into state
```

After a successful apply you can delete the `import` block or leave it in place; an import block for an object that is already in state is a no-op.

### Import Many Resources with `for_each`

Since Terraform 1.7, `import` blocks accept `for_each`. Since 1.6, `id` can be an expression as long as it is known at plan time.

```hcl
locals {
  existing_buckets = {
    logs      = "acme-prod-logs"
    artifacts = "acme-prod-artifacts"
  }
}

import {
  for_each = local.existing_buckets
  to       = aws_s3_bucket.legacy[each.key]
  id       = each.value
}

resource "aws_s3_bucket" "legacy" {
  for_each = local.existing_buckets
  bucket   = each.value
}
```

Since Terraform 1.12, providers that support **resource identity** let you use an `identity = { ... }` map instead of `id`; the two are mutually exclusive. Since 1.16, `import` blocks can also live inside child modules (before that, root module only).

### Generate Configuration for Imports

If you don't know every argument of the resource, write only the `import` block and let Terraform draft the `resource` block:

```hcl
# imports.tf
import {
  to = aws_s3_bucket.logs
  id = "acme-prod-logs"
}
```

```bash
terraform plan -generate-config-out=generated.tf
```

```text
aws_s3_bucket.logs: Preparing import... [id=acme-prod-logs]
aws_s3_bucket.logs: Refreshing state... [id=acme-prod-logs]

Terraform will perform the following actions:

  # aws_s3_bucket.logs will be imported
  # (config will be generated)
    resource "aws_s3_bucket" "logs" { ... }

Plan: 1 to import, 0 to add, 0 to change, 0 to destroy.
```

Things to know:

- Configuration generation is still marked **experimental**, and the plan prints a warning saying the format may change.
- The output file must **not exist** yet, or Terraform errors.
- Generated code contains every attribute the provider returned. Review it, delete computed or default values, replace hard-coded IDs with references, and move it into the right file.
- For some complex resources the generated code conflicts with itself (for example `ipv6_address_count` and `ipv6_addresses` on `aws_instance`). Terraform still writes the file; remove one of the arguments and plan again.

## Validation: `check` Blocks vs Conditions vs Variable Validation

Terraform has three places to put assertions. They differ in **when** they run and **whether a failure stops the run**.

### Variable `validation`

Validates input values before planning. Since Terraform 1.9, the condition can reference other variables, locals and data sources, not just the variable being validated.

```hcl
variable "instance_type" {
  type    = string
  default = "t3.micro"

  validation {
    condition     = can(regex("^(t3|t4g|m7i|m7g)\\.", var.instance_type))
    error_message = "Use a current-generation t3, t4g, m7i or m7g instance type."
  }
}
```

### `precondition` and `postcondition`

Attached to a resource, data source or output (Terraform 1.2+). A precondition is checked before the object is planned; a postcondition is checked after (using `self`). A failure is an **error** that stops the run, and blocks dependent resources.

```hcl
resource "aws_instance" "api" {
  ami           = data.aws_ami.al2023.id
  instance_type = var.instance_type

  lifecycle {
    precondition {
      condition     = data.aws_ami.al2023.architecture == "x86_64"
      error_message = "The selected AMI must be x86_64."
    }

    postcondition {
      condition     = self.public_ip == ""
      error_message = "The API instance must not get a public IP."
    }
  }
}
```

### `check` Blocks

A `check` block (Terraform 1.5+) validates the infrastructure as a whole, at the end of every plan and apply. It can contain one **scoped data source** that only the check can reference, plus one or more `assert` blocks. A failing assertion, or an error from the scoped data source, is reported as a **warning**: the run continues and the exit code is still 0.

```hcl
check "app_health" {
  data "http" "app" {
    url = "https://app.example.com/healthz"
  }

  assert {
    condition     = data.http.app.status_code == 200
    error_message = "${data.http.app.url} returned HTTP ${data.http.app.status_code}."
  }
}
```

Running the same check against a URL that returns 404 (Terraform v1.17, `hashicorp/http` v3.6):

```text
Plan: 0 to add, 0 to change, 0 to destroy.

Warning: Check block assertion failed

  on main.tf line 16, in check "app_health":
  16:     condition     = data.http.app.status_code == 200
    ├────────────────
    │ data.http.app.status_code is 404

https://example.com/healthz returned HTTP 404.
```

In HCP Terraform, `check` blocks also power **health assessments** (continuous validation), so the same assertions run on a schedule between deployments.

### Which Assertion to Use

| Need | Use | On failure |
|:-----|:----|:-----------|
| Reject bad input values | Variable `validation` | Error, before planning |
| Guard an assumption a resource depends on | `precondition` | Error, resource and dependents not planned |
| Guarantee a property of a created object | `postcondition` | Error, dependents not applied |
| Monitor the deployed system (health endpoints, certificate expiry, drift-like conditions) | `check` with a scoped data source | Warning, run continues |
| Test module behaviour across many input combinations | `terraform test` | Test fails, nothing is deployed outside the test |

## Testing with `terraform test`

`terraform test` (GA in 1.6) runs test files named `*.tftest.hcl` from the root module or a `tests/` directory. Each file contains `run` blocks; each `run` executes a `plan` or `apply` against the module and evaluates `assert` blocks. Resources created by `command = apply` runs are destroyed when the file finishes.

Module under test (`main.tf`):

```hcl
terraform {
  required_version = ">= 1.7"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

variable "bucket_name" {
  type = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$", var.bucket_name))
    error_message = "bucket_name must be 3-63 lowercase letters, digits, dots or hyphens."
  }
}

variable "environment" {
  type    = string
  default = "dev"
}

resource "aws_s3_bucket" "this" {
  bucket = var.bucket_name

  tags = {
    Environment = var.environment
  }
}

resource "aws_s3_bucket_versioning" "this" {
  bucket = aws_s3_bucket.this.id

  versioning_configuration {
    status = var.environment == "prod" ? "Enabled" : "Suspended"
  }
}

output "bucket_arn" {
  value = aws_s3_bucket.this.arn
}
```

Test file (`tests/bucket.tftest.hcl`):

```hcl
# Replace the real AWS provider: no credentials needed, nothing is created.
mock_provider "aws" {
  mock_resource "aws_s3_bucket" {
    defaults = {
      arn = "arn:aws:s3:::mocked-bucket"
    }
  }
}

# File-level variables, shared by every run
variables {
  bucket_name = "cloudcaptain-test-bucket"
}

run "dev_bucket_is_not_versioned" {
  command = plan

  assert {
    condition     = aws_s3_bucket_versioning.this.versioning_configuration[0].status == "Suspended"
    error_message = "Non-prod buckets should not enable versioning."
  }
}

run "prod_bucket_is_versioned" {
  command = apply

  variables {
    environment = "prod"
  }

  assert {
    condition     = aws_s3_bucket_versioning.this.versioning_configuration[0].status == "Enabled"
    error_message = "Prod buckets must enable versioning."
  }

  assert {
    condition     = output.bucket_arn == "arn:aws:s3:::mocked-bucket"
    error_message = "Unexpected bucket ARN."
  }
}

run "rejects_invalid_bucket_name" {
  command = plan

  variables {
    bucket_name = "Invalid_Bucket"
  }

  # The run passes only if this validation fails
  expect_failures = [
    var.bucket_name,
  ]
}

run "override_a_single_resource" {
  # Use a separate state file so this run creates a fresh bucket
  state_key = "override"

  override_resource {
    target = aws_s3_bucket.this
    values = {
      arn = "arn:aws:s3:::overridden"
    }
  }

  assert {
    condition     = output.bucket_arn == "arn:aws:s3:::overridden"
    error_message = "override_resource should win over the mock default."
  }
}
```

```bash
terraform init
terraform test
```

```text
tests/bucket.tftest.hcl... in progress
  run "dev_bucket_is_not_versioned"... pass
  run "prod_bucket_is_versioned"... pass
  run "rejects_invalid_bucket_name"... pass
  run "override_a_single_resource"... pass
tests/bucket.tftest.hcl... tearing down
tests/bucket.tftest.hcl... pass

Success! 4 passed, 0 failed.
```

Key pieces:

| Block / argument | Purpose | Since |
|:-----------------|:--------|:------|
| `run "name" {}` | One plan or apply; `command` defaults to `apply` | 1.6 |
| `assert {}` | `condition` + `error_message`, can read resources, outputs and variables | 1.6 |
| `expect_failures` | Pass only if the listed validations or conditions fail | 1.6 |
| `variables {}` | File-level or per-run input values | 1.6 |
| `module { source = ... }` in a `run` | Run a helper module (for example, setup or a data lookup) | 1.6 |
| `mock_provider` | Fake provider; computed attributes get generated values (strings are random 8-character values, numbers 0) unless you set `defaults` | 1.7 |
| `override_resource` / `override_data` / `override_module` | Fix the values of one object; at file level, in a `run`, or inside `mock_provider` | 1.7 |
| `override_during = plan` | Use mocked/overridden values during plan instead of only apply | 1.11 |
| `state_key` | Choose which internal state file a run uses | 1.11 |
| `-junit-xml=FILE` | JUnit report for CI | 1.11 (GA) |
| `parallel = true` | Allow independent runs to execute in parallel | 1.12 |

Use mocks for fast **unit tests** of logic (conditionals, `for_each` expansion, naming, validations). Keep a smaller set of real `command = apply` tests against a sandbox account as **integration tests**, since mocks never prove that the cloud API accepts your configuration.

## Ephemeral Values

Anything Terraform reads or computes normally ends up in the plan file and the state file. **Ephemeral** values (Terraform 1.10+) exist only while Terraform runs and are never written to plan or state.

### Ephemeral Variables and Outputs

```hcl
variable "db_password" {
  type      = string
  ephemeral = true
}

output "connection_string" {
  value     = "postgres://app:${var.db_password}@db.internal:5432/app"
  ephemeral = true # only allowed in child modules
}
```

An ephemeral variable can only be referenced from:

- `provider` blocks (for example short-lived credentials)
- other ephemeral variables, ephemeral outputs and `ephemeral` resource blocks
- write-only arguments of a managed resource
- provisioner and `connection` blocks

Any expression that references an ephemeral value is ephemeral too. Root module outputs cannot be ephemeral. The `ephemeralasnull()` function converts ephemeral values to `null` when you need a non-ephemeral value of the same shape.

### Ephemeral Resources

An `ephemeral` block is opened fresh in every plan and apply and never stored. Use it to fetch or generate secrets and short-lived credentials:

```hcl
# Generated on each run, never stored (hashicorp/random 3.7+)
ephemeral "random_password" "db" {
  length           = 24
  special          = true
  override_special = "!#%&*()-_=+[]{}<>:?"
}

# Read a secret without putting it in state (AWS provider)
ephemeral "aws_secretsmanager_secret_version" "db" {
  secret_id  = aws_secretsmanager_secret.db.id
  depends_on = [aws_secretsmanager_secret_version.db]
}
```

Compare with the `aws_secretsmanager_secret_version` **data source**, which works on old versions but writes `secret_string` into state in plain text.

### Write-only Arguments

Write-only arguments (Terraform 1.11+) accept ephemeral values. The provider sends the value to the API and Terraform discards it; it never appears in plan or state. Providers name them with a `_wo` suffix and pair them with a `_wo_version` argument, because Terraform cannot diff a value it does not store: **bump the version to push a new value**.

```hcl
resource "aws_secretsmanager_secret" "db" {
  name = "prod/app/db-password"
}

# Store the generated password in Secrets Manager (write-only)
resource "aws_secretsmanager_secret_version" "db" {
  secret_id                = aws_secretsmanager_secret.db.id
  secret_string_wo         = ephemeral.random_password.db.result
  secret_string_wo_version = 1
}

resource "aws_db_instance" "app" {
  identifier          = "app-db"
  engine              = "postgres"
  engine_version      = "17"
  instance_class      = "db.t4g.micro"
  allocated_storage   = 20
  username            = "app_admin"
  password_wo         = ephemeral.aws_secretsmanager_secret_version.db.secret_string
  password_wo_version = 1 # change to 2 to rotate
  skip_final_snapshot = true
}
```

For RDS specifically, `manage_master_user_password = true` (RDS creates and rotates the secret itself) is often simpler still; it cannot be combined with `password` or `password_wo`.

| Approach | Secret in state? | Minimum Terraform |
|:---------|:-----------------|:------------------|
| `password = var.db_password` with `sensitive = true` | **Yes** (only hidden in CLI output) | any |
| Data source `aws_secretsmanager_secret_version` | **Yes** | any |
| `ephemeral` resource + write-only `password_wo` | No | 1.11 |
| `manage_master_user_password = true` | No (managed by RDS) | any (provider feature) |

## `terraform_data`

`terraform_data` (Terraform 1.4+) is a built-in managed resource, so it needs no provider. It replaces `null_resource` from `hashicorp/null`.

| `null_resource` | `terraform_data` |
|:----------------|:-----------------|
| Needs the `hashicorp/null` provider | Built in (`terraform.io/builtin/terraform`) |
| `triggers` (map of strings) | `triggers_replace` (any type) |
| No way to store a value | `input` stored in state, exposed as `output` |

### Run Provisioners When Something Changes

```hcl
resource "terraform_data" "bootstrap" {
  triggers_replace = [aws_instance.worker.id]

  provisioner "local-exec" {
    command = "./scripts/register.sh ${aws_instance.worker.private_ip}"
  }
}

# Migrate existing state from null_resource without re-running (Terraform 1.9+)
moved {
  from = null_resource.bootstrap
  to   = terraform_data.bootstrap
}
```

### Trigger Replacement of Another Resource

`replace_triggered_by` only accepts references to managed resources, so you cannot point it at a variable directly. Wrap the value in `terraform_data`:

```hcl
resource "terraform_data" "app_version" {
  input = var.app_version
}

resource "aws_instance" "worker" {
  ami           = data.aws_ami.al2023.id
  instance_type = "t3.micro"

  lifecycle {
    replace_triggered_by = [terraform_data.app_version]
  }
}
```

Since Terraform 1.16, a `store` block can hold ephemeral and sensitive values (for example `ephemeral.random_password.x.result`) across plan and apply, exposing them as `store.output` or `store.sensitive_output`. Note that this deliberately writes the value to state.

## Which to Use When

| Situation | Use |
|:----------|:----|
| Rename a resource, move it into or out of a module, change `count` to `for_each` | `moved` block |
| Stop managing a resource but keep it running | `removed` with `destroy = false` |
| Delete a resource and record why in code | Delete the block, or `removed` with `destroy = true` (+ destroy provisioners) |
| Adopt existing infrastructure | `import` block (+ `-generate-config-out` for a first draft) |
| Move a resource between two states | `removed` (`destroy = false`) in one, `import` in the other |
| Reject bad inputs | Variable `validation` |
| Enforce an assumption or guarantee on one resource | `precondition` / `postcondition` |
| Warn about the health of deployed infrastructure | `check` block |
| Unit-test module logic in CI without cloud credentials | `terraform test` with `mock_provider` |
| Keep secrets out of state | `ephemeral` resources/variables + write-only arguments |
| Replace `null_resource` | `terraform_data` |

Most of these replace a CLI command that edits state directly (`state mv`, `state rm`, `import`). Prefer the block: it is planned, reviewed and repeatable across workspaces. Keep the commands for one-off emergencies.

## Key Takeaways

- **`moved`, `removed` and `import` blocks** turn state surgery into reviewable code that shows up in `terraform plan`.
- **`moved`** prevents destroy/create on renames, module extractions and `count` to `for_each` changes; keep the blocks until every state has been migrated.
- **`removed` with `destroy = false`** is the declarative `terraform state rm`.
- **`import` blocks** support `for_each` (1.7+) and can generate starter configuration with `-generate-config-out` (experimental).
- **`check` blocks** warn; **preconditions, postconditions and validations** fail the run. Pick based on whether a failure should block deployment.
- **`terraform test`** runs `.tftest.hcl` files; `mock_provider` and `override_*` make fast, credential-free unit tests possible.
- **Ephemeral values and write-only arguments** (1.10/1.11) are the first way to keep secrets out of state entirely; `sensitive = true` only hides values from output.
- **`terraform_data`** is the built-in replacement for `null_resource`, and `moved` can migrate existing `null_resource` state to it.

## Practice

- **Refactor safely:** [Plan and Apply: A State File Is Just a Diff](/learn/iac/state-reconciler) builds the plan/apply loop that `moved` and `removed` hook into.
- **Modules:** [A Module Is a Function With a Namespace](/learn/iac/modules-variables) is a good place to practise moving resources into a module with `moved` blocks.
- **Drift:** [Drift Is a Plan You Did Not Ask For](/learn/iac/drift-detection) pairs with `check` blocks and HCP Terraform health assessments.

## Further Reading

| Resource | Description |
|:---------|:------------|
| [Refactor modules with `moved`](https://developer.hashicorp.com/terraform/language/modules/develop/refactoring) | Official guide to `moved` blocks |
| [`removed` block reference](https://developer.hashicorp.com/terraform/language/block/removed) | Arguments, lifecycle and provisioners |
| [`import` block reference](https://developer.hashicorp.com/terraform/language/block/import) | `to`, `id`, `identity`, `for_each` |
| [Generate configuration](https://developer.hashicorp.com/terraform/language/import/generating-configuration) | `-generate-config-out` workflow and limits |
| [`check` block reference](https://developer.hashicorp.com/terraform/language/block/check) | Scoped data sources and assertions |
| [Terraform tests](https://developer.hashicorp.com/terraform/language/tests) | `.tftest.hcl` syntax and mocking |
| [Ephemeral values](https://developer.hashicorp.com/terraform/language/manage-sensitive-data/ephemeral) | Ephemeral resources and write-only arguments |
| [`terraform_data`](https://developer.hashicorp.com/terraform/language/resources/terraform-data) | Built-in data and trigger resource |
