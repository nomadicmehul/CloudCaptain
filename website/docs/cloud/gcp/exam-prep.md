---
title: "GCP Exam Preparation"
description: "Associate Cloud Engineer and Professional Cloud Architect exam guides and practice questions"
sidebar_label: "Exam Prep"
sidebar_position: 3
---

# GCP Certification Exam Preparation

## Certification Path Overview

| Certification | Level | Prerequisites | Focus |
|:--------------|:------|:--------------|:------|
| **Cloud Digital Leader** | Beginner | None | Cloud fundamentals for business users |
| **Associate Cloud Engineer** | Associate | None | GCP administration and operations |
| **Professional Cloud Architect** | Professional | None (experience recommended) | Designing and planning GCP solutions |
| **Professional Cloud DevOps Engineer** | Professional | None (experience recommended) | Deploying and managing GCP infrastructure |
| **Professional Data Engineer** | Professional | None (experience recommended) | Building data pipelines and analytics |

## Associate Cloud Engineer (ACE)

### Exam Details
- **Duration**: 2 hours
- **Questions**: 50-60 multiple choice and multiple select
- **Passing Score**: Not published; Google reports pass or fail only
- **Cost**: $125 USD plus tax
- **Validity**: 3 years
- **Source**: [Associate Cloud Engineer page](https://cloud.google.com/learn/certification/cloud-engineer)

### Exam Domains and Coverage

| Domain | Weight | Key Topics |
|:-------|:-------|:-----------|
| **Setting up a cloud solution environment** | ~20% | Organizations, folders, projects, billing |
| **Planning and implementing a cloud solution** | ~30% | Compute Engine, GKE, Cloud Run, storage, networking, databases |
| **Ensuring the successful operation of a cloud solution** | ~30% | Monitoring, logging, debugging, backup/recovery |
| **Configuring access and security** | ~20% | IAM, service accounts, VPC, encryption |

Weights from the [current exam guide](https://services.google.com/fh/files/misc/associate_cloud_engineer_exam_guide_english.pdf).

### Key Concepts to Study

**Compute Engine**
- VM creation, startup/shutdown scripts
- Instance templates and managed instance groups
- Preemptible VMs and committed use discounts
- SSH key management and metadata

**Google Kubernetes Engine (GKE)**
- Cluster creation and scaling
- Pod, service, deployment management
- Network policies and security
- Node autoscaling and upgrades

**Cloud Storage**
- Bucket creation and lifecycle policies
- Storage classes (Standard, Nearline, Coldline, Archive)
- Access control and signed URLs
- Cross-region replication

**Cloud SQL and Databases**
- Instance creation and backup strategies
- Replicas and failover
- Cloud Firestore vs Datastore
- Spanner for distributed transactions

**Networking**
- VPC creation and subnet management
- Firewall rules and routes
- Cloud VPN and Cloud Interconnect
- Load balancing (HTTP/HTTPS, Network, Internal)

**IAM**
- Service accounts and key management
- Role assignment (Basic, Predefined, Custom)
- Conditions and temporal access
- Organization policies and constraints

### Sample Practice Questions

**Q1: Compute Engine Startup Scripts**
You need to automatically install Apache web server on all instances in a managed instance group. What's the best approach?
- A) SSH into each instance individually
- B) Use a startup script in the instance template
- C) Use Cloud Build to deploy after instance creation
- D) Manually configure the image and use that as template

**Answer: B** - Startup scripts in instance templates automate software installation across all instances in a managed instance group.

**Q2: Bucket Access Control**
You want to grant a specific user read-only access to files in a Cloud Storage bucket, but they shouldn't have access to the bucket metadata. What should you use?
- A) Bucket-level IAM role: Storage Object Viewer
- B) Bucket ACL with READ permission
- C) Uniform bucket-level access with fine-grained access
- D) Object-level ACLs on specific files

**Answer: A** - The Storage Object Viewer role grants read access to objects but not bucket metadata, following the principle of least privilege.

**Q3: GKE Cluster Autoscaling**
Your GKE cluster is running out of resources. You want pods to automatically trigger node additions when needed. Which feature enables this?
- A) Horizontal Pod Autoscaler (HPA)
- B) Vertical Pod Autoscaler (VPA)
- C) Cluster autoscaler
- D) Pod Disruption Budgets

**Answer: C** - The cluster autoscaler automatically adds nodes when pods cannot be scheduled due to insufficient resources.

**Q4: VPC Networking**
You created a VPC with two subnets in different regions. Instances in subnet-a (us-central1) cannot communicate with instances in subnet-b (us-east1). What's the likely cause?
- A) Firewall rules are blocking traffic
- B) Routes are not configured between regions
- C) Subnets in different regions are automatically isolated
- D) You need to enable inter-region peering

**Answer: B** - Routes define how traffic flows between subnets. Without proper routes, instances in different regions/subnets cannot communicate.

**Q5: Service Account Permissions**
A Compute Engine instance needs to read from Cloud Storage but not write. Which role should you assign to the service account?
- A) roles/storage.admin
- B) roles/storage.objectViewer
- C) roles/editor
- D) roles/storage.objectCreator

**Answer: B** - Storage Object Viewer provides read-only access to objects, following the principle of least privilege.

## Professional Cloud Architect (PCA)

### Exam Details
- **Duration**: 2 hours
- **Questions**: 50-60, with two case studies making up 20-30% of the exam
- **Passing Score**: Not published; Google reports pass or fail only
- **Cost**: $200 USD plus tax
- **Prerequisites**: None; Google recommends 3+ years of industry experience, including 1+ year designing and managing solutions on Google Cloud
- **Validity**: 2 years
- **Source**: [Professional Cloud Architect page](https://cloud.google.com/learn/certification/cloud-architect)

### Exam Domains and Coverage

| Domain | Weight | Key Topics |
|:-------|:-------|:-----------|
| **Designing and planning a cloud solution architecture** | ~25% | Business and technical requirements, multi-region design, migration, hybrid |
| **Managing and provisioning a cloud solution infrastructure** | ~17.5% | Network, storage and compute configuration |
| **Designing for security and compliance** | ~17.5% | IAM, data protection, compliance |
| **Analyzing and optimizing technical and business processes** | ~15% | Cost optimization, SDLC, business continuity |
| **Managing implementation** | ~12.5% | Working with development and operations teams, programmatic access |
| **Ensuring solution and operations excellence** | ~12.5% | Monitoring, logging, reliability, quality control |

Weights from the [current exam guide](https://services.google.com/fh/files/misc/professional_cloud_architect_exam_guide_english.pdf).

### Architectural Patterns to Know

**High Availability Pattern**
```
Multi-region
  ├── Region 1: Load Balancer
  │   ├── GKE Cluster
  │   └── Cloud SQL with replica
  └── Region 2: Load Balancer
      ├── GKE Cluster
      └── Cloud SQL with replica
```

**Microservices with Event-Driven Architecture**
```
Cloud Run Service 1 ──→ Pub/Sub Topic ──→ Cloud Run Service 2
                              ↓
                        Dataflow Pipeline
                              ↓
                           BigQuery
```

**Hybrid Cloud Connectivity**
```
On-Premises (VPN/Interconnect) ←→ VPC ←→ Cloud Services
```

### Case Study Analysis Framework

When reviewing case studies:
1. **Identify Requirements**: Business goals, technical constraints, compliance needs
2. **Current State**: Existing infrastructure, pain points
3. **Success Criteria**: Metrics for success, KPIs
4. **Architecture Design**: Map services to requirements
5. **Risk Mitigation**: Address single points of failure, security risks
6. **Cost Optimization**: Right-sizing, committed use discounts
7. **Scalability**: Handle growth without architectural changes

### Sample Scenario Question

**Scenario**: A company runs a global e-commerce platform. They need:
- Low latency globally
- 99.99% availability
- Handle 100x traffic spikes during peak sales
- Comply with data residency regulations

Which architecture is optimal?
- A) Single region with autoscaling
- B) Multi-region with Cloud CDN, load balancing, and regional databases
- C) Multi-cloud with AWS and Azure
- D) Serverless with Cloud Run functions only

**Answer: B** - Multi-region architecture with Cloud CDN for low latency, global load balancing for high availability, and regional databases for compliance.

## Study Resources

### Official Google Resources
- **Google Cloud Skills Boost**: [cloudskillsboost.google](https://cloudskillsboost.google/) - Official hands-on labs
- **Cloud Architecture Center**: [cloud.google.com/architecture](https://cloud.google.com/architecture) - Design patterns and best practices
- **Google Cloud Documentation**: [cloud.google.com/docs](https://cloud.google.com/docs) - Complete technical reference
- **Cloud SQL**: [cloud.google.com/sql](https://cloud.google.com/sql)
- **GKE**: [cloud.google.com/kubernetes-engine](https://cloud.google.com/kubernetes-engine)
- **Cloud Run**: [cloud.google.com/run](https://cloud.google.com/run)

### Exam Registration
- **Exam Schedule**: register in the [Google Cloud Certification Candidate Portal](https://cp.certmetrics.com/google/en/login), online-proctored or at a Pearson VUE test center
- **Exam Pricing**: $125 USD for the Associate Cloud Engineer, $200 USD for Professional exams, plus tax
- **Exam Retake**: 14-day waiting period between attempts

## Study Plan Timeline

### 4-Week Study Plan for ACE

**Week 1: Foundations**
- GCP fundamentals and resource hierarchy
- IAM and service accounts
- Compute Engine basics

**Week 2: Core Services**
- Cloud Storage and databases
- GKE and App Engine
- Cloud Run and Cloud Run functions (formerly Cloud Functions)

**Week 3: Operations**
- Networking and VPC
- Monitoring and logging
- Troubleshooting and debugging

**Week 4: Practice**
- Take full-length practice exams
- Review weak areas
- Study real-world scenarios

### 6-Week Study Plan for PCA

**Week 1-2: Deep Dive into Architecture Patterns**
- Multi-region design
- Disaster recovery and business continuity
- High availability patterns

**Week 3-4: Enterprise and Hybrid Solutions**
- Hybrid cloud design
- On-premises integration
- Migration strategies

**Week 5: Security, Compliance, and Operations**
- Data protection and encryption
- Compliance frameworks
- Cost optimization

**Week 6: Case Study Analysis**
- Review provided case studies
- Practice scenario-based questions
- Take full-length exams

## Exam Day Tips

- **Arrive Early**: Check in 15 minutes before exam start
- **Read Carefully**: Understand exactly what each question asks
- **Flag Questions**: Mark difficult questions and return to them
- **Time Management**: Allocate time proportional to domain weights
- **Scenario Analysis**: Take time to understand case study context
- **Review**: Double-check answers before submission (if time allows)

## Post-Exam

- **Results**: A provisional pass or fail at the end of the exam, confirmed by Google within 7-10 days
- **Score Report**: No numeric score; if you do not pass, the Candidate Portal shows section-level feedback under Exam History
- **Retakes**: If unsuccessful, wait 14 days before retaking
- **Renewal**: Associate certifications are valid for 3 years, Professional Cloud Architect for 2 years
- **Recertification**: Take the shorter renewal exam before the certification expires, or the full exam again

## Key Takeaways

- Associate Cloud Engineer focuses on operational aspects and resource management
- Professional Cloud Architect emphasizes design patterns and enterprise solutions
- Hands-on labs with Cloud Skills Boost are essential for learning
- Scenario-based thinking is critical for PCA exam success
- Understanding GCP services' interconnections is more valuable than memorizing details
