---
title: "Secrets Management"
description: "Choose, store, deliver, rotate, and audit application secrets"
sidebar_position: 2
---

# Secrets Management

A secret is any credential or value whose disclosure could grant access or cause harm: database passwords, API tokens, signing keys, private certificates, and recovery codes. Secrets management is the system around those values: who can create and read them, where they are stored, how workloads receive them, how they rotate, and how access is audited. The goal is to reduce exposure and shorten the useful lifetime of a stolen credential, not to make a secret impossible to steal.

## Why environment variables and Git are risky

Environment variables are convenient interfaces, but they are not a secret store. A value placed in a process environment may be inherited by child processes, exposed through diagnostic tools or crash reports, copied into logs by accident, or readable by another process under some operating-system and container configurations. CI systems can also print values when shell tracing is enabled. Masking reduces accidental log disclosure; it does not prevent a compromised job from using or exfiltrating a value it can read.

Git is a poor place for plaintext credentials because a commit is copied to clones, caches, mirrors, and forks. Deleting the line in a later commit does not remove the earlier blob from history. If a live credential reaches Git, revoke or rotate it first, then remove it from the current tree and decide whether history rewriting is appropriate. Treat the credential as compromised even if the repository is private or the commit was quickly reverted.

Prefer workload identity or short-lived, narrowly scoped credentials over long-lived static keys. Fetch a secret at runtime from an access-controlled store, keep it in memory only as long as needed, avoid logging it, and rotate it through a process that can update dependent services safely. Never put a private key, recovery token, or root token in a container image, source file, example command committed to Git, or CI output.

## Choose a storage pattern

| Pattern | Good fit | Main trade-off |
|:--|:--|:--|
| Cloud secret manager | Workloads already use one cloud provider | Simple identity integration, but provider coupling and per-operation costs |
| Vault or OpenBao | Multiple environments, centralized policy, dynamic credentials, or PKI | More operational work: availability, upgrades, unseal/recovery, and access policies |
| External Secrets Operator | Kubernetes teams that want external stores synchronized into Kubernetes Secrets | The resulting Kubernetes Secret still needs RBAC and encryption-at-rest protection |
| SOPS with age or a KMS | Encrypted configuration that must be reviewed and versioned with GitOps | Decryption identity management and rotation remain your responsibility |
| Sealed Secrets | GitOps workflows that need cluster-specific encrypted Kubernetes Secret manifests | Controller key loss or replacement needs a recovery plan; ciphertext is tied to the controller key |

These patterns can be combined. For example, an application can use workload identity to retrieve a cloud secret directly, or External Secrets Operator can synchronize a value into a Kubernetes Secret for a legacy workload. Pick one source of truth, define who can decrypt or retrieve it, and document how rotation and recovery work.

## Vault and OpenBao

[HashiCorp Vault](https://developer.hashicorp.com/vault/docs) is a secrets platform with authentication methods, policy-controlled paths, audit devices, and engines for static data, dynamic credentials, and PKI. Vault's source is distributed under the Business Source License (BUSL) for applicable releases, rather than an OSI-approved open-source license. Review the license for the exact release and your use case before adopting it.

[OpenBao](https://openbao.org/) is a community-governed fork in the Linux Foundation ecosystem, licensed under MPL 2.0. It provides a compatible secrets-management workflow for teams that want an open-source project. Check its compatibility and support requirements before migrating; compatibility does not mean every integration, plugin, or operational detail is identical.

Both products can issue dynamic credentials. Rather than storing one database password indefinitely, a workload authenticates, requests a database credential with a limited role and lifetime, and receives a lease. The credential expires or is revoked when the lease ends. This reduces the time window for misuse, but the application must handle renewal, expiration, outages, and reconnects. Static KV entries are useful too, but they do not become dynamic merely because they are stored in Vault or OpenBao.

### Run a local OpenBao development server

This single-node development server is deliberately insecure: it uses an in-memory store, initializes itself, and accepts the known root token `root`. Use it only on a trusted local machine for learning. Do not expose it to a network or use dev mode for a shared, staging, or production system.

```bash
docker run --rm --name bao-dev -p 8200:8200 \
  openbao/openbao:latest server -dev \
  -dev-root-token-id=root -dev-listen-address=0.0.0.0:8200
```

In another terminal, write and read a sample value:

```bash
docker exec -e BAO_ADDR=http://127.0.0.1:8200 \
  -e BAO_TOKEN=root bao-dev bao kv put secret/demo \
  username=demo password=replace-this-example

docker exec -e BAO_ADDR=http://127.0.0.1:8200 \
  -e BAO_TOKEN=root bao-dev bao kv get secret/demo
```

Stop the container with `docker stop bao-dev`; its in-memory data disappears. A real deployment needs persistent storage, TLS, a supported authentication method, least-privilege policies, audit logging, backups, monitoring, and a tested recovery procedure. Do not use a root token for applications. Use separate identities and policies for humans, automation, and each workload.

Vault has a similar dev mode. See the [Vault development server documentation](https://developer.hashicorp.com/vault/docs/concepts/dev-server) and [OpenBao documentation](https://openbao.org/docs/) before setting up a real service.

## External Secrets Operator

[External Secrets Operator (ESO)](https://external-secrets.io/) reads from an external provider and reconciles selected values into Kubernetes `Secret` objects. Install and configure ESO and a `SecretStore` or `ClusterSecretStore` first; the store below is a placeholder for an administrator-configured provider connection. The `remoteRef.key` and `property` must match a secret that already exists in that provider.

```yaml
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: payments-api
  namespace: payments
spec:
  refreshInterval: 1h
  secretStoreRef:
    name: production-secrets
    kind: ClusterSecretStore
  target:
    name: payments-api-credentials
    creationPolicy: Owner
  data:
    - secretKey: api-token
      remoteRef:
        key: production/payments
        property: api-token
```

The target Kubernetes Secret can be mounted as a file or exposed to a process. Kubernetes Secrets are base64-encoded API objects, not encrypted merely because the manifest uses `kind: Secret`. Restrict API and namespace RBAC, enable encryption at rest for the cluster's datastore, protect backups, and avoid printing Secret data in CI. Set refresh behavior based on the application's ability to reload changed credentials; a synchronized value changing does not guarantee an already-running process will reload it.

## SOPS with age

[SOPS](https://getsops.io/) encrypts values in structured files while leaving useful keys and structure visible for review. It can use [age](https://age-encryption.org/) identities or cloud KMS services. With age, keep the private identity outside the repository and grant access only to the people or automation that need to decrypt the file.

```bash
age-keygen -o age.key
age-keygen -y age.key
```

The second command prints the public recipient. Put that public value in `.sops.yaml`, not the private identity:

```yaml
creation_rules:
  - path_regex: secrets/.*\.ya?ml$
    age: age1replace_with_the_public_recipient
```

Create `secrets/app.yaml` with ordinary YAML values and encrypt it before committing:

```bash
sops --encrypt --in-place secrets/app.yaml
sops --decrypt secrets/app.yaml
```

The file can be committed after encryption, but the `age.key` file cannot. Back up private identities securely and plan how to remove an old recipient and re-encrypt files when access changes. Decryption on a developer machine or in CI exposes plaintext to that environment while the command runs, so keep permissions minimal and avoid shell tracing or outputting decrypted files to logs. See the [SOPS usage guide](https://getsops.io/docs/) for supported key services and configuration.

## Sealed Secrets

[Sealed Secrets](https://github.com/bitnami-labs/sealed-secrets) lets a cluster operator encrypt a Kubernetes Secret into a `SealedSecret` resource that can be stored in Git. Only the controller holding the matching private key can unseal it. The controller key is therefore critical infrastructure: back it up securely, limit access, and test recovery. Ciphertext is generally scoped to a namespace and name, and tied to the controller key; treat renames and cluster migrations as key-management work. Sealed Secrets does not replace Kubernetes RBAC, encryption at rest, or safe controller-key handling.

For multi-cluster or provider-backed workflows, compare it with ESO and SOPS. Avoid committing a plaintext `Secret` alongside the sealed resource, and make sure deployment tooling never prints decrypted values.

## Cloud secret managers

If an application runs in one cloud, the provider's manager often offers the shortest path to workload identity and audit trails:

- [AWS Secrets Manager](https://docs.aws.amazon.com/secretsmanager/latest/userguide/intro.html) stores and retrieves application secrets and supports configured rotation workflows. Use IAM roles for workloads and scope access to specific secret ARNs.
- [Azure Key Vault](https://learn.microsoft.com/azure/key-vault/general/overview) stores secrets, keys, and certificates. Prefer Microsoft Entra workload identities and narrowly scoped data-plane roles over embedded credentials.
- [Google Cloud Secret Manager](https://cloud.google.com/secret-manager/docs/overview) versions secrets and integrates with IAM. Use workload identity and grant access to the specific secret and version required.

Cloud secret managers charge according to each service's pricing and use; review current limits, replication, rotation support, and regional requirements. Avoid a shared application identity with access to every secret. Separate production from non-production, log access without logging values, and alert on unexpected reads or permission changes.

## A practical operating checklist

1. **Inventory and classify.** Identify credentials, owners, consumers, environments, and impact if exposed.
2. **Remove accidental copies.** Revoke leaked values, remove them from the working tree, logs, artifacts, and local fixtures; decide whether Git history cleanup is needed.
3. **Use identity first.** Prefer a workload identity or short-lived token. If a static value is necessary, scope it to one service and one environment.
4. **Apply least privilege.** Grant read access to the exact secret, path, namespace, or resource. Separate human administration from application access.
5. **Deliver carefully.** Retrieve at runtime or use a controller. Avoid command-line arguments and logs, and restrict environment inspection where possible.
6. **Rotate and revoke.** Define ownership, intervals or trigger conditions, rollout behavior, and an emergency revocation path. Test that consumers survive rotation.
7. **Audit and recover.** Alert on unusual access, secure backups and encryption keys, and rehearse restoration without exposing secret values.

No storage choice compensates for excessive access or missing incident response. Start with a small set of secrets, document the identity and rotation path, and verify that a compromised workload cannot read unrelated environments.

## Further reading

- [Vault concepts and documentation](https://developer.hashicorp.com/vault/docs)
- [OpenBao documentation](https://openbao.org/docs/)
- [External Secrets Operator API](https://external-secrets.io/latest/api/externalsecret/)
- [SOPS documentation](https://getsops.io/docs/)
- [Sealed Secrets project](https://github.com/bitnami-labs/sealed-secrets)
- [AWS Secrets Manager](https://docs.aws.amazon.com/secretsmanager/latest/userguide/intro.html)
- [Azure Key Vault overview](https://learn.microsoft.com/azure/key-vault/general/overview)
- [Google Cloud Secret Manager overview](https://cloud.google.com/secret-manager/docs/overview)
