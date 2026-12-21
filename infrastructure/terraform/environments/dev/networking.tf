module "aks_network" {
  source = "../../modules/networking"

  resource_group_name     = "rg-easyshop-azure"
  location                = var.aks_location
  resource_group_location = "westeurope"
  vnet_name               = "vnet-easyshop"
  address_space           = ["10.20.0.0/16"]
  subnet_name             = "snet-aks"
  subnet_prefixes         = ["10.20.1.0/24"]
  nsg_name                = "nsg-easyshop-aks"
  allow_ssh               = false

  tags = local.common_tags
}

module "jenkins_network" {
  source = "../../modules/networking"

  resource_group_name = "rg-easyshop-jenkins"
  location            = var.jenkins_location
  vnet_name           = "vnet-easyshop-jenkins"
  address_space       = ["10.30.0.0/16"]
  subnet_name         = "snet-jenkins"
  subnet_prefixes     = ["10.30.1.0/24"]
  nsg_name            = "nsg-easyshop-jenkins"
  allow_ssh           = true
  admin_ssh_cidr      = var.admin_ssh_cidr

  tags = local.common_tags
}
