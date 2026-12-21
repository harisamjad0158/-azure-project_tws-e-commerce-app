output "resource_group_name" {
  description = "Terraform state resource group"
  value       = azurerm_resource_group.tfstate.name
}

output "storage_account_name" {
  description = "Terraform state storage account"
  value       = azurerm_storage_account.tfstate.name
}

output "container_name" {
  description = "Terraform state container"
  value       = azurerm_storage_container.tfstate.name
}

output "location" {
  value = azurerm_resource_group.tfstate.location
}

output "storage_location" {
  description = "Actual Azure Storage account region"
  value       = azurerm_storage_account.tfstate.location
}
