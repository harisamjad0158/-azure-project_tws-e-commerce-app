resource "azurerm_resource_group" "this" {
  name     = var.resource_group_name
  location = coalesce(var.resource_group_location, var.location)
  tags     = var.tags
}

resource "azurerm_virtual_network" "this" {
  name                = var.vnet_name
  location            = var.location
  resource_group_name = azurerm_resource_group.this.name
  address_space       = var.address_space
  tags                = var.tags
}

resource "azurerm_subnet" "this" {
  name                 = var.subnet_name
  resource_group_name  = azurerm_resource_group.this.name
  virtual_network_name = azurerm_virtual_network.this.name
  address_prefixes     = var.subnet_prefixes

  default_outbound_access_enabled = false
}

resource "azurerm_network_security_group" "this" {
  name                = var.nsg_name
  location            = var.location
  resource_group_name = azurerm_resource_group.this.name
  tags                = var.tags

  dynamic "security_rule" {
    for_each = var.allow_ssh ? [1] : []

    content {
      name                       = "Allow-Admin-SSH"
      priority                   = 100
      direction                  = "Inbound"
      access                     = "Allow"
      protocol                   = "Tcp"
      source_port_range          = "*"
      destination_port_range     = "22"
      source_address_prefix      = var.admin_ssh_cidr
      destination_address_prefix = "*"
    }
  }

  lifecycle {
    precondition {
      condition     = !var.allow_ssh || var.admin_ssh_cidr != null
      error_message = "Administrator CIDR is required when SSH is enabled."
    }
  }
}

resource "azurerm_subnet_network_security_group_association" "this" {
  subnet_id                 = azurerm_subnet.this.id
  network_security_group_id = azurerm_network_security_group.this.id
}
