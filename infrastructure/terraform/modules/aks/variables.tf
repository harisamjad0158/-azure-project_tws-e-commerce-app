variable "name" {
  type = string
}

variable "location" {
  type = string
}

variable "resource_group_name" {
  type = string
}

variable "kubernetes_version" {
  type = string
}

variable "vm_size" {
  type = string
}

variable "subnet_id" {
  type = string
}

variable "identity_id" {
  type = string
}

variable "kubelet_identity_id" {
  type = string
}

variable "kubelet_client_id" {
  type = string
}

variable "kubelet_principal_id" {
  type = string
}

variable "tenant_id" {
  type = string
}

variable "authorized_ip_ranges" {
  type = list(string)

  validation {
    condition = (
      length(var.authorized_ip_ranges) > 0 &&
      alltrue([
        for cidr in var.authorized_ip_ranges :
        can(cidrnetmask(cidr)) && endswith(cidr, "/32")
      ])
    )
    error_message = "Authorized API addresses must be IPv4 /32 ranges."
  }
}

variable "tags" {
  type = map(string)
}
