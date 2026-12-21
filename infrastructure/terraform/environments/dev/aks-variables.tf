variable "aks_authorized_ip_ranges" {
  type = list(string)
}

variable "aks_kubernetes_version" {
  type    = string
  default = "1.36.6"
}

variable "aks_vm_size" {
  type    = string
  default = "Standard_D4as_v5"
}
