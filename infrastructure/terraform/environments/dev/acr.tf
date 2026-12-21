module "acr" {
  source = "../../modules/acr"

  name                = var.acr_name
  location            = var.aks_location
  resource_group_name = module.aks_network.resource_group_name
  tags                = local.common_tags
}

resource "azurerm_role_assignment" "jenkins_acr_push" {
  scope                = module.acr.id
  role_definition_name = "AcrPush"
  principal_id         = module.jenkins_identity.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "kubelet_acr_pull" {
  scope                = module.acr.id
  role_definition_name = "AcrPull"
  principal_id         = module.kubelet_identity.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "administrator_acr_push" {
  scope                = module.acr.id
  role_definition_name = "AcrPush"
  principal_id         = var.acr_publisher_principal_id
  principal_type       = "User"
}
