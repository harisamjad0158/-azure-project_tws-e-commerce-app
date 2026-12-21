variable "aks_location" {
  type    = string
  default = "swedencentral"
}

variable "jenkins_location" {
  type    = string
  default = "eastus"
}

variable "admin_ssh_cidr" {
  description = "Administrator public IPv4 address with /32 prefix"
  type        = string

  validation {
    condition = (
      can(cidrnetmask(var.admin_ssh_cidr)) &&
      endswith(var.admin_ssh_cidr, "/32")
    )
    error_message = "Administrator SSH CIDR must be IPv4 /32."
  }
}
