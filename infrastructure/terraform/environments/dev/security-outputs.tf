output "aks_identity_id" {
  value = module.aks_identity.id
}

output "aks_identity_principal_id" {
  value = module.aks_identity.principal_id
}

output "kubelet_identity_id" {
  value = module.kubelet_identity.id
}

output "kubelet_identity_client_id" {
  value = module.kubelet_identity.client_id
}

output "kubelet_identity_principal_id" {
  value = module.kubelet_identity.principal_id
}

output "jenkins_identity_id" {
  value = module.jenkins_identity.id
}

output "jenkins_identity_client_id" {
  value = module.jenkins_identity.client_id
}

output "jenkins_identity_principal_id" {
  value = module.jenkins_identity.principal_id
}

output "workload_identity_id" {
  value = module.workload_identity.id
}

output "workload_identity_client_id" {
  value = module.workload_identity.client_id
}

output "workload_identity_principal_id" {
  value = module.workload_identity.principal_id
}

output "key_vault_id" {
  value = module.key_vault.id
}

output "key_vault_name" {
  value = module.key_vault.name
}

output "key_vault_uri" {
  value = module.key_vault.vault_uri
}
