data "azurerm_client_config" "current" {}

module "aks_identity" {
  source = "../../modules/identities"

  name                = "id-easyshop-aks"
  location            = var.aks_location
  resource_group_name = module.aks_network.resource_group_name
  tags                = local.common_tags
}

module "kubelet_identity" {
  source = "../../modules/identities"

  name                = "id-easyshop-kubelet"
  location            = var.aks_location
  resource_group_name = module.aks_network.resource_group_name
  tags                = local.common_tags
}

module "jenkins_identity" {
  source = "../../modules/identities"

  name                = "id-easyshop-jenkins"
  location            = var.jenkins_location
  resource_group_name = module.jenkins_network.resource_group_name
  tags                = local.common_tags
}

module "workload_identity" {
  source = "../../modules/identities"

  name                = "id-easyshop-workload"
  location            = var.aks_location
  resource_group_name = module.aks_network.resource_group_name
  tags                = local.common_tags
}

module "key_vault" {
  source = "../../modules/key-vault"

  name                = var.key_vault_name
  location            = var.aks_location
  resource_group_name = module.aks_network.resource_group_name
  tenant_id           = data.azurerm_client_config.current.tenant_id
  tags                = local.common_tags
}

resource "azurerm_role_assignment" "aks_network" {
  scope                = module.aks_network.subnet_id
  role_definition_name = "Network Contributor"
  principal_id         = module.aks_identity.principal_id
  principal_type       = "ServicePrincipal"

  skip_service_principal_aad_check = true
}

resource "azurerm_role_assignment" "aks_kubelet_operator" {
  scope                = module.kubelet_identity.id
  role_definition_name = "Managed Identity Operator"
  principal_id         = module.aks_identity.principal_id
  principal_type       = "ServicePrincipal"

  skip_service_principal_aad_check = true
}

resource "azurerm_role_assignment" "workload_secrets" {
  scope                = module.key_vault.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = module.workload_identity.principal_id
  principal_type       = "ServicePrincipal"

  skip_service_principal_aad_check = true
}

resource "azurerm_role_assignment" "administrator_secrets" {
  scope                = module.key_vault.id
  role_definition_name = "Key Vault Secrets Officer"
  principal_id         = data.azurerm_client_config.current.object_id
}
