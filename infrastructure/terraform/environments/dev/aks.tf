module "aks" {
  source = "../../modules/aks"

  name                = "aks-easyshop"
  location            = var.aks_location
  resource_group_name = module.aks_network.resource_group_name

  kubernetes_version = var.aks_kubernetes_version
  vm_size            = var.aks_vm_size
  subnet_id          = module.aks_network.subnet_id

  identity_id          = module.aks_identity.id
  kubelet_identity_id  = module.kubelet_identity.id
  kubelet_client_id    = module.kubelet_identity.client_id
  kubelet_principal_id = module.kubelet_identity.principal_id

  tenant_id = data.azurerm_client_config.current.tenant_id

  authorized_ip_ranges = var.aks_authorized_ip_ranges

  tags = local.common_tags

  depends_on = [
    azurerm_role_assignment.aks_network,
    azurerm_role_assignment.aks_kubelet_operator
  ]
}

resource "azurerm_role_assignment" "aks_cluster_user" {
  scope                = module.aks.id
  role_definition_name = "Azure Kubernetes Service Cluster User Role"
  principal_id         = data.azurerm_client_config.current.object_id
}

resource "azurerm_role_assignment" "aks_cluster_admin" {
  scope                = module.aks.id
  role_definition_name = "Azure Kubernetes Service RBAC Cluster Admin"
  principal_id         = data.azurerm_client_config.current.object_id
}
