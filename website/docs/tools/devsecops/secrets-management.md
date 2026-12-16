---
title: "Secrets Management"
description: "Reference for managing secrets safely: HashiCorp Vault and OpenBao, External Secrets Operator, SOPS with age, Sealed Secrets, and cloud secret managers"
sidebar_position: 2
---

# Secrets Management

A secret is any value that grants access: database passwords, API tokens, TLS private keys, signing keys. This page covers why ordinary places for secrets are unsafe, and the tools that keep them out of code, images and Git history.

## Why Environment Variables and Git Are Unsafe

**Environment variables** are a common delivery mechanism, but they leak in several ways:

- A process's environment is readable by the same user through `/proc/<pid>/environ` on Linux.
- Child processes inherit the whole environment, so a secret passed to one tool reaches every subprocess it starts.
- Crash reports, debug dumps, `docker inspect` output and CI logs can all capture environment values.

**Git** is worse, because history is permanent:

- A secret committed once remains in every clone and every past commit, even after the file is deleted in a later commit.
- Rewriting history does not revoke the secret. Anyone who fetched the repository before the rewrite still has it.
- The only real fix for an exposed secret is to rotate it. Use a scanner such as GitLeaks to catch commits before they are pushed, as covered in [Fundamentals](/docs/tools/devsecops/fundamentals).

The general pattern that avoids both problems: keep secrets in a dedicated store or encrypt them before they go anywhere near Git, and grant each workload access only to the secrets it needs, for as long as it needs them.

## HashiCorp Vault and OpenBao

[HashiCorp Vault](https://developer.hashicorp.com/vault) is a secrets manager with a central API. Applications authenticate to it (with Kubernetes service accounts, cloud identities, AppRole or others), and Vault returns the secrets that policy allows them to read. Every read can be audited.

**Licence note:** Since August 2023, HashiCorp has published Vault under the Business Source License (BUSL 1.1) rather than the Mozilla Public License. The BUSL restricts some commercial uses that compete with HashiCorp's products. Check the licence terms with your legal team before using Vault in a commercial product or offering it as a service.

**OpenBao** is a community fork of Vault that was created after that licence change. It is released under the Mozilla Public License 2.0 and is hosted under the Linux Foundation's OpenSSF. Its CLI and API are designed to match Vault's, so the concepts and most commands on this page apply to both. Choose OpenBao if an open-source licence is a requirement.

### Dev Mode (Local Experiments Only)

Vault's dev mode starts an in-memory server with no TLS, a fixed root token, and auto-unsealing. It is only for learning and local testing. Nothing is persisted, and the data is lost when the process stops.

```bash
# Terminal 1: start a dev server (prints the root token and listens on 127.0.0.1:8200)
vault server -dev

# Terminal 2: point the CLI at the dev server and use the printed root token
export VAULT_ADDR='http://127.0.0.1:8200'
export VAULT_TOKEN='<root token printed by vault server -dev>'

# Store and read a secret in the default KV version 2 mount
vault kv put secret/myapp db_password='example-only'
vault kv get secret/myapp
```

Never use dev mode for anything that holds real data, and never reuse its root token.

### Production Essentials

- Run Vault with TLS and a persistent storage backend, not dev mode.
- Vault starts sealed. It must be unsealed with key shares or an auto-unseal mechanism backed by a cloud KMS before it can serve secrets.
- Give applications narrow policies. A policy grants specific capabilities on specific paths, and tokens should be short-lived and renewable.
- Enable audit devices so every request is logged.

### Dynamic Secrets

Static secrets are long-lived and shared. Vault's dynamic secrets engines instead create credentials on demand and revoke them after a lease expires. For example, the database secrets engine can generate a unique database user for each request with a time-to-live, so a leaked credential expires on its own and can be traced to one consumer. The same idea applies to cloud IAM credentials through the cloud secrets engines. Dynamic secrets reduce the blast radius of a leak because the credential is both short-lived and single-purpose.

## External Secrets Operator

The [External Secrets Operator](https://external-secrets.io/) (ESO) is a Kubernetes operator that reads secrets from an external provider and writes them into normal Kubernetes `Secret` objects. Applications keep using ordinary Secrets, and the source of truth stays in Vault, OpenBao, a cloud secret manager or another supported provider.

ESO works through three custom resources:

- **SecretStore** (namespaced) or **ClusterSecretStore** (cluster-wide) describes how to connect to the provider and how to authenticate.
- **ExternalSecret** describes which provider keys to read and what Kubernetes Secret to create.
- The **Kubernetes Secret** is created and refreshed by the operator, at the interval set in `refreshInterval`.

A minimal example that reads a key from a Vault KV path through a `ClusterSecretStore` named `vault-backend`:

```yaml
apiVersion: external-secrets.io/v1beta1
kind: ExternalSecret
metadata:
  name: myapp-db
  namespace: myapp
spec:
  refreshInterval: 1h
  secretStoreRef:
    kind: ClusterSecretStore
    name: vault-backend
  target:
    name: myapp-db          # the Kubernetes Secret ESO creates
    creationPolicy: Owner
  data:
    - secretKey: password   # key inside the resulting Secret
      remoteRef:
        key: secret/myapp   # path in the provider (here, a Vault KV path)
        property: db_password
```

The API version depends on the installed ESO release. Confirm which versions your cluster serves with `kubectl api-resources | grep external-secrets` and adjust `apiVersion` to match.

Two notes:

- Secrets still exist as Kubernetes Secrets, which are base64-encoded, not encrypted, unless the cluster enables encryption at rest. Enable that setting and restrict RBAC on Secrets.
- Remove the target Secret by deleting the ExternalSecret when `creationPolicy: Owner` is set, so the operator cleans up what it created.

## SOPS with age

[SOPS](https://github.com/getsops/sops) (Secrets OPerationS) encrypts the values in a structured file (YAML, JSON, ENV, INI) and leaves the keys readable. That makes encrypted files reviewable in Git diffs while the values stay secret. [age](https://github.com/FiloSottile/age) is a simple file-encryption tool that SOPS can use as its key backend.

```bash
# Generate an age key pair (keep the private key out of Git)
age-keygen -o ~/.config/sops/age/keys.txt

# Encrypt a file to the public key that age-keygen printed
sops --encrypt --age age1examplepublickeyreplacewithyourown secrets.yaml > secrets.enc.yaml

# Decrypt to stdout (needs the private key in the age key file)
sops --decrypt secrets.enc.yaml

# Edit in place: SOPS decrypts, opens $EDITOR, and re-encrypts on save
sops secrets.enc.yaml
```

To avoid passing recipients on every command, place a `.sops.yaml` file at the repository root:

```yaml
creation_rules:
  - path_regex: \.enc\.yaml$
    age: age1examplepublickeyreplacewithyourown
```

Practical rules:

- Commit encrypted files only. Add a pre-commit or CI check that fails on plaintext secret files.
- Each recipient needs its own private key. Losing every private key means losing access to the data.
- SOPS can also use cloud KMS keys (AWS KMS, Azure Key Vault, GCP KMS) or PGP keys instead of age.

## Sealed Secrets

[Sealed Secrets](https://github.com/bitnami-labs/sealed-secrets) lets you commit encrypted Kubernetes Secrets to Git. A controller running in the cluster holds a private key, and the `kubeseal` CLI encrypts a standard Secret with the matching public key. Only that controller can decrypt the result, and it creates a normal Secret in the cluster when it does.

```bash
# Encrypt a Kubernetes Secret manifest with the controller's public key
kubeseal --format yaml < db-secret.yaml > db-sealedsecret.yaml

# Commit db-sealedsecret.yaml to Git. Apply it, and the controller creates the Secret
kubectl apply -f db-sealedsecret.yaml
```

Sealed Secrets is simple and needs no external service. Its trade-offs:

- The sealing key is tied to the cluster. Back up the controller's private key, or you cannot decrypt sealed files after a cluster rebuild.
- Rotating a secret means re-sealing and committing a new value.
- Unlike ESO, it does not pull values from an external store, so it does not give you central auditing or dynamic secrets.

## Cloud Secret Managers

Each major cloud provides a managed secret store with IAM-based access control, versioning and audit logging.

| Provider | Service | Read a secret value with the CLI |
|----------|---------|----------------------------------|
| AWS | Secrets Manager | `aws secretsmanager get-secret-value --secret-id myapp/db` |
| Azure | Key Vault (secrets) | `az keyvault secret show --vault-name my-vault --name db-password` |
| GCP | Secret Manager | `gcloud secrets versions access latest --secret=myapp-db` |

Guidance for using them:

- Grant access with IAM roles on the individual secret, not account-wide permissions.
- Use the cloud's workload identity (IAM roles for service accounts on EKS, managed identities on Azure, Workload Identity on GKE) rather than long-lived access keys.
- Each can be used from Kubernetes through the External Secrets Operator, so workloads do not need cloud SDK calls in application code.
- Avoid printing secret values in CLI examples or CI logs. Mask them in pipeline settings.

## Choosing an Approach

| Situation | Reasonable starting point |
|-----------|---------------------------|
| Central secrets, audit trail, dynamic credentials | Vault or OpenBao |
| Kubernetes workloads that need secrets from an existing external store | External Secrets Operator in front of that store |
| Secrets that must live in Git, reviewed in diffs | SOPS with age or a cloud KMS key |
| Kubernetes-only, no external service | Sealed Secrets |
| Already committed to a cloud provider | That provider's secret manager, through IAM |

These options combine. A common setup stores values in Vault or a cloud secret manager, syncs them into Kubernetes with ESO, and uses SOPS for the few configuration files that must stay in Git.

## Checklist

- No secret values in source code, Dockerfiles, Helm values or CI configuration in plaintext.
- Secret scanning runs before commits and pushes (GitLeaks or similar).
- Every secret has an owner, a rotation schedule and a documented revocation step.
- Access is granted per workload with least privilege.
- Audit logging is enabled on the store that holds the secret.
- Rotation has been tested, not just planned.

## Further Reading

- [Fundamentals](/docs/tools/devsecops/fundamentals): secrets detection and shift-left security
- [Cheatsheet](/docs/tools/devsecops/cheatsheet): security scanning tools
- [Interview Questions](/docs/tools/devsecops/interview-questions): DevSecOps interview preparation
