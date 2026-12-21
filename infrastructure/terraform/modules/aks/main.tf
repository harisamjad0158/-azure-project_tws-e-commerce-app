resource "azurerm_kubernetes_cluster" "this" {
  name                = var.name
  location            = var.location
  resource_group_name = var.resource_group_name
  dns_prefix          = "${var.name}-dev"
  kubernetes_version  = var.kubernetes_version
  sku_tier            = "Free"

  node_resource_group = "rg-easyshop-aks-nodes"


  local_account_disabled            = true
  role_based_access_control_enabled = true
  private_cluster_enabled           = false

  oidc_issuer_enabled       = true
  workload_identity_enabled = true

  default_node_pool {
    name                   = "system"
    vm_size                = var.vm_size
    node_count             = 1
    auto_scaling_enabled   = false
    type                   = "VirtualMachineScaleSets"
    os_sku                 = "Ubuntu"
    os_disk_size_gb        = 64
    os_disk_type           = "Managed"
    max_pods               = 50
    node_public_ip_enabled = false

    vnet_subnet_id = var.subnet_id

    upgrade_settings {
      max_surge = "1"
    }
  }

  identity {
    type         = "UserAssigned"
    identity_ids = [var.identity_id]
  }

  kubelet_identity {
    user_assigned_identity_id = var.kubelet_identity_id
    client_id                 = var.kubelet_client_id
    object_id                 = var.kubelet_principal_id
  }

  azure_active_directory_role_based_access_control {
    tenant_id          = var.tenant_id
    azure_rbac_enabled = true
  }

  api_server_access_profile {
    authorized_ip_ranges = var.authorized_ip_ranges
  }

  network_profile {
    network_plugin      = "azure"
    network_plugin_mode = "overlay"
    network_data_plane  = "cilium"
    network_policy      = "cilium"

    load_balancer_sku = "standard"
    outbound_type     = "loadBalancer"

    pod_cidr       = "10.244.0.0/16"
    service_cidr   = "10.21.0.0/16"
    dns_service_ip = "10.21.0.10"
  }

  tags = var.tags
}
