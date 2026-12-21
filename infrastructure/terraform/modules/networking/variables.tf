variable "resource_group_name" {
  type = string
}

variable "location" {
  type = string
}

variable "vnet_name" {
  type = string
}

variable "address_space" {
  type = list(string)
}

variable "subnet_name" {
  type = string
}

variable "subnet_prefixes" {
  type = list(string)
}

variable "nsg_name" {
  type = string
}

variable "allow_ssh" {
  type    = bool
  default = false
}

variable "admin_ssh_cidr" {
  type    = string
  default = null

  validation {
    condition = var.admin_ssh_cidr == null ? true : (
      can(cidrnetmask(var.admin_ssh_cidr)) &&
      endswith(var.admin_ssh_cidr, "/32")
    )
    error_message = "SSH source must be a single IPv4 /32 CIDR."
  }
}

variable "tags" {
  type    = map(string)
  default = {}
}

variable "resource_group_location" {
  description = "Optional resource group metadata location"
  type        = string
  default     = null
}