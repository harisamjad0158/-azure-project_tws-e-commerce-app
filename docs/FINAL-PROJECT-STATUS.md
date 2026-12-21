# EasyShop Azure DevSecOps Platform

## Project status

Development stopped before completion of the full CI/CD platform.
Azure infrastructure cleanup has been requested.

## Completed milestones

- Modernized Next.js, React, TypeScript and MongoDB application.
- Implemented authentication and transactional commerce improvements.
- Passed 798 unit tests and 37 live integration scenarios.
- Hardened application and MongoDB container images.
- Achieved zero HIGH and CRITICAL findings in the recorded final container scans.
- Provisioned Azure infrastructure using Terraform.
- Configured Azure Blob Storage remote state and state locking.
- Configured managed identities, Azure RBAC and Key Vault.
- Published immutable container images to Azure Container Registry.
- Deployed and verified Azure Kubernetes Service.
- Verified Microsoft Entra authentication and Kubernetes RBAC.
- Verified both container images inside AKS.
- Generated and verified the dedicated Jenkins Terraform plan.

## Jenkins status

Terraform module and deployment plan verified; VM not deployed.

## Technology stack

Azure, Terraform, AKS, ACR, Microsoft Entra ID,
Managed Identities, Key Vault, Docker, Kubernetes,
Next.js, React, TypeScript, MongoDB, Vitest and Trivy.

## Planned but not completed

- Jenkins installation and CI pipeline execution.
- Helm application deployment.
- Argo CD GitOps delivery.
- Prometheus and Grafana monitoring.
- Full application acceptance testing inside AKS.

## Infrastructure design

- AKS: Sweden Central.
- Jenkins: East US.
- Remote state storage: Germany West Central.
- Single-node Kubernetes lab architecture.

## Security

Credentials, private keys, Terraform state, deployment plans
and sensitive evidence are excluded from GitHub.

## Upstream attribution

https://github.com/LondheShubham153/tws-e-commerce-app

The original MIT license and attribution are preserved.

## Cleanup

Cloud resources are scheduled for deletion.
This repository preserves the implementation and verified milestones.
It does not represent a currently running production service.